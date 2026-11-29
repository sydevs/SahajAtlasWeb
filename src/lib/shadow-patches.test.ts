// @vitest-environment jsdom
import { existsSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'

import { FocusScope } from '@radix-ui/react-focus-scope'
import { hideOthers } from 'aria-hidden'
import { createElement } from 'react'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { deepActiveElement } from './active-element'

import { Drawer, DrawerContent } from '@/components/atoms/Drawer/Drawer'

type Resolver = ReturnType<typeof createRequire>

type Patch = {
  /**
   * The patch file, as `pnpm.patchedDependencies` names it. Also how the per-edit hook reaches
   * this spec from an edit to that file (`scripts/select-unit-specs.mjs`).
   */
  patch: string
  /** Every built file the patch rewrites, relative to the package root. */
  files: string[]
  /** `[what the hunk does, a string only a PATCHED build contains]`. */
  hunks: [string, string][]
  /** `[what the hunk replaced, a string only an UNPATCHED build contains]`. */
  gone: [string, string][]
  /** `hunks` the patch makes to one of `files` alone, keyed by that file. */
  onlyIn?: Record<string, [string, string][]>
}

const require_ = createRequire(import.meta.url)

const FOCUS_SCOPE = '@radix-ui/react-focus-scope'

const ARIA_HIDDEN = 'aria-hidden'

const VAUL = 'vaul'

const SEARCH_JS_WEB = '@mapbox/search-js-web'

const PATCHES: Record<string, Patch> = {
  [FOCUS_SCOPE]: {
    patch: 'patches/@radix-ui__react-focus-scope@1.3.1.patch',
    files: ['dist/index.js', 'dist/index.mjs'],
    hunks: [
      ['focusin reads the composed path', 'const target = getEventTarget(event);'],
      [
        'focusout exempts the shadow host',
        'if (relatedTarget === getShadowHost(container)) return;',
      ],
      ['activeElement resolves through the boundary', 'function getActiveElement()'],
    ],
    gone: [],
  },
  [ARIA_HIDDEN]: {
    patch: 'patches/aria-hidden@1.2.6.patch',
    files: ['dist/es2015/index.js', 'dist/es2019/index.js', 'dist/es5/index.js'],
    hunks: [
      ['the sweep climbs out of a shadow root', 'keep(el.parentNode || el.host);'],
      [
        'the sweep descends into a kept root',
        'if (node.shadowRoot && elementsToKeep.has(node.shadowRoot)) deep(node.shadowRoot);',
      ],
      ["issue-10's exemption is collected from the target's own root", 'sydevsTargetRoot'],
    ],
    gone: [['correctTargets keeps the target, not its host', 'return correctedTarget;']],
  },
  // ⚠ `modal` is forwarded in the ESM build alone: the one every consumer loads, measured — the
  // bundle, the dev server's pre-bundle, Ladle, and this lane in node and jsdom alike.
  // shortcut: the `require` build never forwards it; patch it too once anything `require`s vaul.
  [VAUL]: {
    patch: 'patches/vaul@1.1.2.patch',
    files: ['dist/index.js', 'dist/index.mjs'],
    hunks: [],
    gone: [['the stylesheet is appended to the page’s <head>', 'head.appendChild(style)']],
    onlyIn: { 'dist/index.mjs': [['Dialog.Root is handed `modal`', 'modal: modal,']] },
  },
  // ⚠ `dist/index-esm.js` alone, the build every consumer loads: the bundle, the dev
  // pre-bundle, Ladle and the browser lane all resolve `module`.
  // shortcut: this lane's own resolution takes the minified `dist/index.js`, which nothing
  // ships, so the spec below drives the ESM build by path; patch the CJS build too once
  // anything ships it — its 41kB minified line costs ~83kB of patch file.
  [SEARCH_JS_WEB]: {
    patch: 'patches/@mapbox__search-js-web@1.6.0.patch',
    files: ['dist/index-esm.js'],
    hunks: [
      [
        'remove() stops the re-arm and still flushes',
        '__privateSet(this, _flushInterval, 0);\n      __privateGet(this, _flush).call(this);',
      ],
    ],
    gone: [],
  },
}

function readManifest(root: string) {
  return JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as {
    name?: string
    dependencies?: Record<string, string>
  }
}

/**
 * Where `name` is installed, as seen from `from`.
 *
 * An `exports` map without a `./package.json` entry is the common case here, so the fallback
 * resolves the package's own entry point and climbs to the manifest that claims the name.
 */
function packageRoot(from: Resolver, name: string) {
  let dir

  try {
    dir = dirname(from.resolve(`${name}/package.json`))
  } catch {
    dir = dirname(from.resolve(name))
  }

  for (;;) {
    if (existsSync(join(dir, 'package.json')) && readManifest(dir).name === name) return dir

    const up = dirname(dir)

    if (up === dir) throw new Error(`no installed package.json claims ${name}`)

    dir = up
  }
}

function expectPatched(module: string, root: string, label: string) {
  const { files, hunks, gone, onlyIn } = PATCHES[module]

  // The loop below reads `files` alone, so a key outside it would leave its hunks unchecked.
  for (const file of Object.keys(onlyIn ?? {}))
    expect(files, `${label}: onlyIn names an unlisted file`).toContain(file)

  for (const file of files) {
    const src = readFileSync(join(root, file), 'utf8')

    for (const [what, hunk] of [...hunks, ...(onlyIn?.[file] ?? [])])
      expect(src, `${label} ${file}: ${what}`).toContain(hunk)

    for (const [what, hunk] of gone) expect(src, `${label} ${file}: ${what}`).not.toContain(hunk)
  }
}

/**
 * Every package in our runtime graph that declares `module` itself, mapped to the resolver that
 * sees what IT resolves.
 *
 * ⚠ A specifier whose own entry cannot be resolved is skipped, so it contributes no consumers of
 * its own. One does today — `vite-plugin-css-injected-by-js`, which declares neither patch.
 */
function consumersOf(module: string) {
  const { dependencies } = require_('../../package.json') as {
    dependencies: Record<string, string>
  }
  const consumers = new Map<string, Resolver>()
  const visited = new Set<string>()
  const queue: [string, Resolver][] = Object.keys(dependencies).map((name) => [name, require_])

  while (queue.length) {
    const [name, from] = queue.shift() as [string, Resolver]
    let root

    try {
      root = packageRoot(from, name)
    } catch {
      continue
    }

    if (visited.has(root)) continue

    visited.add(root)

    const deps = readManifest(root).dependencies ?? {}
    const own = createRequire(join(root, 'package.json'))

    if (module in deps) consumers.set(name, own)

    for (const dep of Object.keys(deps)) if (dep !== module) queue.push([dep, own])
  }

  return consumers
}

/**
 * The dependency patches the shadow boundary forces (#236).
 *
 * Each library reads the DOM in ways a shadow root defeats, and each fails SILENTLY: no
 * throw, no log, just a focus trap that does not trap and a screen reader that still reaches
 * everything behind a modal. `patches/` carries the fixes, so what is asserted
 * here is the installed library's behaviour through a real boundary — the only place the
 * defect is observable.
 *
 * jsdom, because a shadow root and its retargeting ARE the subject.
 *
 * Two patches have nothing to do with the boundary and fail just as silently, so they are
 * pinned here too: vaul's (#30, #91) — a host page's own `fadeIn` replaced by ours, a map that
 * keyboard and screen reader cannot reach behind an open drawer — and the place-search field's
 * leaked telemetry timer (#487), which nothing on screen shows at all.
 */

function mountShadowHost() {
  const host = document.createElement('sahaj-atlas')

  document.body.append(host)

  return host.attachShadow({ mode: 'open' })
}

afterEach(() => {
  document.body.innerHTML = ''
})

describe('aria-hidden through a shadow boundary', () => {
  it('hides a sibling INSIDE the root, which is what the unpatched library cannot reach', () => {
    const root = mountShadowHost()

    root.innerHTML = `
      <div id="wrapper">
        <div id="modal">dialog</div>
        <div id="sibling">behind the dialog</div>
        <span id="live" aria-live="polite">status</span>
      </div>
    `
    const outside = document.createElement('div')

    outside.id = 'host-sibling'
    document.body.append(outside)

    const modal = root.getElementById('modal') as HTMLElement
    const undo = hideOthers(modal)

    // The host page is hidden either way — correctTargets reaches the host unpatched too.
    expect(outside.getAttribute('aria-hidden')).toBe('true')

    // The patch: the sweep descends into the kept root instead of stopping at the host.
    expect(root.getElementById('sibling')?.getAttribute('aria-hidden')).toBe('true')
    expect(modal.getAttribute('aria-hidden')).toBeNull()

    // Descending puts our own live regions in reach, so the library's issue-10 exemption
    // has to be collected from the target's root as well as from the document.
    expect(root.getElementById('live')?.getAttribute('aria-hidden')).toBeNull()

    undo()
    expect(outside.getAttribute('aria-hidden')).toBeNull()
    expect(root.getElementById('sibling')?.getAttribute('aria-hidden')).toBeNull()
  })

  it('leaves the widget itself reachable — the host element is never hidden', () => {
    const root = mountShadowHost()

    root.innerHTML = '<div id="modal">dialog</div>'
    const host = (root as ShadowRoot).host

    const undo = hideOthers(root.getElementById('modal') as HTMLElement)

    expect(host.getAttribute('aria-hidden')).toBeNull()
    undo()
  })

  /**
   * Both specs above import `hideOthers` at top level, so they exercise OUR pinned copy. This
   * asserts the patch is in it; the consumer pin below is what asks about the copy a Radix
   * primitive renders.
   */
  it('keeps every hunk in our own pinned copy', () => {
    expectPatched(ARIA_HIDDEN, packageRoot(require_, ARIA_HIDDEN), 'our pin')
  })
})

describe('FocusScope through a shadow boundary', () => {
  it('pulls focus back into a trapped scope when it lands on the host page', async () => {
    const root = mountShadowHost()
    const container = document.createElement('div')

    root.append(container)

    const outside = document.createElement('button')

    outside.textContent = 'host page'
    document.body.append(outside)

    const reactRoot = createRoot(container)

    await act(async () => {
      reactRoot.render(
        createElement(
          FocusScope,
          { trapped: true, loop: true },
          createElement('button', { id: 'inside-a' }, 'a'),
          createElement('button', { id: 'inside-b' }, 'b'),
        ),
      )
    })

    const insideA = root.getElementById('inside-a') as HTMLButtonElement

    await act(async () => {
      insideA.focus()
    })
    expect(deepActiveElement()).toBe(insideA)

    // Unpatched, `event.target` on the document listener is <sahaj-atlas>, so the scope
    // never records a focused element and never pulls focus back: the trap is inert.
    await act(async () => {
      outside.focus()
    })
    expect(deepActiveElement()).toBe(insideA)

    await act(async () => {
      reactRoot.unmount()
    })
  })

  /**
   * ⚠ The `focusout` half of the patch has no behavioural spec, and cannot have one here.
   * Its symptom needs the browser's real ordering — `focusout` on the leaving control,
   * carrying a RETARGETED `relatedTarget`, dispatched before the `focusin` on the
   * arriving one. jsdom fires no `focusout` with a retargeted `relatedTarget`, so every
   * sequence that can be driven here leaves the scope's last-focused element equal to the
   * focused one, which the unpatched code also satisfies. A vacuous pass is worse than
   * none, so what stands in for it is drift detection plus the attended browser pass that
   * `docs/embedding.md` already owes.
   */
  it('keeps every hunk in our own pinned copy', () => {
    expectPatched(FOCUS_SCOPE, packageRoot(require_, FOCUS_SCOPE), 'our pin')
  })
})

/** vaul's only caller, our `Drawer` atom, with a control inside it and one on the page behind. */
async function mountDrawer(modal: boolean) {
  const outside = document.createElement('button')
  const container = document.createElement('div')

  document.body.append(outside, container)

  const reactRoot = createRoot(container)

  await act(async () => {
    // Children as props: the atom's types require them there, createElement never checks its
    // rest arguments against that, and a `.ts` spec has no JSX to pass them with.
    /* eslint-disable react/no-children-prop */
    reactRoot.render(
      createElement(Drawer, {
        open: true,
        modal,
        children: createElement(DrawerContent, {
          'aria-label': 'drawer',
          children: createElement('button', { id: 'inside' }, 'inside'),
        }),
      }),
    )
    /* eslint-enable react/no-children-prop */
  })

  const inside = document.getElementById('inside') as HTMLButtonElement

  await act(async () => {
    inside.focus()
  })
  await act(async () => {
    outside.focus()
  })

  return {
    outside,
    inside,
    unmount: () =>
      act(async () => {
        reactRoot.unmount()
      }),
  }
}

describe('vaul', () => {
  // Unpatched, vaul appends its stylesheet to `document.head` at module scope, and its bare
  // `@keyframes fadeIn` is document-global, so it replaced a host page's own (#91).
  it('adds no stylesheet to the page it loads into', async () => {
    // A fresh evaluation, so that call meets THIS document whatever the worker loaded before.
    await import(/* @vite-ignore */ `${import.meta.resolve(VAUL)}?${Date.now()}`)

    const sheets = [...document.querySelectorAll('style')].map((style) => style.textContent ?? '')

    expect(sheets.filter((css) => css.includes('[data-vaul-drawer]'))).toEqual([])
  })

  // Unpatched, `modal` never reaches Radix, which defaults to modal: the page behind every
  // non-modal drawer was aria-hidden, and focus could not leave the drawer (#30).
  it('leaves the page behind a non-modal drawer reachable', async () => {
    const { outside, unmount } = await mountDrawer(false)

    expect(outside.getAttribute('aria-hidden')).toBeNull()
    expect(deepActiveElement()).toBe(outside)

    await unmount()
  })

  // What keeps the spec above from passing vacuously: jsdom shows both effects when they occur.
  it('still hides the page and traps focus behind a modal one', async () => {
    const { outside, inside, unmount } = await mountDrawer(true)

    expect(outside.getAttribute('aria-hidden')).toBe('true')
    expect(deepActiveElement()).toBe(inside)

    await unmount()
  })

  // No consumer pin below: nothing else in the graph declares vaul.
  it('keeps every hunk in our own pinned copy', () => {
    expectPatched(VAUL, packageRoot(require_, VAUL), 'our pin')
  })
})

/** The flush interval `MapboxEventManager`'s constructor arms, in ms. */
const FLUSH_MS = 1000

/**
 * The 1000 ms timers armed and cancelled while `run` executes, as `MapboxEventManager` sees
 * them. Wrapping the global is what the field's own telemetry is observable through: its
 * manager is a module-private class with private `#timer` and `#flushInterval` fields.
 */
function flushTimers() {
  type Timeout = ReturnType<typeof setTimeout>

  const set = globalThis.setTimeout
  const clear = globalThis.clearTimeout
  const armed: Timeout[] = []
  const cleared: Timeout[] = []

  globalThis.setTimeout = ((fn: () => void, ms?: number) => {
    const id = set(fn, ms)

    if (ms === FLUSH_MS) armed.push(id)

    return id
  }) as typeof setTimeout
  globalThis.clearTimeout = ((id: Timeout) => {
    cleared.push(id)
    clear(id)
  }) as typeof clearTimeout

  return {
    armed,
    cleared,
    restore: () => {
      globalThis.setTimeout = set
      globalThis.clearTimeout = clear
    },
  }
}

/**
 * The geocoder's telemetry timer (#487).
 *
 * `MapboxEventManager` arms `setTimeout(flush, 1000)` in its constructor, and `#flush`
 * re-arms itself unconditionally. `remove()` was `#flush()`, so tearing a field down re-armed
 * the timer instead of clearing it: every field the widget mounted and unmounted left one
 * running, and the count grew for as long as a host page kept the widget open. The patch sets
 * `#flushInterval` to 0 first, so that last flush sends what is queued and arms nothing.
 *
 * jsdom, because the subject is a custom element's connect and disconnect, which is what
 * calls `remove()`. Two props of the library make it mountable here, and both are read off
 * the installed bundle: it builds its scoped CSS through a `document.implementation`
 * sub-document, whose `<style>` jsdom gives no `sheet`, and its listbox opens a Floating UI
 * popover, which needs `ResizeObserver`.
 *
 * ⚠ **It drives `dist/index-esm.js` by path, and that is the point rather than a detour.**
 * This lane's own resolution of the package takes `main`, the minified `dist/index.js` that
 * no build of ours ships — measured. The ESM build is the one the bundle, the dev
 * pre-bundle, Ladle and the browser lane all load, so it is the one worth pinning.
 */
describe('the place-search field’s telemetry timer', () => {
  /** The ESM build, resolved the way `@mapbox/search-js-react` resolves the package. */
  function esmBuild() {
    const react = packageRoot(require_, '@mapbox/search-js-react')
    const from = createRequire(join(react, 'package.json'))

    return join(packageRoot(from, SEARCH_JS_WEB), 'dist/index-esm.js')
  }

  async function defineGeocoder() {
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    )

    // Read once, at module scope, so the spy is only needed for the first import.
    vi.spyOn(document.implementation, 'createHTMLDocument').mockReturnValue(document)

    await import(/* @vite-ignore */ esmBuild())
  }

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('arms nothing more once the field is removed', async () => {
    await defineGeocoder()
    vi.useFakeTimers()

    const timers = flushTimers()
    const field = document.createElement('mapbox-geocoder')

    document.body.append(field)
    vi.advanceTimersByTime(3 * FLUSH_MS)

    const mounted = timers.armed.length
    const pending = timers.armed.at(-1)

    field.remove()

    // Unpatched, removal re-arms, and so does every tick after it: 5 more over the 5s below.
    expect(timers.armed.length, 'removal armed a timer').toBe(mounted)

    // The pending timer is cancelled rather than left to fire once more, which is `#flush`
    // running one last time. What it sends is pinned by the hunk above, not here.
    expect(timers.cleared.at(-1), 'the pending timer outlived the field').toBe(pending)

    vi.advanceTimersByTime(5 * FLUSH_MS)
    expect(timers.armed.length, 'a removed field is still waking up').toBe(mounted)

    timers.restore()
  })

  // What keeps the case above from passing vacuously: the flush loop a mounted field needs
  // is untouched, so its search telemetry still leaves on the same cadence.
  it('keeps re-arming while the field stays mounted', async () => {
    await defineGeocoder()
    vi.useFakeTimers()

    const timers = flushTimers()
    const field = document.createElement('mapbox-geocoder')

    document.body.append(field)
    expect(timers.armed).toHaveLength(1)

    vi.advanceTimersByTime(3 * FLUSH_MS)
    expect(timers.armed).toHaveLength(4)

    timers.restore()
  })
})

