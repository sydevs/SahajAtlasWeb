import { existsSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

import { LIVE_PREVIEW_HEADER } from './config/live-preview/request'

import {
  readSource,
  readSourceWithoutComments as read,
  sourceFiles,
  stripComments,
} from '@/test-support/source-tree'

/**
 * What the embedded `<sahaj-atlas>` element is not allowed to reach.
 *
 * Live preview was safe by accident until now: capture only fired when the pathname was
 * `/preview`, so wiring it into the widget would have been visibly pointless. That gate is
 * gone — a token on any URL opens a session — and nothing structural replaced it. The three
 * standalone-only modules would all misbehave inside a host page, and none would say so:
 *
 * - **`config/live-preview/boot.ts`** rewrites `window.location`. Embedded, that URL is the
 *   HOST's, and the widget would be rewriting a URL it does not own — in their address bar, on
 *   their analytics, in their `document.referrer`, in whatever their page does with `location`.
 * - **`config/live-preview/clients.ts`** repaints the whole app from a message and answers the
 *   CMS with what it rendered. Embedded, nothing can open that session, so the widget would
 *   carry a listener and a handshake no host page can ever reach.
 * - **`config/live-preview/token.ts`** is bytes the widget has no use for, in a graph with a
 *   hard budget and single-digit KiB spare.
 * - **`config/live-preview/request.ts`** spends the credential. No host page can open a
 *   session — the writer list below closes that — so it must not carry the code that would
 *   use one, nor the header name a writer would need (#217).
 *
 * ⚠ **This walks the real import graph, static AND dynamic.** A `lazy(() => import(…))` is
 * still the widget reaching it, just later — and the size gate cannot see this class of
 * mistake at all, because a shared chunk costs no bytes.
 *
 * `config/live-preview/protocol.ts` is deliberately absent from the list. The request
 * interceptor and `App` both read the session it holds, so it IS in both graphs — which is why
 * that folder is split at all, and why it holds nothing but the state and the names.
 * Everything that BEHAVES is on the other side of this line.
 */

// `readRepoSource` returns text, and `importGraph` needs a real directory: it resolves every
// specifier on disk with `existsSync` / `statSync` below, which takes absolute paths (#289).
// Naming `repo-source` for its `REPO_ROOT` instead would put this spec in that module's own
// per-edit selection, which is already 15 of a ceiling of 16.
//
// ⚠ The disable is rule-wide, so #302's `new URL` ban is off on this line too. That ban guards
// an at-import crash under the WEB transform, and this spec is node-only, so there is nothing
// here for it to catch. Give this file a jsdom docblock and the exemption has to narrow.
// eslint-disable-next-line no-restricted-syntax
const SRC = dirname(fileURLToPath(import.meta.url))

/** Every specifier a module imports: `from '…'`, a bare side-effect import, and `import('…')`. */
function specifiers(source: string): string[] {
  const code = stripComments(source)
  const found: string[] = []

  for (const pattern of [
    /\bfrom\s+['"]([^'"]+)['"]/g,
    /\bimport\s+['"]([^'"]+)['"]/g,
    /\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g,
  ]) {
    for (const match of code.matchAll(pattern)) found.push(match[1])
  }

  return found
}

/**
 * Only the specifiers that survive the build as a STATIC edge: a value import, a value
 * re-export, a side-effect import. `import type`, an all-`type` brace list and `import('…')`
 * are each erased or deferred, so none of them puts a module in an entry's first download.
 *
 * ⚠ A type imported without the `type` keyword reads as a value here, though the build erases
 * it. Say `import type`.
 */
function staticSpecifiers(source: string): string[] {
  const code = stripComments(source)
  const found: string[] = []
  const clauses = /\b(?:import|export)\s+(type\s+)?([\w$\s,{}*]+?)\s+from\s+['"]([^'"]+)['"]/g

  for (const [, typeOnly, clause, specifier] of code.matchAll(clauses)) {
    const names = clause
      .trim()
      .match(/^\{([^}]*)\}$/)?.[1]
      .split(',')
    const erased = names?.every((name) => !name.trim() || name.trim().startsWith('type '))

    if (!typeOnly && !erased) found.push(specifier)
  }

  for (const match of code.matchAll(/\bimport\s+['"]([^'"]+)['"]/g)) found.push(match[1])

  return found
}

