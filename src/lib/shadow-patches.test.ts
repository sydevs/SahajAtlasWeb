// @vitest-environment jsdom
import { existsSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'

import * as Dialog from '@radix-ui/react-dialog'
import { FocusScope } from '@radix-ui/react-focus-scope'
import { hideOthers } from '@radix-ui/utils/aria-hidden'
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

const RADIX_UTILS = '@radix-ui/utils'

const VAUL = 'vaul'

const SEARCH_JS_WEB = '@mapbox/search-js-web'

const SEARCH_JS_REACT = '@mapbox/search-js-react'

const REMOVE_SCROLL = 'react-remove-scroll'

/** The real target, which a `document` listener otherwise reads as the shadow host. */
const COMPOSED_TARGET = '(event.composedPath && event.composedPath()[0]) || event.target'

const PATCHES: Record<string, Patch> = {
  // Every build: Radix's dialog, select and menu each load `module`, the es2015 one, but the
  // other two are a line each and leave no build behind to reason about.
  [REMOVE_SCROLL]: {
    patch: 'patches/react-remove-scroll@2.7.2.patch',
    files: ['es5', 'es2015', 'es2019'].flatMap((build) => [
      `dist/${build}/SideEffect.js`,
      `dist/${build}/handleScroll.js`,
    ]),
    hunks: [['the scroll target is read off the composed path', COMPOSED_TARGET]],
    gone: [['a shard is asked about the retargeted host', 'node.contains(event.target)']],
  },
  [FOCUS_SCOPE]: {
    patch: 'patches/@radix-ui__react-focus-scope@1.3.4.patch',
    files: ['dist/index.js', 'dist/index.mjs'],
    hunks: [
      ['focusin reads the composed path', 'const target = getEventTarget(event);'],
      ['focusout exempts the shadow host', 'if (relatedTarget === getShadowHost(container)) {'],
      ['activeElement resolves through the boundary', 'function getActiveElement()'],
    ],
    gone: [],
  },
  // ⚠ A patch follows the CODE, not the package name: keyed to `aria-hidden` until Radix vendored a
  // fork here, carrying every defect below. ⚠ The fork's `notifyExcludedElementMounted` pair
  // retargets to the host inside a shadow root; nothing calls them yet, so extend the patch first.
  // shortcut: the aria-live exemption reads the FIRST target's root only; widen for two-root calls.
  [RADIX_UTILS]: {
    patch: 'patches/@radix-ui__utils@0.0.5.patch',
    files: ['dist/aria-hidden.js', 'dist/aria-hidden.mjs'],
    hunks: [
      ['the sweep climbs out of a shadow root', 'keep(el.parentNode || el.host);'],
      [
        'the sweep descends into a kept root',
        'if (node.shadowRoot && elementsToKeep.has(node.shadowRoot)) deep(node.shadowRoot);',
      ],
      ["issue-10's exemption is collected from the target's own root", 'sydevsTargetRoot'],
    ],
    gone: [
      ['correctTargets keeps the target, not its host', 'correctedTargets.add(correctedTarget);'],
    ],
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
  // ⚠ `dist/index-esm.js` alone, the build every consumer loads: the bundle, the dev pre-bundle,
  // Ladle and the browser lane all resolve `module`.
  // shortcut: this lane resolves the minified `dist/index.js`, which nothing ships, so the spec
  // below drives the ESM build by path; patch the CJS build too once anything ships it (~83kB).
  [SEARCH_JS_WEB]: {
    patch: 'patches/@mapbox__search-js-web@1.6.0.patch',
    files: ['dist/index-esm.js'],
    hunks: [
      [
        'remove() flushes, then clears the timer that flush re-armed',
        '__privateGet(this, _flush).call(this);\n      clearTimeout(__privateGet(this, _timer));',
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
 * The dependency patches the shadow boundary forces (#236). Each library reads the DOM in ways a
 * shadow root defeats and fails SILENTLY — a focus trap that does not trap, a screen reader that
 * still reaches past a modal — so this asserts the installed library through a real boundary, in
 * jsdom. Two silent non-boundary patches are pinned too: vaul's (#30, #91) and #487's timer.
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
    const undo = hideOthers(new Set([modal]), document.body)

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

    const undo = hideOthers(new Set([root.getElementById('modal') as HTMLElement]), document.body)

    expect(host.getAttribute('aria-hidden')).toBeNull()
    undo()
  })

  /**
   * Both specs above import `hideOthers` at top level, so they exercise OUR pinned copy. This
   * asserts the patch is in it; the consumer pin below is what asks about the copy a Radix
   * primitive renders.
   */
  it('keeps every hunk in our own pinned copy', () => {
    expectPatched(RADIX_UTILS, packageRoot(require_, RADIX_UTILS), 'our pin')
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

  // The `Tab` cycle and the `focusout` exemption are driven in `tests/browser/modal-focus.spec.ts`.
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

/**
 * A modal Radix dialog locks scrolling from its overlay, with its content as a SHARD the lock lets
 * scroll, decided by a `document` listener. Inside a shadow root that listener read the host as the
 * target, which no shard contains, so every wheel and touchmove over the expanded map's sheet and
 * over a `Modal` was cancelled. jsdom has no layout, so the scroller states its own heights.
 */
describe('scrolling inside a modal dialog', () => {
  async function mountDialog() {
    const root = mountShadowHost()
    const container = document.createElement('div')

    root.append(container)

    const reactRoot = createRoot(container)

    await act(async () => {
      reactRoot.render(
        createElement(
          Dialog.Root,
          { open: true },
          createElement(Dialog.Portal, { container }, [
            createElement(Dialog.Overlay, { key: 'overlay' }),
            createElement(
              Dialog.Content,
              { key: 'content', 'aria-describedby': undefined },
              createElement(Dialog.Title, null, 'dialog'),
              createElement(
                'div',
                { id: 'scroller', style: { overflowY: 'auto' } },
                createElement('p', { id: 'row' }, 'a row'),
              ),
            ),
          ]),
        ),
      )
    })

    const scroller = root.getElementById('scroller') as HTMLElement

    Object.defineProperty(scroller, 'scrollHeight', { value: 900 })
    Object.defineProperty(scroller, 'clientHeight', { value: 300 })

    return {
      row: root.getElementById('row') as HTMLElement,
      unmount: () =>
        act(async () => {
          reactRoot.unmount()
        }),
    }
  }

  const wheel = (target: Element) => {
    const event = new WheelEvent('wheel', {
      bubbles: true,
      cancelable: true,
      composed: true,
      deltaY: 100,
    })

    target.dispatchEvent(event)

    return event.defaultPrevented
  }

  it('lets a list inside the dialog scroll', async () => {
    const { row, unmount } = await mountDialog()

    expect(wheel(row)).toBe(false)

    await unmount()
  })

  // What keeps the case above from passing vacuously: the lock is on, and holds the page.
  it('still holds the page behind it', async () => {
    const { unmount } = await mountDialog()
    const outside = document.createElement('p')

    document.body.append(outside)

    expect(wheel(outside)).toBe(true)

    await unmount()
  })

  it('keeps every hunk in our own pinned copy', () => {
    const from = createRequire(
      join(packageRoot(require_, '@radix-ui/react-dialog'), 'package.json'),
    )

    expectPatched(REMOVE_SCROLL, packageRoot(from, REMOVE_SCROLL), 'the dialog’s copy')
  })
})

/** What the constructor arms, and what `#flush` re-arms. */
const FLUSH_MS = 1000

/**
 * The geocoder's telemetry timer (#487). `MapboxEventManager` arms `setTimeout(flush, 1000)` in its
 * constructor and `#flush` re-arms whenever `#flushInterval` is set, so `remove()` being `#flush()`
 * re-armed it instead of clearing it; jsdom, because the subject is connect and disconnect.
 * ⚠ **It drives `dist/index-esm.js` by path**, the build every consumer loads — see its `shortcut:`.
 */
describe('the place-search field’s telemetry timer', () => {
  /** Defines `<mapbox-geocoder>` from the ESM build, resolved as `search-js-react` resolves it. */
  async function defineGeocoder() {
    // Two jsdom gaps the library falls into, both read off the installed bundle: it scopes its
    // CSS through a `document.implementation` sub-document, whose `<style>` jsdom gives no
    // `sheet`, and its listbox opens a Floating UI popover, which needs `ResizeObserver`.
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        disconnect() {}
      },
    )
    vi.spyOn(document.implementation, 'createHTMLDocument').mockReturnValue(document)

    const from = createRequire(join(packageRoot(require_, SEARCH_JS_REACT), 'package.json'))

    await import(
      /* @vite-ignore */ join(packageRoot(from, SEARCH_JS_WEB), PATCHES[SEARCH_JS_WEB].files[0])
    )
  }

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('arms nothing more once the field is removed', async () => {
    await defineGeocoder()
    vi.useFakeTimers()

    // `useRealTimers` in the teardown puts the global back, so the spy needs no restore of its own.
    const armed = vi.spyOn(globalThis, 'setTimeout')
    const flushes = () => armed.mock.calls.filter(([, ms]) => ms === FLUSH_MS).length

    const field = document.createElement('mapbox-geocoder')

    document.body.append(field)
    expect(flushes(), 'the constructor armed no flush').toBe(1)

    // The loop a mounted field needs is untouched, so its telemetry still leaves on the same
    // cadence. This is also what stops the assertion below passing vacuously.
    vi.advanceTimersByTime(3 * FLUSH_MS)
    expect(flushes(), 'a mounted field stopped re-arming').toBe(4)

    const beforeRemoval = flushes()

    field.remove()
    vi.advanceTimersByTime(5 * FLUSH_MS)

    // Removal's last flush re-arms as every flush does, and the patch cancels that one timer, so
    // nothing wakes up again. Unpatched the delta is 6: the re-arm, then one per second.
    expect(flushes() - beforeRemoval, 'a removed field is still waking up').toBe(1)
    expect(vi.getTimerCount(), 'the removed field left a timer pending').toBe(0)
  })
})

/**
 * ⚠ The pins above answer for the copy OUR patch is keyed to; the copy that matters is the one each
 * consumer resolves. Radix pins its primitives EXACTLY, so a newer dialog brings a second, unpatched
 * copy while ours stays a direct devDependency and nothing fails. ⚠ The consumer set is the runtime
 * closure, not `dependencies` by name — only 3 of our 9 declare focus-scope, `react-menu` is deeper.
 */
describe('the patched copy each consumer resolves', () => {
  it.each([FOCUS_SCOPE, RADIX_UTILS, SEARCH_JS_WEB, REMOVE_SCROLL])(
    'resolves ONE patched %s from every package that declares it',
    (module) => {
      const consumers = consumersOf(module)

      // ⚠ A patch follows the CODE, not the package name: dialog 1.3.4 and select 2.4.4 dropped
      // `aria-hidden` for a fork vendored in `@radix-ui/utils`, `consumersOf('aria-hidden')`
      // emptied, and this guard was the only assertion that said so. ⚠ For `@mapbox/search-js-web`
      // it is the ONLY pin: we declare it nowhere, and its caret parent can slip an unpatched copy in.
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
