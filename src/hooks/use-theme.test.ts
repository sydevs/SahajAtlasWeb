import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  applyTheme,
  bindThemeRoot,
  getThemeRoot,
  initTheme,
  resolveTheme,
  setThemeRoot,
  stopSystemWatch,
  themeSetting,
} from './use-theme'

// The unit lane is node-only, with no jsdom. See `docs/testing.md`.
// So this stubs the minimal classList surface and `matchMedia` that the theme helpers touch.
// It then asserts their DOM-light contracts directly.
function fakeElement() {
  const classes = new Set<string>()

  return {
    classes,
    el: {
      classList: {
        add: (c: string) => classes.add(c),
        remove: (...cs: string[]) => cs.forEach((c) => classes.delete(c)),
        contains: (c: string) => classes.has(c),
      },
    } as unknown as HTMLElement,
  }
}

function stubDocument() {
  const { classes, el } = fakeElement()

  vi.stubGlobal('document', { documentElement: el })

  return classes
}

afterEach(() => {
  setThemeRoot(null) // reset the root override so tests don't leak into each other
  vi.unstubAllGlobals()
})

describe('applyTheme', () => {
  it('adds the requested theme class and clears the other', () => {
    const classes = stubDocument()

    applyTheme('dark')
    expect(classes.has('dark')).toBe(true)
    expect(classes.has('light')).toBe(false)

    applyTheme('light')
    expect(classes.has('light')).toBe(true)
    expect(classes.has('dark')).toBe(false)
  })
})

describe('setThemeRoot', () => {
  it('directs applyTheme at the configured root instead of <html>', () => {
    const html = stubDocument()
    const { classes: widget, el } = fakeElement()

    setThemeRoot(el)
    applyTheme('dark')

    expect(widget.has('dark')).toBe(true)
    expect(html.has('dark')).toBe(false) // host page <html> untouched
  })

  it('reverts to <html> when cleared with null', () => {
    const html = stubDocument()
    const { el } = fakeElement()

    setThemeRoot(el)
    setThemeRoot(null)
    applyTheme('dark')

    expect(html.has('dark')).toBe(true)
  })
})

// The operating system's answer, as `matchMedia` gives it.
function stubSystem(dark: boolean) {
  const listeners = new Set<() => void>()
  const media = {
    matches: dark,
    addEventListener: (_: string, cb: () => void) => listeners.add(cb),
    removeEventListener: (_: string, cb: () => void) => listeners.delete(cb),
  }

  vi.stubGlobal('window', { matchMedia: () => media })

  return {
    listeners,
    flip: (next: boolean) => {
      media.matches = next
      listeners.forEach((cb) => cb())
    },
  }
}

describe('initTheme', () => {
  afterEach(() => stopSystemWatch())

  it('is a no-op outside the browser (no document)', () => {
    expect(() => initTheme('auto')).not.toThrow()
  })

  it('tracks the system while auto', () => {
    const classes = stubDocument()
    const system = stubSystem(false)

    initTheme('auto')
    expect(classes.has('light')).toBe(true)

    system.flip(true)
    expect(classes.has('dark')).toBe(true)
  })

  it('holds a forced theme, and stops watching the system', () => {
    const classes = stubDocument()
    const system = stubSystem(true)

    initTheme('auto')
    initTheme('light')
    expect(classes.has('light')).toBe(true)
    expect(system.listeners.size).toBe(0)

    system.flip(false)
    system.flip(true)
    expect(classes.has('light')).toBe(true)
  })

  it('writes nothing to storage', () => {
    stubDocument()
    stubSystem(false)
    const setItem = vi.fn()

    vi.stubGlobal('localStorage', { getItem: () => 'dark', setItem })

    initTheme('auto')
    expect(setItem).not.toHaveBeenCalled()
  })
})

describe('bindThemeRoot', () => {
  afterEach(() => stopSystemWatch())

  it('paints the bound root and follows the system there', () => {
    const html = stubDocument()
    const { classes: widget, el } = fakeElement()
    const system = stubSystem(false)

    bindThemeRoot(el, 'auto')
    system.flip(true)

    expect(widget.has('dark')).toBe(true)
    expect(html.size).toBe(0) // host page <html> untouched
  })

  // A watcher that outlived its root would write onto the host's <html>, where the root falls
  // back to once released.
  it('stops following the system when the root is released', () => {
    const html = stubDocument()
    const { el } = fakeElement()
    const system = stubSystem(false)

    bindThemeRoot(el, 'auto')
    bindThemeRoot(null, 'auto')
    system.flip(true)

    expect(system.listeners.size).toBe(0)
    expect(getThemeRoot()).not.toBe(el)
    expect(html.size).toBe(0)
  })
})

describe('resolveTheme', () => {
  it('resolves auto from the system', () => {
    stubSystem(true)
    expect(resolveTheme('auto')).toBe('dark')
  })

  it('returns a forced theme whatever the system says', () => {
    stubSystem(true)
    expect(resolveTheme('light')).toBe('light')
  })

  it('falls back to light where there is no matchMedia', () => {
    vi.stubGlobal('window', {})
    expect(resolveTheme('auto')).toBe('light')
  })

  it('ignores a value a visitor stored under the old picker', () => {
    stubSystem(false)
    vi.stubGlobal('localStorage', { getItem: () => 'dark', setItem: () => {} })
    expect(resolveTheme('auto')).toBe('light')
  })
})

// The one reading of `theme=` on the loader script and on the frame URL alike.
describe('themeSetting', () => {
  it.each(['light', 'dark'] as const)('forces %s by name', (value) => {
    expect(themeSetting(value)).toBe(value)
  })

  // Anything else follows the system: a typo or a different case lands on the default rather
  // than forcing a theme nobody asked for.
  it.each([null, undefined, '', 'auto', 'Dark', 'LIGHT', 'night', 'system'])(
    'follows the system for %j',
    (value) => {
      expect(themeSetting(value)).toBe('auto')
    },
  )
})
