/**
 * `loader.js` — the loader behind `auto.js`, the one script a host installs (#149). `auto.js`
 * only starts this file, because it has to parse as a classic script too (`./bridge.ts`).
 *
 * ```html
 * <script type="module" src="https://atlas.example/auto.js?key=…"></script>
 * ```
 *
 * That is the entire snippet. There is no `<sahaj-atlas>` element in host markup, and no
 * attribute to misspell. The loader creates the element. Every parameter rides on the `auto.js`
 * URL (`./config.ts` explains why).
 *
 * **What this buys.** The widget's eager payload is about 290 KiB gz. Loading it on every page
 * view of every embed — including the ones nobody scrolls to — spends that budget on the host's
 * LCP and INP. Those are ranking signals for the very pages this program tries to get indexed.
 * The loader is about 3 KiB, and fetches the rest only when the widget is about to become
 * visible. So the cost stays proportional to whether anyone looks at it.
 *
 * **Three things it must never do.** It runs first, in a page this project does not own, before
 * anything of the widget's own is on screen:
 *
 * 1. **Throw.** Every DOM read here reads somebody else's document. A host may have patched
 *    `getBoundingClientRect`, frozen `history`, or be serving a `file://` document. An uncaught
 *    throw in a top-level script is the host's problem to debug, and this code's job to prevent —
 *    the same argument `Widget.tsx` already makes around its slot-measurement probe.
 *    **One exception, at the entry below:** `document.readyState`, `addEventListener` and
 *    `querySelector` run unguarded. A host that patched one into throwing has not been measured,
 *    and a `try` there costs bytes in the one graph with a budget.
 * 2. **Block.** Do no synchronous work beyond parsing a URL, and start no network request before
 *    idle.
 * 3. **Write the host's URL.** The probes below are no-ops by construction (`replaceState` to
 *    the current href, plus a parameter written and immediately removed). The widget's own
 *    routing writes the URL later, deliberately. The loader must leave the URL exactly as it
 *    found it.
 */
import type { LoaderConfig } from './config'
import type { DetectionSignals, EmbedFingerprint } from './detect'

import { parseConfig } from './config'
import { fingerprint } from './detect'
import { ELEMENT_NAME, GEO_MODULE, GEO_WAIT_MS } from './literals'

/** The console prefix. Duplicated from `reportIntegrationWarning`'s — see `./literals.ts`. */
const LOG_PREFIX = '[sahaj-atlas]'

/** How close to the viewport the element gets before the widget is fetched. */
const PREFETCH_MARGIN = '200px'

/** A probe key no host would coincidentally own, written and removed within one task. */
const PROBE_PARAM = '__sy_atlas_probe'

/** The longest the widget waits for an idle moment before it boots anyway. */
const IDLE_DEADLINE_MS = 2000

const warn = (message: string) => {
  try {
    console.warn(`${LOG_PREFIX} ${message}`)
  } catch {
    // A host that broke `console` must not also break the widget.
  }
}

const error = (message: string, ...detail: unknown[]) => {
  try {
    console.error(`${LOG_PREFIX} ${message}`, ...detail)
  } catch {
    // Same reason as above.
  }
}

/**
 * Does a query parameter survive this host's router?
 *
 * This code measures the answer, rather than assuming it. A host SPA that rewrites the URL on
 * boot would swallow the widget's route silently. The failure would then look like the widget
 * forgetting where it was. This function writes and removes the parameter in the same call, both
 * as `replaceState`. So the host's URL stays unchanged whichever way the answer comes out.
 *
 * ⚠ This is a *synchronous* check, and a host router that reverts asynchronously will pass it
 * anyway. That is why `boot()` runs detection on idle, rather than at mount. By then the host's
 * own router has had a turn.
 */
function probeParamPersisted(): boolean {
  try {
    const before = window.location.href
    const probe = new URL(before)

    probe.searchParams.set(PROBE_PARAM, '1')
    window.history.replaceState(window.history.state, '', probe)

    const survived = new URL(window.location.href).searchParams.get(PROBE_PARAM) === '1'

    window.history.replaceState(window.history.state, '', before)

    return survived
  } catch {
    return false
  }
}

/**
 * Can this document write its own URL?
 *
 * This is a genuine no-op — `replaceState` to the href this code is already on. So it cannot
 * disturb the host or add a history entry. It feeds the embed report's `canonicalViable` value.
 * A page whose URL this code cannot write cannot carry a shareable route, so it cannot be a
 * region's canonical page.
 *
 * ⚠ **This value has more than one reader. Treating it as having only one is how a field gets
 * removed along with the report.** `urlWritable` also decides `mountDecision`'s router
 * (`lib/shape/routing.ts`) — a `false` value puts the WHOLE widget into memory routing. It also
 * rides in the readiness marker that SahajCloud's verifier reads (`lib/embed-announce.ts`,
 * #153). Change any of the three, and check the other two.
 *
 * ⚠ **This is not a sandbox detector**, though it reads like one. This repo believed it was,
 * until #161 measured it. In Chrome 151, a real `sandbox="allow-scripts"` frame has an opaque
 * origin (`localStorage` throws), and still permits `replaceState` and `pushState`. What a
 * sandbox actually blocks is `window.open`.
 */