/**
 * ⚠ The focus-scope and aria-hidden pins above answer for the copy OUR patch is keyed to, so
 * neither can report drift.
 * The copy that matters is the one each consumer resolves, and the two are different questions.
 *
 * Radix pins its own primitives EXACTLY — dialog, menu, popover and select each declare
 * `"@radix-ui/react-focus-scope": "1.3.1"`. So a newer dialog pins a newer exact focus-scope,
 * a SECOND copy arrives unpatched, and ours stays in the tree as a direct devDependency. The
 * patch then applies to a module nothing renders. Nothing fails, and every defect this file
 * documents comes back. The same four declare `aria-hidden: ^1.2.4`, a caret, so there one
 * published release opens the hole with no Radix bump — latent only while 1.2.6 is newest.
 *
 * Measured, not feared: `pnpm update` on dialog, popover, select and dropdown-menu put all
 * four consumers — `react-menu` included — on an unpatched focus-scope 1.3.1, while our own
 * pin stayed 1.3.1 and patched and the pins above stayed green.
 *
 * ⚠ The consumer set is the runtime dependency closure, not `dependencies` filtered by name.
 * Only 3 of our 9 direct `@radix-ui/react-*` packages declare focus-scope; the other 6 resolve
 * it by falling back to the hoisted copy, which is the vacuous question above wearing a new
 * label. And the fourth real consumer, `@radix-ui/react-menu`, is transitive under
 * `react-dropdown-menu`, so a name filter never asks it. Deriving the set also means a newly
 * added primitive is covered the day it lands.
 *
 * ⚠ For `@mapbox/search-js-web` this is the ONLY drift pin, not a second one. We declare it
 * nowhere — `@mapbox/search-js-react` does, under a caret — so there is no copy of our own to
 * ask about, and one published release puts an unpatched copy under it with no bump of ours.
 */
describe('the patched copy each consumer resolves', () => {
  it.each([FOCUS_SCOPE, ARIA_HIDDEN, SEARCH_JS_WEB])(
    'resolves ONE patched %s from every package that declares it',
    (module) => {
      const consumers = consumersOf(module)

      expect(
        consumers.size,
        `nothing declares ${module}, so this pin asks nothing`,
      ).toBeGreaterThan(0)

      const copies = new Set<string>()

      for (const [name, from] of consumers) {
        const root = packageRoot(from, module)

        copies.add(root)
        expectPatched(module, root, name)
      }

      expect([...copies], `more than one ${module} copy resolved`).toHaveLength(1)
    },
  )
})

/**
 * A patch with no entry in `PATCHES` has no pin at all, and nothing else says so: `pnpm install`
 * fails a patch that stops applying, never one whose defect quietly comes back.
 */
describe('the patch register', () => {
  it('pins every patch pnpm applies', () => {
    const { pnpm } = require_('../../package.json') as {
      pnpm: { patchedDependencies: Record<string, string> }
    }

    expect(
      Object.values(PATCHES)
        .map(({ patch }) => patch)
        .sort(),
    ).toEqual(Object.values(pnpm.patchedDependencies).sort())
  })
})
