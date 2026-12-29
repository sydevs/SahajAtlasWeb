#!/usr/bin/env node

/**
 * The blocking accessibility gate over the component library (#432). In Chromium at phone size
 * with a coarse pointer, it asks three things of every story in the built library: axe-core's rule
 * set over the story's subtree, a tap area probed with `document.elementFromPoint`, and a keyboard
 * walk that each stop is visible, in DOM order, and paints a focus indicator. ⚠ It needs a real
 * browser and reads `build/`, never `storybook dev` — `docs/testing.md` § "The accessibility lane
 * needs a browser" owns the measurement behind both.
 *
 * Usage: `node scripts/check-a11y.mjs [--story <id>] [--origin <url>]`; exit 1 names every story
 * that failed and on what. `--origin` audits a running library, `pnpm storybook` on its dev port — the fix loop.
 */

import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { existsSync, readFileSync, realpathSync } from 'node:fs'
import { dirname, extname, join, normalize, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { chromiumExecutablePath } from './_chromium-executable.mjs'
import { annotate, report } from './_ci-output.mjs'
import { MIME } from './_mime.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))

/** The phone this gate measures against — iPhone 14's CSS viewport, the narrowest common one. */
export const PHONE = { width: 390, height: 844 }

/** WCAG 2.5.5 (AAA), the floor sydevs/WeMeditateWeb#162 held the host page to. */
export const MIN_TAP_PX = 44

/** Pixels between hit-test probes. See the note beside the probe loop for why it is not 2. */
export const PROBE_STEP_PX = 1

/** Where the library is built, and the one directory this gate reads. */
const BUILD_DIR = 'build'

/**
 * The address the local server answers with axe-core's own bundle, so the page fetches it like
 * any other script. The two leading underscores keep it clear of anything Storybook emits.
 */
const AXE_PATH = '/__axe-core.js'

/**
 * Everything axe enables by default stays on but these two, each off for a property of a STORY
 * page rather than of the widget. `region` asks that every node sit inside a landmark, and a story
 * renders one component into a bare div, while the widget's own landmark is the `role="region"` on
 * the element `Widget.tsx` mounts. `landmark-unique` is that pointed the other way: a story page
 * is a CATALOGUE, stacking six copies of a panel the app mounts one of.
 *
 * ⚠ **axe ships `target-size`, and this gate does not turn it on**: it measures
 * `getBoundingClientRect`, blind to the absolutely-positioned `::after` `touch-target` draws, so
 * it would fail every control the widget deliberately leaves small. `target-offset` is the same.
 */
export const DISABLED_RULES = ['region', 'landmark-unique']

/**
 * Elements whose tap area may be under the floor, by selector, each with the reason. WCAG
 * 2.5.5's own exceptions are the shape of this list: a control inline in a sentence is
 * positioned by the text around it, and the sentence is what a finger aims at.
 *
 * ⚠ Keep it a selector list, never a count. A count passes again the moment something else
 * shrinks, which is the failure this gate exists to refuse.
 */
export const TAP_EXCEPTIONS = [
  {
    selector: '.colored-links a',
    reason: 'A link inside host-authored prose. Its box is the line of text it sits in.',
  },
  {
    selector: '.mapboxgl-ctrl-attrib',
    reason: "Mapbox's own attribution control, and its links. Vendor DOM, vendor geometry.",
  },
  {
    selector: '[data-radix-focus-guard]',
    reason:
      "Radix's own focus sentinels. They are deliberately empty and focusable, one either side of a trap.",
  },
]

/**
 * Serves the built library on an ephemeral port.
 *
 * A server of our own rather than a preview server of the library's, so the gate owns its lifetime: a detached
 * preview that outlived a failed run would hold the port, and the next run would audit whatever
 * that one had built.
 *
 * @param {string} dir
 * @returns {Promise<{ origin: string, close: () => Promise<void> }>}
 */
export async function serveDirectory(dir) {
  const root = resolve(dir)

  const server = createServer((req, res) => {
    const path = new URL(req.url ?? '/', 'http://localhost').pathname

    if (path === AXE_PATH) {
      readFile(join(HERE, '..', 'node_modules', 'axe-core', 'axe.min.js'))
        .then((body) => {
          res.writeHead(200, {
            'content-type': MIME['.js'],
            'cache-control': 'public, max-age=31536000, immutable',
          })
          res.end(body)
        })
        .catch(() => {
          res.writeHead(404).end()
        })

      return
    }

    // `normalize` first, then the prefix test: a `..` segment resolves outside `root` and falls
    // through to the shell rather than reading a file the build never contained.
    const target = normalize(join(root, decodeURIComponent(path)))
    // An extensionless path answers with its `.html`, as Workers static assets do: the Turnstile
    // stand-in is built as `api/atlas/challenge.html` and framed without the extension, and the
    // shell in its place would leave every form's submit disabled for want of a token.
    const page = `${target}.html`
    const inRoot = target.startsWith(root)
    const file =
      inRoot && extname(target) && existsSync(target)
        ? target
        : inRoot && !extname(target) && existsSync(page)
          ? page
          : join(root, 'index.html')

    readFile(file)
      .then((body) => {
        res.writeHead(200, {
          'content-type': MIME[extname(file)] ?? 'application/octet-stream',
          // Every asset name is content-hashed, so this is the same promise `public/_headers`
          // makes in production. Without it the browser revalidates on all 52 navigations and
          // re-compiles a ~950 KB shell each time, because an unvalidatable response cannot
          // enter V8's code cache either.
          'cache-control': file.includes('/assets/')
            ? 'public, max-age=31536000, immutable'
            : 'no-cache',
        })
        res.end(body)
      })
      .catch(() => {
        res.writeHead(404).end()
      })
  })

  await new Promise((done) => server.listen({ host: '127.0.0.1', port: 0 }, () => done(undefined)))

  const { port } = /** @type {import('node:net').AddressInfo} */ (server.address())

  return {
    origin: `http://127.0.0.1:${port}`,
    close: () => new Promise((done) => server.close(() => done(undefined))),
  }
}

/**
 * The reachable span around a control's centre, in CSS pixels, from one axis of probe results.
 *
 * The probes are ordered centre-first then outward — `[centre, -1, +1, -2, +2, …]` — and the
 * walk stops at the first point on a side that does not answer with the control, so a span is
 * contiguous. A control crowded on one side reports the room it actually has, never the sum of
 * two disjoint patches.
 *
 * @param {boolean[]} hits
 * @param {number} step Pixels between probes
 */
export function spanFrom(hits, step) {
  if (!hits[0]) return 0

  // Indexing past the end answers `undefined`, which ends the walk, so neither side needs a
  // bound of its own. The two sides differ only in where they start.
  const run = (start) => {
    let reached = 0

    while (hits[start + reached * 2]) reached += 1

    return reached
  }

  return (run(1) + run(2)) * step + 1
}

/**
 * The findings, grouped by story, as the markdown the report prints. Separate from the browser
 * work so the shape of a failure is testable without one.
 *
 * @param {{ story: string, kind: string, detail: string }[]} failures
 */
export function formatFailures(failures) {
  /** @type {Map<string, typeof failures>} */
  const byStory = new Map()

  for (const failure of failures) {
    const list = byStory.get(failure.story) ?? []

    list.push(failure)
    byStory.set(failure.story, list)
  }

  return [...byStory.entries()].flatMap(([story, list]) => [
    `### \`${story}\``,
    '',
    ...list.map((f) => `- **${f.kind}** — ${f.detail}`),
    '',
  ])
}

/**
 * Names every control the probe could not measure, grouped by story.
 *
 * @param {{ story: string, el: string }[]} unmeasured
 * @returns {string[]} Report lines, empty when every control was measured.
 */
export function formatUnmeasured(unmeasured) {
  if (unmeasured.length === 0) return []

  return [
    '',
    `## Unmeasured — ${unmeasured.length} control(s) against a viewport edge`,
    '',
    `A probe off the viewport answers \`null\`, so the ${MIN_TAP_PX}px floor did not apply to these.`,
    '',
    ...formatFailures(
      unmeasured.map(({ story, el }) => ({ story, kind: 'unmeasured', detail: el })),
    ),
  ]
}

/**
 * Runs in the page. Returns axe's violations, one probe grid per visible control, and the
 * tabbable inventory with each element's resting paint, which the keyboard walk compares
 * against.
 *
 * @param {{ disabledRules: string[], minTap: number, selectors: string[], step: number }} options
 */

async function pageAudit({ disabledRules, minTap, selectors, step }) {
  const root = document.body
  const rules = {}

  for (const id of disabledRules) rules[id] = { enabled: false }

  const INTERACTIVE = [
    'a[href]',
    'button',
    'input:not([type="hidden"])',
    'select',
    'textarea',
    'summary',
    '[role="button"]',
    '[role="link"]',
    '[role="switch"]',
    '[role="checkbox"]',
    '[role="radio"]',
    '[role="menuitem"]',
    '[role="menuitemradio"]',
    '[role="menuitemcheckbox"]',
    '[role="tab"]',
    '[role="option"]',
    '[role="slider"]',
    '[role="combobox"]',
  ].join(',')

  const describe = (el) => {
    const name = (
      el.getAttribute('aria-label') ||
      el.textContent ||
      el.getAttribute('title') ||
      el.tagName
    )
      .trim()
      .slice(0, 48)

    return `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''} "${name}"`
  }

  const paint = (el) => {
    const s = getComputedStyle(el)

    return [s.outlineWidth, s.outlineColor, s.boxShadow, s.borderColor, s.backgroundColor].join('|')
  }

  const visible = (el) => {
    const r = el.getBoundingClientRect()
    const s = getComputedStyle(el)

    return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.opacity !== '0'
  }

  const exempt = (el) => selectors.some((selector) => el.closest(selector))
  const tabbable = (el) => !el.disabled && el.tabIndex >= 0 && visible(el) && !exempt(el)

  // ⚠ Left on the page for the keyboard walk's own `evaluate`, which runs next without a
  // navigation between: `page.evaluate` serialises its function, so a helper cannot be closed
  // over. `paint` in particular MUST be the same function on both sides — the walk's verdict is
  // `painted !== resting[order]`, so two lists drifted apart by one property never fail.
  const shared = /** @type {any} */ (window)
  const ORDER = 'data-a11y-order'
  const stops = () =>
    [...root.querySelectorAll(`${INTERACTIVE},[tabindex]`)]
      .map((node) => /** @type {any} */ (node))
      .filter(tabbable)
  // The recount after the audit (#515) goes through the same `stops`, so the counts it compares
  // cannot be taken two ways.
  const recount = () => {
    const found = stops()

    return { stops: found.length, unstamped: found.filter((el) => !el.hasAttribute(ORDER)).length }
  }

  shared.__a11y = { describe, paint, visible, recount }

  // ⚠ Counted BEFORE axe runs as well as after the probe: content that lands while axe runs —
  // where the swap moves on a slower machine — reads the same at the end of the audit and at the
  // recount, while axe audited the tree it replaced.
  const stopsBefore = stops().length
  const axeResults = await /** @type {any} */ (window).axe.run(root, {
    resultTypes: ['violations'],
    rules,
  })

  // ⚠ The window reaches a whole tap area either side, not half of one. The centre it walks out
  // from is the CONTROL's and what it measures is the `touch-target` `::after` around it, so the
  // two part company by a fraction of a pixel, costing the outermost probe on one side —
  // measured on `atoms--inputs--checkbox`: centre 421.86, area [399, 443), reported 43 for 44.
  const reach = minTap
  const probed = []

  for (const node of root.querySelectorAll(INTERACTIVE)) {
    const el = /** @type {any} */ (node)

    if (el.disabled || !visible(el) || exempt(el)) continue

    // Centred first. A probe that leaves the viewport answers `null`, so a control resting
    // against an edge would measure short for where it happened to sit rather than for how
    // big it is.
    el.scrollIntoView({ block: 'center', inline: 'center' })

    const r = el.getBoundingClientRect()
    const cx = Math.round(r.left + r.width / 2)
    const cy = Math.round(r.top + r.height / 2)
    // A label activates the control it names, so the label's own box is part of the target —
    // which is the whole tap area of a checkbox or a radio, whose drawn box is 16px by design.
    const owners = [el, ...(el.labels ?? [])]
    const inView = (x, y) =>
      x >= 0 && y >= 0 && x <= window.innerWidth - 1 && y <= window.innerHeight - 1

    const owns = (x, y) => {
      if (!inView(x, y)) return false

      const hit = document.elementFromPoint(x, y)

      // The control itself, or something drawn inside it — a glyph, a badge, its own `::after`
      // tap area, which hit-tests as the element. An ANCESTOR is not a hit: accepting one
      // would let every control pass, since the page always has a box under the probe.
      return !!hit && owners.some((owner) => hit === owner || owner.contains(hit))
    }

    // A control the page does not hand back at its own centre is covered by something else.
    // axe owns that case, and reporting it here as a small target would name the wrong defect.
    if (!owns(cx, cy)) continue

    const axis = (horizontal) => {
      const hits = [true]
      // ⚠ Whether the run ENDED on a point off the VIEWPORT, which is not the same as being
      // covered: `scrollIntoView` cannot centre a control the page has no room to scroll past, and
      // an off-screen point answers `null`, which would read as crowding and red a required check
      // for where a control sat. Only the point that ended a side is asked — the rest change none.
      let clipped = false
      // Each side stops at its own first miss, which is also what bounds the probe count now
      // that the window is twice the area.
      const open = [true, true]

      for (let d = step; d <= reach && (open[0] || open[1]); d += step) {
        const points = horizontal
          ? [
              [cx - d, cy],
              [cx + d, cy],
            ]
          : [
              [cx, cy - d],
              [cx, cy + d],
            ]

        for (const [side, [x, y]] of points.entries()) {
          const hit = open[side] && owns(x, y)

          if (open[side] && !hit) {
            clipped = clipped || !inView(x, y)
            open[side] = false
          }

          hits.push(hit)
        }
      }

      return { hits, clipped }
    }

    const w = axis(true)
    const h = axis(false)

    probed.push({ el: describe(el), w: w.hits, h: h.hits, clipped: w.clipped || h.clipped })
  }

  // Every element is stamped with its position in document order, and the walk reads the stamp
  // back off whatever Tab focused — so the order can be checked without ALSO claiming to know
  // which elements Tab should stop on: a roving-tabindex group (every Radix toggle group, menu
  // and select here) exposes one stop for the whole set, so a list of expected stops is wrong.
  const resting = new Map()
  let index = 0

  // The stamp goes on every element, because the order comparison is against document order. The
  // resting paint does not: only an element Tab can land on is ever looked up, and resolving a
  // computed style for every node of every story buys nothing.
  for (const node of root.querySelectorAll('*')) {
    const el = /** @type {any} */ (node)

    el.setAttribute(ORDER, String(index))
    if (tabbable(el)) resting.set(String(index), paint(el))
    index += 1
  }

  return {
    violations: axeResults.violations.map((v) => ({
      id: v.id,
      impact: v.impact,
      help: v.help,
      count: v.nodes.length,
      first: v.nodes[0]?.html.slice(0, 160) ?? '',
    })),
    probed,
    resting: Object.fromEntries(resting),
    stopsBefore,
    stops: stops().length,
  }
}

/**
 * How long the DOM must sit still before a story counts as rendered, and the cap on waiting.
 * ⚠ **250ms let the widget's own boot read as settled on a starved CPU**, auditing the boot panel:
 * `interactive--full-widget` at 1 tab stop of 34 in 6 of 6 oversubscribed runs, 0 of 8 at 500ms.
 * Costs ~250ms a story, 54s against 67s over the 54 (4 cores, 2026-12-04) — move it on a measure.
 */
const QUIET_MS = 500
const SETTLE_CAP_MS = 4000

/**
 * The pause before the recount. The two EventView stories, the only ones measured rendering
 * late, landed their content 4–31ms after the audit's read with the placeholder wait off
 * (2026-11-26), so this is about three times the worst.
 */
const RECHECK_MS = 100

/**
 * The widget's own loading placeholder: `LOADING_ATTR` in `src/components/organisms/Skeleton`,
 * duplicated because a script cannot import a `.tsx`, and pinned to it by the spec.
 */
export const LOADING_SELECTOR = '[data-sy-loading]'

/**
 * Stories whose subject IS a loading placeholder, so the wait does not hold out for it to go.
 * `story` is one half of a story id, either side of its `--`: a component, for every story of it,
 * or a story name, for that story of every component.
 */
export const PLACEHOLDER_STORIES = [
  {
    story: 'organisms-skeleton',
    reason: 'The placeholder catalogue itself. Its skeletons never resolve, by design.',
  },
  {
    story: 'loading',
    reason: "A view's Loading case: the read it waits on never answers, by design.",
  },
]

/**
 * Stories the gate cannot hold still. ⚠ Each needs a sibling that audits the same controls, named
 * in its reason, or the exemption hides them.
 */
export const SKIPPED_STORIES = [
  {
    story: 'views-searchview--paged',
    reason:
      'The list pages itself on as the tap probe scrolls it, so controls keep arriving after the audit. `views-searchview--results` audits the same rows.',
  },
]

/**
 * One axe rule, on one story, that reports a library's own design and nothing of ours.
 * ⚠ Never a rule for a whole component, and never a tap or keyboard verdict.
 */
export const RULE_EXCEPTIONS = [
  {
    story: 'atoms-inputs-select--open',
    rule: 'aria-hidden-focus',
    reason:
      "Radix hides everything behind an open Select from assistive technology, its own trigger included, and holds focus in the list. The trigger is focusable and unreachable, which is the rule's exact wording and not a defect.",
  },
]

/** @param {string} id */
export const isPlaceholderStory = (id) =>
  PLACEHOLDER_STORIES.some(({ story }) => id.startsWith(`${story}--`) || id.endsWith(`--${story}`))

/**
 * How long a story's script may take: it clicks and types its way to the state under audit.
 */
const SCRIPT_CAP_MS = 15_000

/**
 * Runs in the page before Storybook does, and records how the story ended: Storybook says so on
 * its channel once the script (the story's `play` function) has run, and a story with none says
 * so as soon as it has rendered. Polled for, because the channel does not exist yet when this runs.
 */
function recordStoryEnd() {
  const FAILED = [
    'playFunctionThrewException',
    'storyThrewException',
    'storyErrored',
    'storyMissing',
  ]
  const hook = () => {
    const channel = /** @type {any} */ (window).__STORYBOOK_ADDONS_CHANNEL__

    if (!channel) return setTimeout(hook, 5)

    channel.on('storyFinished', () => {
      ;/** @type {any} */ (window).__a11yStoryEnd ??= 'finished'
    })
    for (const event of FAILED) {
      channel.on(event, (/** @type {any} */ error) => {
        ;/** @type {any} */ (window).__a11yStoryEnd =
          `${event}: ${error?.message ?? error?.description ?? ''}`
      })
    }
  }

  hook()
}

/**
 * Waits for the story's own script, and answers what went wrong in it, if anything.
 *
 * @param {import('playwright').Page} page
 * @returns {Promise<string | null>}
 */
async function storyEnd(page) {
  const end = await page
    .waitForFunction(() => /** @type {any} */ (window).__a11yStoryEnd, null, {
      timeout: SCRIPT_CAP_MS,
    })
    .then((handle) => handle.jsonValue())
    .catch(() => `the story had not finished after ${SCRIPT_CAP_MS / 1000}s`)

  return end === 'finished' ? null : String(end)
}

/**
 * ⚠ **A fixed sleep and a "has it rendered anything" check are both wrong**, the second in the way
 * that matters: `#storybook-root` gains a child long before a component that themes itself on mount
 * has painted — `views--calendar` reported 28 contrast failures against Schedule-X's default
 * palette that way, every run. Fonts and a `data-sy-loading` placeholder hold it open too (#515).
 *
 * @param {import('playwright').Page} page
 * @param {{ waitForLoading: boolean }} options
 */
async function settled(page, { waitForLoading }) {
  await page.evaluate(
    ({ quiet, cap, selector, waitForLoading }) =>
      new Promise((done) => {
        let timer
        const pending = () => waitForLoading && !!document.querySelector(selector)
        // No re-arm while a placeholder is up: the mutation that swaps it out restarts the window.
        const quietly = () => {
          if (!pending()) paint()
        }
        const observer = new MutationObserver(() => {
          clearTimeout(timer)
          timer = setTimeout(quietly, quiet)
        })

        // ⚠ The wait for paint is itself a window the page can turn pending in, so the
        // placeholder is asked for again on the other side of it rather than once before. The
        // observer is still watching here, so the mutation that clears the placeholder restarts
        // the quiet window as any other does.
        const paint = () =>
          document.fonts.ready.then(() =>
            requestAnimationFrame(() => {
              if (!pending()) finish()
            }),
          )

        function finish() {
          observer.disconnect()
          clearTimeout(timer)
          clearTimeout(ceiling)
          done(undefined)
        }

        const ceiling = setTimeout(finish, cap)

        observer.observe(document.body, { childList: true, subtree: true, attributes: true })
        // Armed here too: the story has already said it finished, so a page with nothing left
        // to change would otherwise wait out the whole ceiling for a mutation that never comes.
        timer = setTimeout(quietly, quiet)
      }),
    { quiet: QUIET_MS, cap: SETTLE_CAP_MS, selector: LOADING_SELECTOR, waitForLoading },
  )
}

/**
 * Why the page the audit read is not the whole story, or `null` when it is: the tab stops
 * before axe ran, at the end of the audit and at the recount; controls the audit never stamped;
 * and a placeholder still on the page. Any of these is a story audited before it finished
 * rendering (#515), which would otherwise pass or fail on a partial read with nothing saying so.
 *
 * @param {{ stopsBefore: number, stops: number }} audit
 * @param {{ stops: number, unstamped: number, loading: number }} now
 * @param {boolean} placeholderStory
 */
export function unsettledDetail(audit, now, placeholderStory) {
  const problems = []

  if (now.loading > 0 && !placeholderStory) {
    problems.push(
      `${now.loading} loading placeholder(s) still on the page at the recount (a story whose subject is one belongs in PLACEHOLDER_STORIES)`,
    )
  }
  if (audit.stopsBefore !== audit.stops || audit.stops !== now.stops) {
    problems.push(
      `tab stops changed during the audit: ${audit.stopsBefore} before axe ran, ${audit.stops} after the probe, ${now.stops} at the recount`,
    )
  }
  if (now.unstamped > 0) problems.push(`${now.unstamped} control(s) rendered after the audit`)

  return problems.length === 0
    ? null
    : `audited before it finished rendering — ${problems.join('; ')}. No other verdict is reported for it.`
}

/**
 * Presses Tab once per control the page offers and reports where focus landed: its position in
 * document order, whether it is visible there, and whether focus changed how it is painted.
 *
 * @param {import('playwright').Page} page
 * @param {number} count
 * @param {Record<string, string>} resting
 */
async function keyboardWalk(page, count, resting, selectors) {
  const stops = []

  // ⚠ Not `document.body.focus()`, which is a no-op: whatever the page focused during the audit
  // would stay the starting point. Schedule-X's month agenda focuses its day cell on any attribute
  // change inside it, the audit's own stamping included, so `views--calendar`'s walk began there
  // and its first Tab left the page — 0 of 9 stops, passing.
  await page.evaluate(() => {
    const anchor = document.createElement('span')

    anchor.tabIndex = -1
    anchor.setAttribute('data-a11y-walk-start', '')
    document.body.prepend(anchor)
    anchor.focus()
  })

  // A skipped focus sentinel is not one of the `count` stops, so it does not spend one: in
  // `atoms--drawer` the guard ahead of its one control took the walk's only press. The second
  // bound stops a page of nothing but sentinels from walking for ever.
  for (let reached = 0, presses = 0; reached < count && presses < count * 3 + 2; presses += 1) {
    await page.keyboard.press('Tab')

    const stop = await page.evaluate((exceptions) => {
      const el = /** @type {any} */ (document.activeElement)

      if (!el || el === document.body || el === document.documentElement) return null
      // The same list the tap probe reads. Radix's focus sentinels are the reason it is
      // needed here: they are empty, invisible and deliberately focusable, one either side of
      // every trap, so every drawer and dialog would report two findings nobody can fix.
      if (exceptions.some((selector) => el.closest(selector))) return { skip: true }

      const { describe, paint, visible } = /** @type {any} */ (window).__a11y

      return {
        el: describe(el),
        order: el.getAttribute('data-a11y-order'),
        visible: visible(el),
        painted: paint(el),
      }
    }, selectors)

    if (!stop) break
    if (stop.skip) continue
    // Back on the first stop: Tab wrapped round, so the walk is complete. `count` is the
    // tabbable elements, and a roving-tabindex group (the weekday picker) is one Tab stop holding
    // several, so the walk can outlast the page and wrap without passing the body.
    if (
      stops.length > 0 &&
      stop.order === stops[0].order &&
      stops[stops.length - 1].order !== stop.order
    ) {
      break
    }

    reached += 1
    stops.push({
      ...stop,
      // An element the audit never stamped is one the page added after it ran — a portal that
      // opened on focus. It has no resting style to compare against, so the indicator check
      // abstains rather than guessing.
      indicated:
        resting[String(stop.order)] === undefined || stop.painted !== resting[String(stop.order)],
    })
  }

  return stops
}

/**
 * @param {{ only?: string, origin?: string }} options
 */
export async function run({ only, origin } = {}) {
  const { chromium } = await import('playwright')
  const selectors = TAP_EXCEPTIONS.map(({ selector }) => selector)

  // One address, whether this run serves the build or was pointed at a dev server, so the
  // story list and the pages come from the same place by construction.
  const site = origin ? { origin, close: async () => {} } : await serveDirectory(BUILD_DIR)
  // ⚠ Why a server of ours and two injection paths, rather than `@axe-core/playwright`: that
  // package injects axe's 650 KB source through the debugging protocol into every frame, 52 times
  // over, and audits only axe, while the tap probe and the keyboard walk need the page anyway. A
  // dev server knows nothing of `AXE_PATH`, so the fix loop pays that inline cost for one story.
  const axeTag = origin
    ? { content: readFileSync(join(HERE, '..', 'node_modules', 'axe-core', 'axe.min.js'), 'utf8') }
    : { url: AXE_PATH }
  const index = await (await fetch(`${site.origin}/index.json`)).json()
  // `index.json` lists each component's Docs page beside its stories. Only a story is audited:
  // the Docs page replays one inside Storybook's own chrome, which is not ours to fix.
  const ids = Object.values(index.entries)
    .filter((entry) => entry.type === 'story')
    .map((entry) => entry.id)
    .filter((id) => (only ? id === only : !SKIPPED_STORIES.some(({ story }) => story === id)))
  // `channel: 'chromium'` launches the full browser, which the browser lane drives too, so one
  // warmed cache entry serves both CI consumers. The default launches the headless shell, a
  // download of its own under the same directory (#459).
  const browser = await chromium.launch({
    channel: 'chromium',
    executablePath: chromiumExecutablePath(),
  })
  // `isMobile` is what makes `(hover: none) and (pointer: coarse)` match, and the
  // `touch-target` utility is written against that query — on a fine pointer every small control
  // would be reported and the gate would be measuring a device nobody taps.
  const context = await browser.newContext({
    viewport: PHONE,
    deviceScaleFactor: 1,
    hasTouch: true,
    isMobile: true,
  })
  await context.addInitScript(recordStoryEnd)

  const page = await context.newPage()

  /** @type {{ story: string, kind: string, detail: string }[]} */
  const failures = []
  /** @type {{ story: string, el: string }[]} */
  const unmeasured = []
  let controls = 0

  for (const id of ids) {
    try {
      await page.goto(`${site.origin}/iframe.html?id=${id}&viewMode=story`, {
        waitUntil: 'load',
        timeout: 30_000,
      })
      const placeholderStory = isPlaceholderStory(id)

      const scriptFailure = await storyEnd(page)

      if (scriptFailure) {
        failures.push({ story: id, kind: 'render', detail: scriptFailure })
        continue
      }

      await settled(page, { waitForLoading: !placeholderStory })
      // ⚠ By URL, never `content`. axe-core is 650 KB, and inlining it would push that
      // through the debugging protocol and recompile it once per story — 34 MB and 52
      // compiles across this run. A URL is fetched from the server above, cached, and
      // compiled once.
      await page.addScriptTag(axeTag)

      // A story's script leaves focus on the last control it pressed, and Chromium paints a
      // scripted focus as a keyboard one. The audit records each control's resting paint, so a
      // control already ringed would read as painting nothing when Tab reaches it.
      await page.evaluate(() => /** @type {any} */ (document.activeElement)?.blur?.())

      const result = await page.evaluate(pageAudit, {
        disabledRules: DISABLED_RULES,
        minTap: MIN_TAP_PX,
        selectors,
        step: PROBE_STEP_PX,
      })

      const now = await page.evaluate(
        ({ pause, selector }) =>
          new Promise((done) =>
            setTimeout(
              () =>
                done({
                  .../** @type {any} */ (window).__a11y.recount(),
                  loading: document.querySelectorAll(selector).length,
                }),
              pause,
            ),
          ),
        { pause: RECHECK_MS, selector: LOADING_SELECTOR },
      )
      const unsettled = unsettledDetail(result, now, placeholderStory)

      if (unsettled) {
        failures.push({ story: id, kind: 'unsettled', detail: unsettled })
        continue
      }

      controls += result.probed.length

      for (const violation of result.violations) {
        if (RULE_EXCEPTIONS.some(({ story, rule }) => story === id && rule === violation.id))
          continue

        failures.push({
          story: id,
          kind: violation.id,
          detail: `${violation.help} — ${violation.count}× (${violation.impact}): ${violation.first}`,
        })
      }

      for (const target of result.probed) {
        const width = spanFrom(target.w, PROBE_STEP_PX)
        const height = spanFrom(target.h, PROBE_STEP_PX)

        if (width >= MIN_TAP_PX && height >= MIN_TAP_PX) continue

        // A control whose probes left the viewport was not measured, and calling it short would
        // report where it sat rather than how big it is. ⚠ Each is NAMED rather than counted: the
        // shape that lands here — a control under 44px pinned to a corner — is what this floor
        // exists to catch, so a number alone cannot say the floor stopped applying to a story.
        if (target.clipped) {
          unmeasured.push({ story: id, el: target.el })
          continue
        }

        failures.push({
          story: id,
          kind: 'tap-target',
          detail: `${target.el} answers to ${width}×${height}px, under ${MIN_TAP_PX}×${MIN_TAP_PX}`,
        })
      }

      let reached = -1
      const checked = new Set()

      const walked = await keyboardWalk(page, result.stops, result.resting, selectors)

      // A roving-tabindex group legitimately ends a walk short of `result.stops`, but never at
      // zero: an empty walk over a page with stops measured nothing and would pass (#515).
      if (result.stops > 0 && walked.length === 0) {
        failures.push({
          story: id,
          kind: 'keyboard-walk',
          detail: `Tab reached none of the ${result.stops} stop(s) the page offers`,
        })
      }

      for (const stop of walked) {
        // ⚠ An unstamped stop (rendered after the audit) has no place in document order, and
        // `Number(null)` is 0, which would read as a jump back to the top.
        const at = stop.order === null ? NaN : Number(stop.order)

        // `<`, not `<=`: Chromium's own date field moves focus between the segments of ONE
        // input, so the same element is a stop twice in a row, and that is not an order defect.
        if (Number.isFinite(at) && at < reached) {
          failures.push({
            story: id,
            kind: 'tab-order',
            detail: `Tab went backwards to ${stop.el}, which the DOM puts before the previous stop`,
          })
          // One report per story. Past the first jump every later stop is measured against a
          // sequence that has already diverged, and the list would bury the one place it did.
          break
        }

        reached = Number.isFinite(at) ? at : reached

        if (!stop.visible) {
          failures.push({ story: id, kind: 'focus-hidden', detail: `${stop.el} is not visible` })
        }

        // One element can be several stops — Chromium walks the segments of a date input one
        // Tab at a time without leaving it, and only the first of those carries
        // `:focus-visible`. The question is whether the CONTROL shows focus, so it is asked
        // once per control.
        if (!stop.indicated && !checked.has(stop.order)) {
          failures.push({
            story: id,
            kind: 'focus-indicator',
            detail: `${stop.el} paints nothing when it is focused`,
          })
        }

        checked.add(stop.order)
      }
    } catch (error) {
      failures.push({ story: id, kind: 'render', detail: String(error).split('\n')[0] })
    }
  }

  await browser.close()
  await site.close()

  return { failures, controls, unmeasured, stories: ids.length }
}

async function main() {
  const args = process.argv.slice(2)
  const option = (name, fallback) => {
    const at = args.indexOf(`--${name}`)

    return at === -1 ? fallback : args[at + 1]
  }

  const origin = option('origin')

  if (!origin && !existsSync(join(BUILD_DIR, 'index.json'))) {
    annotate(
      'error',
      `No component library at \`${BUILD_DIR}/\`. Run \`pnpm storybook:build\` first — this gate reads a build, never the dev server.`,
    )
    process.exit(1)
  }

  const { failures, controls, unmeasured, stories } = await run({ origin, only: option('story') })
  const aside = formatUnmeasured(unmeasured)

  // A warning, not a failure: a control the page has no room to scroll past is pinned where it
  // sits, and failing on that would red the gate for a layout rather than for a tap area. The
  // annotation is what carries it onto the run, where a summary nobody opens cannot hide it.
  if (unmeasured.length > 0) {
    annotate(
      'warning',
      `Accessibility gate: ${unmeasured.length} control(s) sat against a viewport edge, so the ${MIN_TAP_PX}px floor did not apply to them. They are named in the job summary.`,
    )
  }

  if (failures.length === 0) {
    report([
      `Accessibility gate: **${stories} stories**, ${controls} controls measured, clean.`,
      ...aside,
    ])

    return
  }

  const affected = new Set(failures.map((f) => f.story)).size

  annotate(
    'error',
    `Accessibility gate: ${failures.length} findings across ${affected} of ${stories} stories.`,
  )
  report([
    `## Accessibility gate — ${failures.length} findings`,
    '',
    // Printed on red too, so repeated runs compare a control count whatever they found.
    `${stories} stories, ${controls} controls measured.`,
    '',
    ...formatFailures(failures),
    ...aside,
  ])
  process.exit(1)
}

// Lets the spec import the pure helpers without running the gate. See `assert-preview-host.mjs`
// for why both sides go through `realpathSync`.
const invokedAs = process.argv[1]

if (invokedAs && realpathSync(invokedAs) === realpathSync(fileURLToPath(import.meta.url))) {
  await main()
}