/** Our own modules only. A package specifier resolves to nothing here, which is the point. */
function resolveModule(specifier: string, fromFile: string): string | null {
  const base = specifier.startsWith('@/')
    ? join(SRC, specifier.slice(2))
    : specifier.startsWith('.')
      ? resolve(dirname(fromFile), specifier)
      : null

  if (!base) return null

  for (const candidate of [
    base,
    `${base}.ts`,
    `${base}.tsx`,
    ...['index.ts', 'index.tsx'].map((f) => join(base, f)),
  ]) {
    if (/\.tsx?$/.test(candidate) && existsSync(candidate) && statSync(candidate).isFile()) {
      return candidate
    }
  }

  return null
}

function importGraph(entry: string, specifiersOf = specifiers): Set<string> {
  const seen = new Set<string>()
  const pending = [entry]

  while (pending.length) {
    const file = pending.pop()!

    if (seen.has(file)) continue
    seen.add(file)

    for (const specifier of specifiersOf(readFileSync(file, 'utf8'))) {
      const resolved = resolveModule(specifier, file)

      if (resolved) pending.push(resolved)
    }
  }

  return new Set([...seen].map((file) => relative(SRC, file).split(sep).join('/')))
}

const BOOT = 'config/live-preview/boot.ts'
const CLIENTS = 'config/live-preview/clients.ts'
const REQUEST = 'config/live-preview/request.ts'
const TRANSLATIONS = 'config/live-preview/translations.ts'

/** The modules only the standalone entry may reach. */
const STANDALONE_ONLY = [
  BOOT,
  CLIENTS,
  'config/live-preview/token.ts',
  REQUEST,
  TRANSLATIONS,
  'config/live-preview/translation-preview.ts',
  'config/live-preview/sample.ts',
]

/** Which of a set of modules spell a string in code, rather than in a comment about it. */
const modulesCarrying = (modules: Iterable<string>, literal: string) =>
  [...modules].filter((module) => read(module).includes(literal))

describe('the widget entry', () => {
  const widgetGraph = importGraph(join(SRC, 'Widget.tsx'))

  it.each(STANDALONE_ONLY)('cannot reach %s, by any import', (module) => {
    expect(widgetGraph).not.toContain(module)
  })

  it('cannot reach the standalone entry either', () => {
    expect(widgetGraph).not.toContain('main.tsx')
  })

  it('does reach the protocol, which carries the session both entries share', () => {
    // The negative assertions above are worth nothing unless this walker can actually see a
    // live-preview module. Without this they would pass just as happily against a broken
    // resolver that found nothing at all.
    expect(widgetGraph).toContain('config/live-preview/protocol.ts')
  })

  it('spells the preview header name in no module it can reach', () => {
    // ⚠ The walk above is about behaviour; this is about the WIRE NAME, and a writer needs
    // nothing else (#217). The literal comes off the real constant, so a rename cannot point
    // this scan at a string nothing uses.
    expect(modulesCarrying(widgetGraph, LIVE_PREVIEW_HEADER)).toEqual([])
  })

  it('finds that name where it does live, or the scan above proves nothing', () => {
    expect(modulesCarrying(SOURCES, LIVE_PREVIEW_HEADER)).toEqual([REQUEST])
  })
})

const SOURCES = sourceFiles({ includeStories: true })

/**
 * Payload's own live-preview hook is admin-only, and must stay behind the one lazy seam.
 *
 * The graph walk above cannot see this: a package specifier resolves to nothing there, by
 * design. Nor can `pnpm size` — 1.6 KiB gzipped disappears inside the embed graph's spare
 * budget, and the gate would pass while every host on every page view paid for a hook only a
 * CMS editor can ever trigger. A closed importer list is what makes the seam enforceable, in
 * the manner of `config/responsive.test.ts`. A second importer is not automatically wrong, but
 * it is always a decision somebody has to make deliberately, and this is where they are asked.
 */