function probeUrlWritable(): boolean {
  try {
    window.history.replaceState(window.history.state, '', window.location.href)

    return true
  } catch {
    return false
  }
}

function detect(config: LoaderConfig): EmbedFingerprint {
  const signals: DetectionSignals = {
    // A cross-origin parent makes `window.top` throw on access, instead of returning a
    // foreign window. So this comparison needs a guard. A throw here means the widget is
    // framed.
    topLevel: (() => {
      try {
        return window.self === window.top
      } catch {
        return false
      }
    })(),
    urlWritable: probeUrlWritable(),
    paramPersisted: probeParamPersisted(),
  }

  return fingerprint(signals, config.routing)
}

/**
 * Marks the element a loader has taken responsibility for.
 *
 * Two loaders on one page cannot see each other any other way. Loaded from two different URLs,
 * they are two module instances with two sets of module state, and the browser's module map only
 * deduplicates identical `src` values. The DOM is the one thing they share.
 */
const CLAIMED_ATTR = 'data-sy-atlas-loaded'

/**
 * The element to render into: the host's, if a platform made one, otherwise this loader's own —
 * or `null` if somebody else already has one.
 *
 * Three cases, all real. The documented install is a bare `<script>`, so normally there is no
 * element, and the loader inserts one where the script sits. **Wix creates the element itself.**
 * Its Custom Element takes a tag name and a script URL, so one already exists there. Making a
 * second would mean two widgets, and `Widget.tsx`'s one-per-page rule would refuse the second one
 * anyway.
 *
 * The third case is why the claim marker exists. Adopting *any* pre-existing element is right for
 * Wix, and wrong for a page carrying the snippet twice. There, the second loader would silently
 * adopt the first one's widget. Its own configuration would be discarded, and the page would look
 * like it had one working embed, instead of one embed and one mistake. Adopting an unclaimed
 * element, and refusing a claimed one, tells the two cases apart.
 *
 * ⚠ **This is a refusal, not a limitation this code could lift.** Two widgets on a page are
 * blocked by the URL, not by this check. Both would mount routers that write the same `?atlas=`
 * parameter, and fight over it every time either one navigated. Whatever makes multiple embeds
 * possible must answer that problem first — that is routing work, not loader work.
 */
function resolveElement(script: HTMLScriptElement | null): HTMLElement | null {
  const existing = document.querySelector(ELEMENT_NAME)

  if (existing instanceof HTMLElement) {
    if (existing.hasAttribute(CLAIMED_ATTR)) {
      warn(
        `the embed script is on this page more than once. Only one <${ELEMENT_NAME}> runs per ` +
          'page, so this copy will not render and its settings are ignored — remove the extra ' +
          'script tag.',
      )

      return null
    }

    existing.setAttribute(CLAIMED_ATTR, '')

    return existing
  }

  const element = document.createElement(ELEMENT_NAME)

  element.setAttribute(CLAIMED_ATTR, '')
  const parent = script?.parentNode

  // `<head>` is never where the widget goes, though a host can put the snippet there. Inserting
  // the element there would leave it in the document, let it upgrade normally, but paint
  // nothing — the worst kind of failure.
  if (parent && parent.nodeName !== 'HEAD') {
    // This places the element immediately before the script tag, so the widget appears where
    // the host put the snippet. The host needs no wrapper, and has no selector to set wrong.
    parent.insertBefore(element, script)

    return element
  }

  // The lookup can miss, and a snippet in `<head>` has nowhere sensible to render. This code
  // reports the problem instead of guessing at a position. A widget in the wrong place is harder
  // to diagnose than one that explains why it is absent.
  error(
    `could not find a place to render. Put an empty <${ELEMENT_NAME}></${ELEMENT_NAME}> where ` +
      'the widget should appear, or load auto.js from the page body instead of `<head>`.',
  )

  return null
}

/** Fetches the widget when the element is near the viewport — or now, if it already is. */
function whenVisible(element: HTMLElement, run: () => void): void {
  if (typeof IntersectionObserver !== 'function') {
    run()

    return
  }

  try {
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return

        observer.disconnect()
        run()
      },
      { rootMargin: PREFETCH_MARGIN },
    )

    observer.observe(element)
  } catch {
    // A failed IntersectionObserver is not a reason to withhold the widget.
    run()
  }
}

