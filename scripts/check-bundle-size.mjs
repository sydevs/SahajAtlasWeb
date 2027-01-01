#!/usr/bin/env node

/**
 * The bundle-size budget for the EAGER first-load payload. Run it after `pnpm build` — it
 * measures whatever is in `dist/`, so a stale build gives stale numbers.
 *
 * The figures are gzip at zlib's default level, as Vite's own build report is: a regression
 * detector comparable build-to-build, not the exact bytes a CDN sends. ⚠ The same bytes gzip to
 * different sizes under different zlib builds — a Homebrew Node links macOS's own, and on
 * 2026-12-08 read both big graphs about 0.5 KiB under the official Node, chunk for identical chunk
 * (#645). So quote a figure, or move a budget, only from the `.node-version` pin:
 * `pnpm dlx node@$(cat .node-version) scripts/check-bundle-size.mjs` measures as CI does.
 */

import { existsSync, readFileSync, realpathSync } from 'node:fs'
import { basename, dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'

import { annotate, report } from './_ci-output.mjs'

// --- The budget: one constant, deliberately easy to edit ---

// ⚠ A budget is judged against the SHIPPED payload: a graph's measured size plus its
// `SENTRY_GAP_KIB` entry. A figure in the table below is the uncredentialed measurement unless
// its line says credentialed, so a budget edit has to clear that figure plus the graph's own gap.

// A budget sits just above the payload of the day, tight enough that a newly-eager view trips it.
// RATCHET IT DOWN whenever the payload shrinks, or it re-accumulates the slack it just won.
// `SLACK_RATIO` enforces that rather than trusting this comment to be read.

// ⚠ A dependency bump that collides with `embed` MOVES the figure rather than waiting for a
// person: a change whose only product edit is dependency versions sets `embed` to the next whole
// KiB above its own measured shipped figure, with a row below, and no further (owner decision,
// 2026-12-31). Any other growth still asks. `scripts/AGENTS.md` § `pnpm size` holds the rule.

// ⚠ `embed` carried extra spare for that collision from the #442 rows below until then, and the
// rows read that way. ⚠ `SLACK_RATIO` still bites at 15%, and `src/Widget.standalone.test.ts`
// names the eager graph's barrels and packages, which no amount of spare can see.

// ⚠ `standalone` has no entry here, and must not get one. `main()` judges it against `embed`'s
// SHIPPED figure, because the invariant worth holding is that the standalone shell ships no larger
// than the embed — shipped against shipped, since the two graphs can emit different chunk counts.

// `loader` is the graph a host pays on every page view (#149), budgeted an order of magnitude
// tighter than the other two on purpose: the whole justification for the loader is that a host
// embedding the widget below the fold pays almost nothing until someone scrolls to it. `embed` is
// a deferred cost now, not a free one — it is what a visitor who does look at the widget waits for.

// Every step to today's three figures, newest first, as standalone/embed and as
// loader. `git log -p` on this constant holds each one in full, dated.
//
//   367      363.1/364.1  #768  embed only, and down: i18next's language detector left both graphs,
//                           −2.1 KiB on `main` at #766, which shipped 367.5/368.3 under the 372
//                           below. Shipped 365.4/366.2 under Node 22.23.5: 0.8 spare
//   372      368.4/369.5  #748  embed only. The runtime half of the routine dependency batch,
//                           fifteen packages, ten of them in the shell: @tanstack/react-query,
//                           i18next and its detector, react-hook-form and its resolvers,
//                           react-i18next, react-router, tailwind-merge, tailwind-variants and
//                           zustand. Shipped 370.7/371.6 under Node 22.23.5: embed keeps 0.4 KiB
//                           and standalone sits 1.0 under it. The next whole KiB above shipped
//                           (owner decision, 2026-12-31)
//   371      367.0/368.1  #281  embed only. The component rules reached the atoms every embed
//                           loads: Button's dismiss size and colour (Alert and Chip draw their X
//                           with it), the field context each input reads, one shared row for the
//                           choice inputs: +1.2 KiB (owner decision, 2026-12-26). Measured over
//                           `main` at #741, with its language button in both graphs. Shipped
//                           369.3/370.2 under Node 22.23.5: 0.8 spare
//   369      365.4/366.5  #281  embed only. An `iconOnly` Button draws its own Radix Tooltip from
//                           its label, and Button is in the shell, so `@radix-ui/react-tooltip`
//                           rides with every embed (owner decision, 2026-12-24: one string for
//                           the hint and the screen-reader name). +6.6 KiB on the 362.2 embed
//                           shipped without it. Shipped 367.8/368.8 under Node 22.23.5: 0.2 spare
//   364      359.7/361.0  #718  embed only. A mobile app's map reports through `announceEmbed`
//                           itself, with `app` set, rather than a sender only the standalone
//                           entry loads: one call site and one send path, chosen over 0.03 KiB
//                           (owner decision, 2026-12-18). Shipped 362.0/363.3 under Node 22.23.5,
//                           on the 364 #724 had just taken to 0.1 spare, so embed keeps 0.7
//   364      359.5/360.7  #724  embed only. Dialogs and menus drawn on `z-above-host`, and the
//                           Modal filling a phone's screen, are 0.2 KiB of generated CSS and
//                           class strings, on a graph main left 0.1 spare, as #568 and #435
//                           were. Shipped 361.8/363.0 under Node 22.23.5: embed keeps 1.0 KiB
//   363      358.8/359.3  #682  the runtime half of the routine dependency batch — @sentry/browser
//                           11.15.0 to 11.27.0, mapbox-gl, react-router and the @turf/* set among
//                           some thirty packages, plus colord's lab plugin registered where it is
//                           read. Shipped 361.1/361.6 under Node 22.23.5, leaving embed 1.4 KiB
//                           and putting standalone 0.5 under embed. The raise is wider than the
//                           0.2-to-0.8 KiB the rows below settled for: four groups had been
//                           deferred on this gate, and a margin that thin defers the next one
//                           too.
//   loader 3.7          #666  the script's `base` (path routing's prefix), one more read in
//                           the loader's parse, put the shipped 3.6 KiB over its 3.6 budget
//                           by under 0.05 KiB. The check stays in the widget (`pageBase`).
//                           Standalone/embed shipped 357.8/358.2 under Node 22.23.5.
//   358/359  355.5/355.9  #666  the home view: the router codec reads and spells a bare page
//                           as the home region or script `home`, and the world list as
//                           `/world`, over #669, measured 355.5/355.9 by CI's Node. Shipped
//                           357.8/358.2, so standalone keeps 0.2 KiB spare and embed 0.8. The
//                           loader graph is unchanged by it, at 3.1/3.6
//   358/359  354.7/355.7  #669  the event page's not-offered note and the C1 description in
//                           the English boot resource, over
//                           #668's per-locale feed: together +0.3/+0.2 KiB over `main` at
//                           #653, by CI's Node, where standalone was 0.3 spare and embed 0.2.
//                           Each keeps 1.0 KiB spare
//   357/358  354.4/355.5  #653  the Sentry gap re-measured at the 15 chunks both graphs
//                           emit, +0.7/+0.6 on their shipped figures. Both budgets hold:
//                           standalone keeps 0.3 KiB spare, embed 0.2
//   357/358  354.3/355.4  #645  the place line every surface reads (`lib/shape/place-line`), the
//                           region ancestry the slim view-models carry, and the place filter's
//                           toggle and Place question, +0.6/+0.6 KiB over `main` at 2ebbf73d,
//                           353.7/354.8 by CI's Node. Shipped 355.9/357.1, so standalone keeps
//                           1.1 KiB spare and embed 0.9
//   356/357  353.5/354.6  #644  the four country readers find a country in the tree by its
//                           `isoCode`, so `countryOfPath`, the browsed country's lookup and
//                           the recovery offer's home node are +0.3/+0.4 KiB over `main` at
//                           05bba0f, measured at 353.2/354.2. Standalone had 0.2 KiB spare
//                           there and embed 0.1, as #531 and #435 were. Standalone keeps
//                           0.9 KiB spare, embed 0.7
//   355/356  352.2/353.6  #318  re-measured over #576 below, whose +0.4 KiB on both graphs it
//                           takes as it stands; this flow's checks load in chunks of their
//                           own. Standalone keeps 1.2 KiB spare, embed 0.7
//   350/352  348.0/349.4  #576  The boot panel reads the calendar's view off the address, so a
//                           deep-linked Week loads in the 352px panel it opens in rather than
//                           the full-width one. `lib/shape/calendar-view` is the leaf split
//                           off for it, holding the view parameter and no luxon; +0.4 KiB on
//                           both graphs, over `main` at 1e9c63a measured at 347.6/349.0.
//                           `embed` had 0.3 KiB spare there, so the split overruns it by 0.1
//                           and `embed` takes 352; `standalone` keeps 350, on 0.4 spare
//   355/356  351.5/352.9  #318  the rebuilt add-a-class flow: its copy in the English boot
//                           resource (~2.5 KiB gz of `submit`, every key the four steps,
//                           Check and the six correction answers read) and the map's Add a
//                           class control, re-measured over the two #568 rows below —
//                           their gap and probe land on this flow too. Standalone keeps
//                           1.9 KiB spare, embed 1.4
//   350/351  347.8/349.2  #318  the `add`/`correct` routes, the footnote links into them,
//                           the mailing-list schema field and the `submit` copy in the
//                           English snapshot, +1.2 KiB on both graphs over #556 and #565.
//                           Standalone keeps 1.0 KiB spare, embed 0.6
//   350/351  347.5/348.9  #568  the Sentry gap re-measured at the 11 chunks both graphs
//                           emit, +0.4/+0.5 on their shipped figures. `standalone` was
//                           already 0.1 over at the true gap and rises with it; `embed`
//                           the row below had just cleared
//   349/351  347.5/348.9  #568  embed only. The dropped-region probe, `browserRegion`
//                           and the region parameters it feeds are +0.1 KiB, on a graph
//                           main left 0.1 spare — as #531 and #435 were
//   349/350  346.5/347.9  #556  xstate 5, +11.6/+11.8 KiB: the challenge machine reaches
//                           both shells through the app-wide report form, and page
//                           ownership the embed's through `Widget.tsx`; the locate and
//                           sheet machines reuse it from the lazy interface. Each budget
//                           keeps the ~1 KiB it had spare before
//   338  334.8/336.0  #531  embed only. The first screen's title, its location line
//                           (the Alert, Near me's hook and the guess's rules) and its
//                           sheet stop took the last of the headroom, as #435 did
//   336  321.9/323.1  #449  framer-motion 14, merged in from `main`, +5.8 KiB;
//                           budget held, as above
//   336  316.1/317.2  #446  React 19: `react` + `react-dom/client` alone gzip
//                           22.6 KiB larger than 18.3.1, helmet-async 3 0.7
//                           more; budget held, as above
//   336  289.8/290.9  #442  the zod enums moved to `z.enum`'s object form, so
//                          `satisfies Record<Theirs, Theirs>` could replace a
//                          hand-rolled equality type, +0.1
//   336  289.7/290.8  #442  framer-motion's `m` with the animation features
//                          alone, −13.2 KiB; budget held, as above, and `embed`
//                          back to 336 — #435 raised it for 0.4 KiB on 0.2
//                          spare, and this row leaves 44
//   336  301.3/302.4  #442  the shell stopped importing the molecules barrel,
//                          −30.9 KiB; budget held, as above
//   338  333.9/335.0  #435  embed only. The 44px tap areas, the row spacing
//                           they need and the contrast fixes are 0.4 KiB of
//                           generated CSS, on a graph main left 0.2 spare
//   336  331.9/333.0  #413  dependency batch; gzip paid for a different mix
//   334  330.1/331.2  #389  `colord/plugins/lab`, which every embed owes
//   330  326.8/328.6  #367  zod 4 (GHSA-mrhx-c7xc-m3w5), eager via every fetcher
//   318  307.8/309.6  #246  tailwindcss 3 → 4
//   310  299.3/301.3  #161  the map interface went behind a lazy seam, −83 KiB
//   395  382.1/383.6  #96   calendar, registration and share drawers lazied
//   495  479.5/480.4  #99
//
//   3.6  2.84/3.31 credentialed  `auto.js` split off as a classic-script bridge,
//                                for Wix, so the graph gained a whole chunk
//   3.2  2.5                     vite 8.3.5's `__vitePreload` is 1519 raw bytes
//                                against 8.3.4's 2444
//   3.8  2.9                     #199's dependency batch took 0.3 KiB off the
//                                graph and tripped the ratchet

// ⚠ Ratchet `embed` back below 330 if the zod schemas ever leave the eager
// graph. `standalone` follows it down by itself, having no budget to move.

// ⚠ #003 ratcheted a budget down while ADDING a package: Lucide's tree-shaken
// glyphs cost less than the hand-drawn path data they replaced. A swap that
// adds a dependency can still win space.
export const BUDGET_KIB = {
  loader: 3.7,
  embed: 367,
}

// What `@sentry/vite-plugin`'s per-chunk debug-ID snippet adds to each graph, in KiB, for a build
// with no token to trigger it (`docs/rules/deployment.md`). It scales with chunk count rather than
// bytes, so it is per-graph. Measured with the plugin at 11.30.0, built plain and then under
// `ci.yml`'s dry run: standalone 368.391→370.683, loader 3.146→3.612, embed 369.542→371.676.
//
// ⚠ Measure a new graph before giving it an entry, and re-measure all three when a chunk count
// moves — the gate fails until you do. `standalone` read 1.1 at ca3f207, 1.6 at 11 chunks, 2.1 at
// 14, 2.3 at today's 15 and 2.6 at 17, about 0.15 a chunk, so a figure left at a lower count
// understates the shipped payload: the #413 direction, and it moves the derived figures above too.
export const SENTRY_GAP_KIB = {
  standalone: { kib: 2.3, chunks: 15 },
  loader: { kib: 0.5, chunks: 3 },
  embed: { kib: 2.1, chunks: 14 },
}

// Both gap failures end on this. The CI step's name is the half that drifts
// when there are two copies of it.
const REMEASURE =
  'Build the graph twice — once plain, once under the ' +
  '"Source-map upload chain (offline dry run)" step in ci.yml — and enter the difference ' +
  'in scripts/check-bundle-size.mjs with the chunk count you took it at.'

// `@sentry/vite-plugin` names the snippet it injects, so a build that already carries it is
// recognisable and the gap must not be added twice. ⚠ Match this identifier, never
// `_sentryDebugIds`, which the Sentry SDK's own lookup code spells and every build emits: it sits
// in a lazy chunk outside all three graphs today, one re-chunk from scoring every gap at zero.
const DEBUG_ID_MARKER = '_sentryDebugIdIdentifier'

/**
 * Did a credentialed build already inject the snippet into every chunk here?
 *
 * ⚠ Every chunk, not any. The plugin injects into all of them — 26 of 26
 * emitted files under a token, 0 of 26 without one — so a `dist/` mixing the
 * two kinds of build scores as uncredentialed and is charged the gap. That is
 * the direction #413 was wrong in, and the only one this detection may fail in.
 */
export function hasDebugIds(files, read) {
  return files.length > 0 && files.every((file) => read(file).includes(DEBUG_ID_MARKER))
}

// A budget far above the real payload is a green check that checks nothing, so running far UNDER
// budget fails too: bring `BUDGET_KIB` down in the same commit that won the space. It is also the
// only guard on a half-broken import walker, whose regexes over minified output collapse a graph
// silently. No floor under this ratio since #414 — both rules read the shipped figure now.
const SLACK_RATIO = 0.15

const DIST = resolve(import.meta.dirname, '..', 'dist')
const KIB = 1024

/** The gzipped size of one built file, in bytes. */
function gzipBytes(file) {
  return gzipSync(readFileSync(file)).length
}

/**
 * The static import specifiers in a built ES module.
 *
 * Two shapes cover rolldown's output: `… from "./x.js"` and the bare side-effect `import "./x.js"`.
 * A dynamic `import("./x.js")` has a paren before the quote, so it matches neither — the point.
 * Anything resolving outside `dist/` is discarded, so a stray literal cannot inflate the total.
 *
 * ⚠ **Excluding a dynamic import hid a real regression for one PR.** One is a second hop only when
 * the module HOLDING it is lazy: `react-map-gl` 7 ran `import('mapbox-gl')` at module scope, so
 * 485 KiB gzipped was fetched with the payload while this gate read comfortable. Check what a
 * heavy dependency's module BODY does, not only how the app imports it.
 */
export function staticImports(file, dist = DIST) {
  const code = readFileSync(file, 'utf8')
  const here = dirname(file)
  const specifiers = [
    ...[...code.matchAll(/\bfrom\s*["']([^"']+)["']/g)].map((m) => m[1]),
    ...[...code.matchAll(/\bimport\s*["']([^"']+)["']/g)].map((m) => m[1]),
  ]

  return [...new Set(specifiers)]
    .filter((s) => s.startsWith('.'))
    .map((s) => join(here, s))
    .filter((target) => inDist(target, dist))
}

/**
 * Is this a real file inside `dist/`?
 *
 * Existence alone does not prove it: `../../../etc/hosts` resolves and exists, and this script
 * would then gzip it and name it in the summary. Containment is what makes `staticImports`' claim
 * true — a stray literal cannot inflate the total.
 */
function inDist(file, dist) {
  return resolve(file).startsWith(dist + sep) && existsSync(file)
}

/** Walks the static import closure from an entry file. Returns absolute paths. */
export function importClosure(entry, dist = DIST) {
  const seen = new Set([entry])
  const queue = [entry]

  while (queue.length) {
    for (const next of staticImports(queue.pop(), dist)) {
      if (seen.has(next)) continue
      seen.add(next)
      queue.push(next)
    }
  }

  return [...seen]
}

/**
 * What an HTML shell declares: its entry scripts, and its modulepreload hints.
 *
 * ⚠ Kept apart, because only an entry may start a walk. A hint is a chunk the entry imports,
 * so a closure walked from one is a plausible graph with the entry chunk missing.
 */
export function htmlGraph(html, dist = DIST) {
  const source = readFileSync(html, 'utf8')

  // This applies the same containment rule as the walker above. An
  // absolute or CDN href would otherwise become a bogus path, and reach
  // `gzipBytes` as a bare `ENOENT` error.
  const inside = (pattern) =>
    [...source.matchAll(pattern)]
      .map((m) => join(dist, m[1].replace(/^\//, '')))
      .filter((file) => inDist(file, dist))

  return {
    entries: inside(/<script[^>]+type="module"[^>]+src="([^"]+)"/g),
    hints: inside(/<link[^>]+rel="modulepreload"[^>]+href="([^"]+)"/g),
  }
}

/**
 * Scores one graph's measured size against its budget, in shipped terms.
 *
 * `kib` is what this build contains; `shipped` is what a visitor downloads, and only `shipped`
 * feeds the verdicts — on #413, 333.0 KiB measured against that day's 334 budget, 334.2 shipped.
 *
 * `credentialed` says this build already emitted the debug-ID snippet, so its measured size IS its
 * shipped size, and adding the gap would red a loader graph 0.34 KiB inside budget. `chunks` is how
 * many it emitted: the gap scales with that count, so one taken at another measures a different
 * build and `stale` refuses the verdict — except when credentialed, which pays no gap. `budget`
 * overrides the `BUDGET_KIB` default; the ⚠ beside it says which graph and why.
 *
 * @param {string} name
 * @param {number} kib
 * @param {number} chunks
 * @param {boolean} [credentialed]
 * @param {number} [budget]
 */
export function score(name, kib, chunks, credentialed = false, budget = BUDGET_KIB[name]) {
  const gap = SENTRY_GAP_KIB[name]

  // Without these checks, an unentered graph makes `spare` equal `NaN`.
  // `NaN` fails every comparison below, so a new entry would report
  // `undefined KiB` and pass the check.
  if (budget === undefined) {
    throw new Error(`No BUDGET_KIB entry for the "${name}" graph, and main() injected none for it.`)
  }

  if (typeof gap?.kib !== 'number' || typeof gap?.chunks !== 'number') {
    throw new Error(`No usable SENTRY_GAP_KIB entry for the "${name}" graph. ${REMEASURE}`)
  }

  const shipped = credentialed ? kib : kib + gap.kib
  const spare = budget - shipped

  return {
    name,
    kib,
    shipped,
    budget,
    spare,
    credentialed,
    chunks,
    gapChunks: gap.chunks,
    over: spare < 0,
    under: spare > budget * SLACK_RATIO,
    stale: !credentialed && chunks !== gap.chunks,
  }
}

/** Measures one named graph: per-file gzip sizes, sorted heaviest first. */
function measure(name, files, budget) {
  const parts = files
    .map((file) => ({ file: relative(DIST, file), bytes: gzipBytes(file) }))
    .sort((a, b) => b.bytes - a.bytes)

  const kib = parts.reduce((sum, p) => sum + p.bytes, 0) / KIB

  return {
    parts,
    ...score(
      name,
      kib,
      files.length,
      hasDebugIds(files, (f) => readFileSync(f, 'utf8')),
      budget,
    ),
  }
}

/**
 * The graphs `main` scores, as absolute paths — or `failure`, the first reason the build in
 * `dist` cannot be measured.
 *
 * A function of the directory so `check-bundle-size.test.ts` can hand it a build shaped to trip
 * each refusal. The walkers are regexes over a bundler's output, and nothing else says they
 * still match it.
 *
 * @param {string} [dist]
 * @returns {{ failure: string } | { declared: string[], loaded: string[], embedGraph: string[],
 *   loaderGraph: string[] }}
 */
export function eagerGraphs(dist = DIST) {
  const indexHtml = join(dist, 'index.html')
  const embedJs = join(dist, 'embed.js')
  const autoJs = join(dist, 'auto.js')
  const loaderJs = join(dist, 'loader.js')

  // This names the missing paths. If the build succeeded and one of these
  // files was renamed instead — `entryFileNames` sets the embed filename
  // in vite.config.ts — the error message points at the rename. It does
  // not send someone to rebuild a build they just ran.
  const missing = [indexHtml, embedJs, autoJs, loaderJs].filter((f) => !existsSync(f))

  if (missing.length) {
    return {
      failure:
        `Bundle-size check found no build output at ${missing.map((f) => relative(dist, f)).join(', ')} ` +
        '— run `pnpm build` first, or update the entry names in scripts/check-bundle-size.mjs ' +
        'if vite.config.ts renamed them.',
    }
  }

  // The shell's preload list is what the readiness report measured; the closure walked from the
  // entry is what the browser pulls. They agree today, and this scores their UNION, so a dropped
  // preload hint can never make the payload look smaller than it is — only raise the report's
  // warning.
  const shell = htmlGraph(indexHtml, dist)
  const declared = [...shell.entries, ...shell.hints]

  if (!shell.entries.length) {
    return {
      failure:
        'Found no entry script in dist/index.html — the shell markup has changed, so ' +
        'the standalone payload cannot be measured. Fix htmlGraph() in ' +
        'scripts/check-bundle-size.mjs.',
    }
  }

  const loaded = importClosure(shell.entries[0], dist)
  const embedGraph = importClosure(embedJs, dist)
  // A host pays for both halves of the loader on every page view: `auto.js`, the classic-script
  // bridge that imports nothing (`pnpm assert:classic` holds that), and the module it inserts.
  const loaderGraph = [autoJs, ...importClosure(loaderJs, dist)]

  // The whole loader split rests on this seam: `loader.js` must reach `embed.js` only through a
  // DYNAMIC import. Rolldown would hoist `embed.js` into the loader's graph if the `import(…)`
  // became a top-level import, and the widget would still work — every host would just silently
  // pay the full payload on every page view. The budget above catches that only as a number.
  if (loaderGraph.some((file) => basename(file) === 'embed.js')) {
    return {
      failure:
        "loader.js statically imports embed.js — the widget is back in the loader's eager graph, " +
        'so every host pays the full payload up front again. The import in src/loader/index.ts ' +
        'must stay a dynamic `import()`.',
    }
  }

  // The same seam, one size down — the half that actually got through (#153). A VALUE import
  // across it puts a chunk in both graphs, invisible to the check above and too cheap for the
  // budget; duplicate the value into `src/loader/literals.ts` and pin both copies in
  // `src/loader/literals.test.ts`. Rolldown's own runtime helpers are exempt, so a rename fires.
  const BUNDLER_HELPER = /^(preload-helper|rolldown-runtime)-/
  const shared = loaderGraph.filter(
    (file) => embedGraph.includes(file) && !BUNDLER_HELPER.test(basename(file)),
  )

  if (shared.length) {
    return {
      failure:
        `loader.js and embed.js share ${shared.length} chunk(s) — ${shared.map((f) => basename(f)).join(', ')}. ` +
        'A value import across the loader/widget seam puts a chunk in both graphs, so every host ' +
        'fetches it up front whether or not the widget ever renders. Duplicate the value into ' +
        'src/loader/literals.ts and pin it in literals.test.ts instead — or, if rolldown has ' +
        'renamed its runtime helpers, add the new name to BUNDLER_HELPER here.',
    }
  }

  // The walkers are regexes over minified output, and their silent failure mode is finding
  // NOTHING: a payload of one small entry file, scored as an under-budget pass that means the
  // opposite of what it says. A real graph has several chunks; one file means rolldown's output
  // shape has moved.
  for (const [entry, graph] of [
    ['index.html', loaded],
    ['embed.js', embedGraph],
  ]) {
    if (graph.length < 2) {
      return {
        failure:
          `Import walker found no chunks for ${entry} — the build's output shape has ` +
          'probably changed, and these sizes cannot be trusted. Fix staticImports() ' +
          'in scripts/check-bundle-size.mjs.',
      }
    }
  }

  return { declared, loaded, embedGraph, loaderGraph }
}

function main() {
  const eager = eagerGraphs()

  if ('failure' in eager) {
    annotate('error', eager.failure)
    process.exit(1)
  }

  const { declared, loaded, embedGraph, loaderGraph } = eager
  // Measured first because `standalone` is budgeted against it (⚠ beside `BUDGET_KIB`).
  const embed = measure('embed', embedGraph)
  const graphs = [
    measure('standalone', [...new Set([...declared, ...loaded])], embed.shipped),
    measure('loader', loaderGraph),
    embed,
  ]

  const lines = [
    '### Bundle size — eager payload (gzipped)',
    '',
    '| Graph | Measured | Shipped | Budget | |',
    '| --- | ---: | ---: | ---: | :-- |',
  ]

  for (const g of graphs) {
    const verdict = g.over
      ? `❌ over by ${(-g.spare).toFixed(1)} KiB`
      : `✅ ${g.spare.toFixed(1)} KiB spare`

    lines.push(
      `| \`${g.name}\` | ${g.kib.toFixed(1)} KiB | ${g.shipped.toFixed(1)} KiB | ${g.budget.toFixed(1)} KiB | ${verdict} |`,
    )
  }

  // Otherwise the two columns agreeing reads as a bug in the gate. Named per
  // graph rather than per build, so a `dist/` holding chunks from both kinds of
  // build says so instead of looking uniform.
  const asShipped = graphs.filter((g) => g.credentialed)

  if (asShipped.length) {
    lines.push(
      '',
      `> ${asShipped.map((g) => `\`${g.name}\``).join(', ')} already ` +
        `${asShipped.length === 1 ? 'carries' : 'carry'} the Sentry debug-ID snippet, so ` +
        'the measurement IS the shipped payload and no gap was added.',
    )
  }

  lines.push('', '<details><summary>Chunks in each graph</summary>', '')

  for (const g of graphs) {
    lines.push(`**${g.name}**`, '')
    for (const p of g.parts) {
      lines.push(`- \`${p.file}\` — ${(p.bytes / KIB).toFixed(1)} KiB`)
    }
    lines.push('')
  }

  lines.push('</details>')

  const hinted = new Set(declared)
  const undeclared = loaded.filter((f) => !hinted.has(f)).map((f) => relative(DIST, f))

  if (undeclared.length) {
    lines.push(
      '',
      `> ⚠️ Loaded by \`index.html\` but not preloaded: ${undeclared.map((f) => `\`${f}\``).join(', ')}.` +
        ' Counted in the total above, but a visitor discovers them a round trip late.',
    )
  }

  const over = graphs.filter((g) => g.over)
  const stale = graphs.filter((g) => g.stale)
  // `under`'s advice prints in the report, which is above the stale exit, so a
  // stale graph would collect "lower BUDGET_KIB" off a column the same report
  // calls wrong. `over` reaches only an annotate the stale exit precedes.
  const under = graphs.filter((g) => g.under && !g.stale)
  const moved = (list) =>
    list.map((g) => `${g.name} was measured at ${g.gapChunks}, emits ${g.chunks}`).join('; ')
  // A remedy naming `BUDGET_KIB` is wrong for a graph bounded by another graph (#682), so each
  // message carries the clause beside the graph it applies to.
  const borrowed = (g) =>
    BUDGET_KIB[g.name] === undefined
      ? " (budget: the embed graph's shipped size — nothing to raise or lower)"
      : ''
  const name = (list) =>
    list
      .map(
        (g) =>
          `${g.name} ships ${g.shipped.toFixed(1)} of ${g.budget.toFixed(1)} KiB${borrowed(g)}`,
      )
      .join('; ')

  if (stale.length) {
    lines.push(
      '',
      `> ⚠️ The Sentry gap no longer measures this build: ${moved(stale)}. ` +
        'Re-measure before reading the shipped column.',
    )
  }

  if (under.length) {
    lines.push(
      '',
      `> 📉 ${under.map((g) => `\`${g.name}\`${borrowed(g)}`).join(' and ')} now ` +
        `${under.length === 1 ? 'ships' : 'ship'} further under budget than ` +
        `${SLACK_RATIO * 100}%. Lower \`BUDGET_KIB\` to lock the win in.`,
    )
  }

  report(lines)

  // First of the three: a graph pushed over by a stale gap would otherwise
  // collect the advice to raise its budget.
  if (stale.length) {
    annotate(
      'error',
      `The Sentry gap was measured at another chunk count: ${moved(stale)}. It scales with ` +
        `that count, so the shipped column above is wrong. ${REMEASURE}`,
    )
    process.exit(1)
  }

  if (over.length) {
    annotate(
      'error',
      `Bundle size over budget: ${name(over)}. Either reduce the eager payload, or — if ` +
        'the growth is intended and justified — raise BUDGET_KIB in ' +
        'scripts/check-bundle-size.mjs in the same commit, with the reason in the commit ' +
        'message.',
    )
    process.exit(1)
  }

  // This fails the check rather than only warning. A notice would leave the budget describing a
  // payload that no longer exists — the same silent-green failure this whole script is aimed at,
  // and also what a half-broken import walker looks like, where a passing check would be actively
  // false.
  if (under.length) {
    annotate(
      'error',
      `Bundle size is far UNDER budget: ${name(under)}. ` +
        'If the payload really shrank, lower BUDGET_KIB in scripts/check-bundle-size.mjs ' +
        'to match — a budget this loose stops detecting anything. If it did not, the ' +
        'import walker has stopped seeing part of the graph and these numbers are wrong.',
    )
    process.exit(1)
  }
}

// Lets the spec import `score` without running the check. `realpathSync` on both sides, as
// `assert-preview-host.mjs` does, because `process.argv[1]` keeps a symlink's path while
// `import.meta.url` resolves to the target, and a guard reading false here exits 0 having measured
// nothing. ⚠ Tested first: `realpathSync('')` throws ENOENT, so a defaulted empty would crash.
const invokedAs = process.argv[1]

if (invokedAs && realpathSync(invokedAs) === realpathSync(fileURLToPath(import.meta.url))) {
  main()
}