describe('the Payload live-preview library', () => {
  const importers = SOURCES.filter((path) =>
    specifiers(readSource(path)).some((specifier) =>
      specifier.startsWith('@payloadcms/live-preview'),
    ),
  )

  it('is imported by the lazily-mounted controller, its arms, and the two scoped sessions', () => {
    expect(importers).toEqual([
      'components/live-preview/LivePreviewController.tsx',
      'components/live-preview/SubmissionLivePreview.tsx',
      // Standalone-only, and the list above keeps it out of the embed graph, so
      // the ready handshake costs a host nothing. It takes one 6-line function.
      CLIENTS,
      // Hands the translations session its handshake, so the lazy chunk imports nothing eager.
      'main.tsx',
    ])
  })
})

/** Every module under `src/` that imports one of ours, by its path relative to `src/`. */
const importersOf = (module: string) =>
  SOURCES.filter((path) =>
    specifiers(readSource(path)).some(
      (specifier) => resolveModule(specifier, join(SRC, path)) === join(SRC, module),
    ),
  )

/**
 * Each standalone-only module's closed importer list, in the manner of
 * `config/responsive.test.ts`. A second importer is not automatically wrong — but it is always
 * a decision somebody has to make deliberately, and this is where they are asked to make it.
 *
 * `request.ts` is the one the widget's own graph could re-enter by: `applyRequestContext`
 * reaches the decorator through a slot rather than an import, so an importer appearing beside
 * `boot.ts` is someone re-attaching the credential by hand.
 */
describe.each([
  [BOOT, ['main.tsx']],
  [CLIENTS, ['main.tsx']],
  [REQUEST, [BOOT]],
])('%s', (module, expected) => {
  it('is imported by that list and by nothing else', () => {
    expect(importersOf(module)).toEqual(expected)
  })
})

const PROTOCOL = join(SRC, 'config/live-preview/protocol.ts')