/**
 * Runs `run` once, when the page is idle or at {@link IDLE_DEADLINE_MS}, whichever comes first.
 *
 * **The deadline timer runs on both paths**, because the failure this guards is a host that
 * patched `requestIdleCallback` into something that throws or never calls back — consent managers
 * and performance shims do. Either would otherwise leave an empty slot and nothing in the console.
 * `lib/embed-announce.ts` guards the same case; this is a copy, not an import (`./literals.ts`).
 */
function whenIdle(run: () => void): void {
  let ran = false
  const once = () => {
    if (ran) return
    ran = true
    run()
  }

  setTimeout(once, IDLE_DEADLINE_MS)

  try {
    if (typeof requestIdleCallback === 'function') {
      requestIdleCallback(once, { timeout: IDLE_DEADLINE_MS })

      return
    }
  } catch {
    // Same as no idle API at all: the next task.
  }

  setTimeout(once, 0)
}

/** Boots from a script element. */
function start(script: HTMLScriptElement | null): void {
  const config = parseConfig(
    script?.getAttribute('src'),
    window.location.search,
    window.location.hash,
  )

  if (!config.key) {
    error('no `key` parameter on the embed script URL — the widget cannot load any data.')
  }

  const element = resolveElement(script)

  if (!element) return

  // A route on the PAGE's URL means a visitor followed a link, and the route is why they
  // clicked. So waiting for them to scroll to the embed is wrong on its own terms, before
  // auto-open even enters into it. It also removes a hazard: a lazily-mounted widget can mount
  // MID-SCROLL, where auto-opening would slam a modal over the page and lock its scroll.
  // Eager-loading the deep link removes that situation, rather than detecting it. A route from
  // the SCRIPT url is the host's default view, and stays lazy.
  //
  // ⚠ **Eager only into a box that is on the page.** An element inside a closed tab or accordion
  // has no box at all, and the widget decides its layout ONCE, from the element's size at its
  // first render (`decideSlot`). Measured at 0×0 it read as an unsized embed and took the whole
  // viewport, painting over the host's page when the tab opened while its own box stayed blank.
  // So a deep link into a hidden element waits for it to be shown, as a lazy one does.
  const mount = () => {
    // Started beside the widget's own import, and waited for before it boots, so the location
    // is there at the first render and nothing reorders after it. A failed import, or one slower
    // than `GEO_WAIT_MS`, is no location for this visit.
    const geo = Promise.race([
      import(/* @vite-ignore */ new URL(GEO_MODULE, import.meta.url).href).then(
        (module: { default?: unknown }) => module.default,
        () => null,
      ),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), GEO_WAIT_MS)),
    ])

    // This resolves to `src/Widget.tsx`, its own build entry. It is the seam that keeps the
    // widget out of the loader's graph, and `pnpm size` asserts the two closures stay disjoint.
    void Promise.all([import('../Widget'), geo])
      .then(([{ boot }, location]) => {
        // Detection runs on idle, not here. `paramPersisted` is only meaningful once the host's
        // own router has had a turn. A host SPA that rewrites the URL during boot would
        // otherwise get measured mid-flight.
        //
        // **The observation goes over as it is.** The loader used to compose a
        // report here too — the observation joined to the page's URL. That meant capturing the
        // URL at this moment, and carrying it on the boot singleton until the widget mounted
        // and sent it. The mount is now read by the send site itself (`lib/mount.ts`), so the
        // loader has no business with the host's URL at all. There is one observation now, not
        // two copies.
        whenIdle(() => boot(config, detect(config), location))
      })
      // A blocked or 404'd chunk is the one failure here a host can act on, and unhandled it is
      // an anonymous rejection beside an empty slot (#239). The browser's own error names the
      // URL, so it rides along.
      .catch((reason: unknown) => {
        error(
          'could not load the widget, so nothing will render here. Check the network panel for ' +
            'a failed request to embed.js or an assets/ chunk.',
          reason,
        )
      })
  }

  if (config.routeFromPage && element.getClientRects().length > 0) {
    mount()
  } else {
    whenVisible(element, mount)
  }
}

// The host's `auto.js` tag, not this file's own: it carries every parameter, and it marks where
// the widget goes. This file always runs as a module, which has no `document.currentScript`, so
// the tag is found by the one filename every host installs.
const run = () => start(document.querySelector<HTMLScriptElement>('script[src*="auto.js"]'))

// ⚠ **The document may still be parsing.** Since #409 `auto.js` is a classic script, so a tag in
// `<head>` — Wix's Custom Element writes one — runs before `<body>` exists, and the module tag it
// inserts for this file is `async`. A module host already runs at `interactive`, so this waits
// for nobody.
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', run, { once: true })
} else {
  run()
}
