/**
 * `loader.js` — the loader behind `auto.js`, the one script a host installs (#149), which only
 * starts this file because it has to parse as a classic script too (`src/loader/bridge.ts`). There
 * is no `<sahaj-atlas>` element in host markup and no attribute to misspell: the loader creates it,
 * and every parameter rides on the `auto.js` URL (`./config.ts`). The widget's eager payload is
 * about 290 KiB gz and this is 3 KiB, so a host's LCP and INP pay only for an embed someone opens.
 *
 * **Three things it must never do**, in a page this project does not own: **throw** (every DOM read
 * reads somebody else's document — patched, frozen, or `file://`), **block** (no sync work beyond
 * parsing a URL, no request before idle), **write the host's URL** (the probes below are no-ops).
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
 * Does a query parameter survive this host's router? Measured, not assumed: a host SPA rewriting
 * the URL on boot would swallow the widget's route silently, and look like the widget forgetting
 * where it was. The write and its removal are both `replaceState`, in one call. ⚠ A SYNCHRONOUS
 * check, which an async revert passes anyway, so `boot()` detects on idle, after the host's turn.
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
 * Can this document write its own URL? A genuine no-op: `replaceState` to the href it is already
 * on. ⚠ **This value has more than one reader** — besides the embed report's `canonicalViable` it
 * decides `mountDecision`'s router (`lib/shape/routing.ts`), where `false` puts the WHOLE widget
 * into memory routing, and it rides in the readiness marker (`lib/embed-announce.ts`, #153).
 */
function probeUrlWritable(): boolean {
  try {
    window.history.replaceState(window.history.state, '', window.location.href)

    return true
  } catch {
    // ⚠ **Not a sandbox detector**, though it reads like one: measured in Chrome 151 (#161), a real
    // `sandbox="allow-scripts"` frame has an opaque origin (`localStorage` throws) and still permits
    // `replaceState` and `pushState`. What a sandbox actually blocks is `window.open`.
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
 * The element to render into: the host's, if a platform made one, otherwise this loader's own — or
 * `null` if somebody else already has one. The documented install is a bare `<script>`, so normally
 * there is none and the loader inserts one where the script sits; **Wix creates the element
 * itself**, so adopting an unclaimed one is right there, and `Widget.tsx` allows one per page.
 */
function resolveElement(script: HTMLScriptElement | null): HTMLElement | null {
  const existing = document.querySelector(ELEMENT_NAME)

  if (existing instanceof HTMLElement) {
    if (existing.hasAttribute(CLAIMED_ATTR)) {
      // ⚠ **A refusal, not a limitation this code could lift.** Adopting a CLAIMED element would
      // hand the second snippet's widget to the first and discard its configuration, silently. Two
      // widgets are blocked by the URL anyway: both routers write the same `?atlas=` and would
      // fight over it on every navigation. Lifting this is routing work, not loader work.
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
 * **The deadline timer runs on both paths**, because the failure this guards is a host that patched
 * `requestIdleCallback` into something that throws or never calls back — consent managers and
 * performance shims do. `lib/embed-announce.ts` guards the same case, as a copy (`./literals.ts`).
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

  // A route on the PAGE's URL means a visitor followed a link, and the route is why they clicked,
  // so waiting for them to scroll to the embed is wrong on its own terms. It also removes a hazard:
  // a lazily-mounted widget can mount MID-SCROLL, where auto-opening would slam a modal over the
  // page and lock its scroll. A route from the SCRIPT url is the host's default, and stays lazy.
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
        // Detection runs on idle, not here: `paramPersisted` is only meaningful once the host's own
        // router has had a turn, and a host SPA that rewrites the URL during boot would otherwise
        // get measured mid-flight. **The observation goes over as it is** — the mount is read by the
        // send site itself (`lib/mount.ts`), so the loader has no business with the host's URL.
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

  // ⚠ **Eager only into a box that is on the page.** An element inside a closed tab or accordion has
  // no box at all, and the widget measures what it renders in — its content column, the host's
  // header. Measured while hidden, a deep link once took the whole viewport and painted over the
  // host's page when the tab opened, so a deep link into a hidden element waits, as a lazy one does.
  if (config.routeFromPage && element.getClientRects().length > 0) {
    mount()
  } else {
    whenVisible(element, mount)
  }
}

// The host's `auto.js` tag, not this file's own: it carries every parameter and marks where the
// widget goes. A module has no `document.currentScript`, so the tag is found by the one filename
// every host installs. This `querySelector`, and the `readyState`/`addEventListener` below, run
// unguarded — a `try` there costs bytes in the one graph with a budget, for an unmeasured case.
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