/** The name a module binds the session singleton to, or `null` where it imports no default. */
function sessionBinding(source: string, fromFile: string): string | null {
  const code = stripComments(source)
  const pattern = /\bimport\s+([A-Za-z_$][\w$]*)\s*(?:,[^'"]*?)?\bfrom\s+['"]([^'"]+)['"]/g

  for (const match of code.matchAll(pattern)) {
    if (resolveModule(match[2], fromFile) === PROTOCOL) return match[1]
  }

  return null
}

/** Whether a module MUTATES the session, as against the four that only read it. */
function writesSession(source: string, binding: string): boolean {
  const code = stripComments(source)

  return (
    new RegExp(String.raw`\bObject\.assign\s*\(\s*${binding}\b`).test(code) ||
    new RegExp(String.raw`\b${binding}\.\w+\s*=(?![=>])`).test(code)
  )
}

/**
 * Who may open a live-preview session.
 *
 * The graph walk above keeps `boot.ts` out of the widget, but `protocol.ts` holds the session
 * itself and IS in both graphs — a mutable singleton any importer can assign to.
 *
 * ⚠ **This one list guards both halves**, which is why `decorateRequest` hangs off the session
 * rather than sitting in a slot of its own (#217). A write here opens a session on a page we
 * do not own — every `<a>` inert, navigation snapping back, queries pinned to
 * `staleTime: Infinity`, a registration refused — and, since the header is a 30-character
 * string anyone can spell, is also the only way widget-graph code could spend the credential.
 *
 * `boot.ts` verifies a signature before it flips `active`, and reaches only `main.tsx`. Closing
 * the writer list to it is what makes "a session is standalone-only" structural rather than
 * incidental. Reading the session stays open to anyone — four modules do.
 */
describe('the live-preview session', () => {
  const writers = SOURCES.filter((path) => {
    const source = readSource(path)
    const binding = sessionBinding(source, join(SRC, path))

    return binding !== null && writesSession(source, binding)
  })

  it('is opened by the standalone boot module and by nothing else', () => {
    expect(writers).toEqual([STANDALONE_ONLY[0]])
  })
})

/** The package a specifier names, or `null` for one of our own files. */
const packageOf = (specifier: string): string | null =>
  specifier.startsWith('.') || specifier.startsWith('@/')
    ? null
    : specifier
        .split('/')
        .slice(0, specifier.startsWith('@') ? 2 : 1)
        .join('/')

/** Every package the modules of a graph import statically, sorted. */
const packagesOf = (modules: Iterable<string>): string[] =>
  [
    ...new Set(
      [...modules].flatMap((module) =>
        staticSpecifiers(readSource(module)).flatMap((specifier) => packageOf(specifier) ?? []),
      ),
    ),
  ].sort()

/**
 * The tier barrels and the route screens' own. The interface behind `lazy` imports all three;
 * nothing that loads before it may. Atoms have no barrel — every caller takes one by folder path.
 */
const BARRELS = ['components/molecules/index.ts', 'components/organisms/index.ts', 'views/index.ts']

/** What both entries load before they render. */
const SHELL_PACKAGES = [
  '@fontsource-variable/raleway',
  '@fontsource-variable/rethink-sans',
  '@payloadcms/sdk',
  '@radix-ui/react-dialog',
  '@tanstack/react-query',
  '@turf/bbox',
  '@turf/circle',
  '@turf/distance',
  'clsx',
  'colord',
  'framer-motion',
  'i18next',
  'i18next-browser-languagedetector',
  'lucide-react',
  'luxon',
  'react',
  'react-circle-flags',
  'react-error-boundary',
  'react-helmet-async',
  'react-i18next',
  'react-responsive',
  'react-router',
  'tailwind-merge',
  'tailwind-variants',
  'xstate',
  'zod',
  'zustand',
  // The report form's alone: it is mounted with the app, so its controls ride in the shell.
  '@hookform/resolvers',
  '@radix-ui/react-checkbox',
  '@radix-ui/react-select',
  '@radix-ui/react-switch',
  'react-hook-form',
]

/**
 * The two re-exports nothing imports, tagged `@chunkAnchor` in that barrel. Each edge is what
 * keeps rolldown merging its family into a chunk beside its callers': dropping the modal's put
 * the standalone graph 1.2 KiB over budget, and dropping the filters' added 0.7 KiB gzipped to
 * every lazy view (2026-12-14).
 *
 * ⚠ **Nothing else holds the second figure.** The tag is what stops `pnpm knip` reporting both
 * lines, and `pnpm size` budgets no lazy-view graph, so deleting the filters' anchor passes
 * every other gate — which is how this branch lost it once.
 */
describe('the organisms barrel', () => {
  const barrel = read('components/organisms/index.ts')

  it.each([
    ['FilterMenus', './FilterMenus'],
    ['ReportIssueModal', './ReportIssueForm'],
  ])('still re-exports %s, which the chunk graph turns on', (name, from) => {
    expect(barrel).toMatch(new RegExp(String.raw`export \{[^}]*\b${name}\b[^}]*\} from '${from}'`))
  })
})

/**
 * What an entry downloads BEFORE it renders: its static value imports, all the way down.
 *
 * Rolldown places a module by which entries can reach it, not by which exports they use, so
 * one import through a tier barrel carries everything the barrel re-exports into the first
 * download. Three fallbacks taken from the molecules barrel once brought the filter form, the
 * settings menu and the event cards with them: 30.9 KiB gzipped only the lazy interface renders.
 *
 * ⚠ **`pnpm size` does not hold this**: its budget carries headroom on purpose, and all of
 * that fits inside it. A package joining the list is not automatically wrong, but it is
 * always a decision, and this is where it is made.
 */
describe.each([
  ['Widget.tsx', ['@r2wc/react-to-web-component']],
  // `main.tsx` mounts with `react-dom` by name, where the embed reaches it through r2wc. The
  // clients-preview handshake is standalone-only.
  ['main.tsx', ['@payloadcms/live-preview', 'react-dom']],
])('what %s loads before it renders', (entry, own) => {
  const eager = importGraph(join(SRC, entry), staticSpecifiers)

  it.each(BARRELS)('does not include %s', (barrel) => {
    expect(eager).not.toContain(barrel)
  })

  it('stops at the interface, which is behind `lazy`', () => {
    expect(eager).not.toContain('views/FullInterface.tsx')
  })

  it('does include the app and its fallbacks, or the walk above saw nothing', () => {
    expect(eager).toContain('App.tsx')
    expect(eager).toContain('components/molecules/Fallbacks/Fallbacks.tsx')
  })

  it('imports the packages named here, and no others', () => {
    expect(packagesOf(eager)).toEqual([...SHELL_PACKAGES, ...own].sort())
  })
})
