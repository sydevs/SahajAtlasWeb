// @vitest-environment jsdom
//
// The inline embed reads and writes the HOST's document — its element's inline styles, the
// page's headings, a custom property — so there is no pure half left to test without a DOM. What
// jsdom cannot give is layout: where a spec needs a header found across the top of the window, it
// stubs the bar's box and the hit test (`bar`); elsewhere the search finds nothing, and the answer
// is the safe one.
import type { Fit } from '@/types/readiness'

import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  headerOffset,
  hostHeading,
  stickyTrapped,
  useGrowHost,
  useHeaderOffset,
  useHostGutter,
  useTooSmall,
} from './host-page'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

afterEach(() => {
  document.body.replaceChildren()
  document.body.removeAttribute('style')
  document.documentElement.style.removeProperty('--sahaj-atlas-header')
  // jsdom defines no `elementFromPoint` of its own to restore.
  delete (document as { elementFromPoint?: unknown }).elementFromPoint
  Object.defineProperty(window, 'scrollY', { configurable: true, value: 0 })
})

/** An 82px bar across the top of the window, which the hit test there finds. */
const bar = (position: string, zIndex = 'auto') => {
  const element = document.createElement('div')

  element.style.position = position
  element.style.top = '0px'
  element.style.zIndex = zIndex
  element.getBoundingClientRect = () =>
    ({ top: 0, bottom: 82, width: window.innerWidth, height: 82 }) as DOMRect
  document.body.append(element)
  document.elementFromPoint = () => element

  return element
}

const host = () => {
  const element = document.createElement('sahaj-atlas')

  document.body.append(element)

  return element
}

describe('where the host says its header ends', () => {
  it('reads --sahaj-atlas-header off the element', () => {
    const element = host()

    element.style.setProperty('--sahaj-atlas-header', '64px')

    expect(headerOffset(element, 'now')).toBe(64)
    expect(headerOffset(element, 'stuck')).toBe(64)
  })

  it('reads it off the document when the widget has no element of its own', () => {
    document.documentElement.style.setProperty('--sahaj-atlas-header', '32px')

    expect(headerOffset(null, 'now')).toBe(32)
  })

  it('never answers a negative offset', () => {
    const element = host()

    element.style.setProperty('--sahaj-atlas-header', '-20px')

    expect(headerOffset(element, 'now')).toBe(0)
  })

  it('reads pixels only, and looks for the header itself past any other unit', () => {
    const element = host()

    element.style.setProperty('--sahaj-atlas-header', '72')
    expect(headerOffset(element, 'now')).toBe(72)

    // 4.5rem read as 4.5 would start the expanded map over the header it names.
    element.style.setProperty('--sahaj-atlas-header', '4.5rem')
    expect(headerOffset(element, 'now')).toBe(0)
  })

  it('answers zero, the whole screen, when nothing is stated or found', () => {
    expect(headerOffset(host(), 'now')).toBe(0)
    expect(headerOffset(host(), 'stuck')).toBe(0)
  })

  describe('a bar laid out absolutely at the top, as a theme pins it only once scrolled', () => {
    it('is the header the expanded map starts below, layered over the page', () => {
      bar('absolute', '100')

      expect(headerOffset(host(), 'now')).toBe(82)
    })

    it('is still found while the open map’s modal layer takes pointers off the page', () => {
      const element = bar('absolute', '100')

      // A hit test skips what takes no pointer, as a browser's does.
      document.elementFromPoint = () =>
        getComputedStyle(document.body).pointerEvents === 'none'
          ? document.documentElement
          : element
      document.body.style.pointerEvents = 'none'

      expect(headerOffset(host(), 'now')).toBe(82)
      // cssstyle keeps no priority for `pointer-events`, so the lift's own `!important` and its
      // loss on restore cannot be asserted here — only the value can.
      expect(document.body.style.pointerEvents).toBe('none')
    })

    it('is not, unlayered: a hero or a slide placed at the top', () => {
      bar('absolute')

      expect(headerOffset(host(), 'now')).toBe(0)
    })

    it('is not, further down the page: a layered band crossing the window’s top', () => {
      bar('absolute', '100')
      Object.defineProperty(window, 'scrollY', { configurable: true, value: 600 })

      expect(headerOffset(host(), 'now')).toBe(0)
    })

    it('pins nothing the inline map sticks below', () => {
      bar('absolute', '100')

      expect(headerOffset(host(), 'stuck')).toBe(0)
    })
  })
})

describe('where the inline map sticks, once the page scrolls', () => {
  // A theme that pins its header from script only once the page scrolls: absolute at mount.
  let header: HTMLElement
  let read = -1

  beforeEach(() => {
    header = bar('absolute', '100')
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
      callback(0)

      return 0
    })
  })

  afterEach(() => vi.restoreAllMocks())

  function Stuck({ element }: { element: HTMLElement }) {
    read = useHeaderOffset(element, 'stuck')

    return null
  }

  const mount = (element: HTMLElement) => {
    const root = createRoot(document.createElement('div'))

    act(() => root.render(<Stuck element={element} />))

    return root
  }
  const scroll = () => act(() => window.dispatchEvent(new Event('scroll')))

  it('sticks below the header once it is pinned, and stays there as it lets go', () => {
    const root = mount(host())

    expect(read).toBe(0)

    header.style.position = 'fixed'
    scroll()
    expect(read).toBe(82)

    // Back at the top the theme unpins it; the bands keep their place rather than jump.
    header.style.position = 'absolute'
    scroll()
    expect(read).toBe(82)

    act(() => root.unmount())
  })

  it('reads it afresh on a resize', () => {
    const root = mount(host())

    header.style.position = 'fixed'
    scroll()
    header.style.position = 'absolute'
    act(() => window.dispatchEvent(new Event('resize')))
    expect(read).toBe(0)

    act(() => root.unmount())
  })

  it('takes no sticky bar met on the way down, which sticks only within its own section', () => {
    const root = mount(host())

    header.style.position = 'sticky'
    scroll()
    expect(read).toBe(0)

    act(() => root.unmount())
  })
})

describe("the host page's own main heading", () => {
  const heading = (width: number, height: number) => {
    const element = Object.assign(document.createElement('h1'), { textContent: 'Classes' })

    element.getBoundingClientRect = () => ({ width, height }) as DOMRect
    document.body.prepend(element)

    return element
  }

  it('counts an h1 on screen', () => {
    const element = host()

    heading(320, 40)

    expect(hostHeading(element)).toBe('seen')
  })

  it('counts a visually hidden h1, which still names the page to a screen reader', () => {
    const element = host()

    heading(1, 1)

    expect(hostHeading(element)).toBe('unseen')
  })

  it('ignores an h1 hidden from everyone', () => {
    const element = host()

    heading(0, 4664).style.visibility = 'hidden'

    expect(hostHeading(element)).toBeNull()
  })

  it('ignores an h1 with no box, under display: none', () => {
    const element = host()

    heading(0, 0)

    expect(hostHeading(element)).toBeNull()
  })

  it('ignores a server-rendered h1 inside the element, which the widget replaces', () => {
    const element = host()

    element.append(Object.assign(document.createElement('h1'), { textContent: 'London' }))

    expect(hostHeading(element)).toBeNull()
  })
})

describe("the space kept from the window's sides", () => {
  // `globals.css` declares both on the theme root, and the gutter reads them there rather than
  // carrying its own copy, so without them there is nothing to read and no gutter to keep.
  beforeEach(() => {
    document.documentElement.style.setProperty('--container-sy-cols', '720px')
    document.documentElement.style.setProperty('--spacing-gutter', '24px')
  })

  afterEach(() => {
    document.documentElement.style.removeProperty('--container-sy-cols')
    document.documentElement.style.removeProperty('--spacing-gutter')
  })

  function Gutter({ element, onRead }: { element: HTMLElement; onRead: (gutter: number) => void }) {
    onRead(useHostGutter(element))

    return null
  }

  function gutterOf(element: HTMLElement, left: number, right: number) {
    let gutter = -1

    Object.defineProperty(document.documentElement, 'clientWidth', {
      configurable: true,
      value: 1000,
    })
    element.getBoundingClientRect = () => ({ left, right, width: right - left }) as DOMRect
    const root = createRoot(document.createElement('div'))

    act(() => root.render(<Gutter element={element} onRead={(read) => (gutter = read)} />))
    act(() => root.unmount())

    return gutter
  }

  it('keeps 24px off a wide page whose element runs to the window’s edge', () => {
    expect(gutterOf(host(), 0, 1000)).toBe(24)
  })

  it('keeps 16px off a phone-width one', () => {
    expect(gutterOf(host(), 0, 390)).toBe(16)
  })

  it('follows the sheet rather than a copy of its two tokens', () => {
    document.documentElement.style.setProperty('--container-sy-cols', '500px')
    document.documentElement.style.setProperty('--spacing-gutter', '30px')

    expect(gutterOf(host(), 0, 600)).toBe(30)
  })

  it('keeps none where the host pads its page', () => {
    expect(gutterOf(host(), 32, 968)).toBe(0)
  })

  it('keeps none where the host pads its own element', () => {
    const element = host()

    element.style.padding = '0 20px'

    expect(gutterOf(element, 0, 1000)).toBe(0)
  })
})

describe("the host's height rule", () => {
  function Grow({ element }: { element: HTMLElement }) {
    useGrowHost(element, null)

    return null
  }

  it('gives way to the content while the widget is mounted, and comes back after', () => {
    const element = host()

    element.style.setProperty('height', '640px')
    element.style.setProperty('overflow-y', 'auto')

    const root = createRoot(document.createElement('div'))

    act(() => root.render(<Grow element={element} />))
    expect(element.style.getPropertyValue('height')).toBe('auto')
    expect(element.style.getPropertyPriority('height')).toBe('important')
    expect(element.style.getPropertyValue('overflow')).toBe('visible')
    // A custom element is inline unless told otherwise, and an inline box takes no height.
    expect(element.style.getPropertyValue('display')).toBe('block')

    act(() => root.unmount())
    expect(element.style.getPropertyValue('height')).toBe('640px')
    expect(element.style.getPropertyPriority('height')).toBe('')
    expect(element.style.getPropertyValue('display')).toBe('')
  })

  it('gives back a height the host itself marked !important, priority and all', () => {
    const element = host()

    element.style.setProperty('height', '640px', 'important')

    const root = createRoot(document.createElement('div'))

    act(() => root.render(<Grow element={element} />))
    expect(element.style.getPropertyValue('height')).toBe('auto')

    act(() => root.unmount())
    expect(element.style.getPropertyValue('height')).toBe('640px')
    expect(element.style.getPropertyPriority('height')).toBe('important')
  })

  it('leaves a host’s own display alone', () => {
    const element = host()

    element.style.setProperty('display', 'grid')

    const root = createRoot(document.createElement('div'))

    act(() => root.render(<Grow element={element} />))
    expect(element.style.getPropertyValue('display')).toBe('grid')
    act(() => root.unmount())
  })
})

describe('whether the atlas fits its box', () => {
  // jsdom has neither layout nor a ResizeObserver, so the box reports what each case sets, and
  // the observer is driven by hand.
  let resize = () => {}

  beforeEach(() => {
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: () => void) {
          resize = callback
        }
        observe() {}
        disconnect() {}
      },
    )
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  const sized = (width: number, height: number) => {
    const element = document.createElement('div')

    element.getBoundingClientRect = () => ({ width, height }) as DOMRect

    return element
  }

  const measure = (element: HTMLElement | null, boxed: boolean) => {
    const seen: (Fit | undefined)[] = []

    function Probe() {
      seen.push(useTooSmall(element, boxed))

      return null
    }

    const root = createRoot(document.createElement('div'))

    act(() => root.render(<Probe />))

    return { seen, root }
  }

  // The commit that attaches the ref has nothing to measure, and the verifier reads whatever the
  // marker carries then: `null` there is "has room", which is a lie about a box nobody sized.
  it('answers nothing until there is a box to measure', () => {
    const { seen, root } = measure(null, false)

    expect(seen.at(-1)).toBeUndefined()
    act(() => root.unmount())
  })

  // A host that has not laid the element out measures 0, which `fit.ts` answers nothing for. It
  // must not collapse to `null`, or the marker says "has room" about a box with no layout.
  it('answers nothing for a box the host has not laid out', () => {
    const { seen, root } = measure(sized(0, 0), false)

    expect(seen.at(-1)).toBeUndefined()
    act(() => root.unmount())
  })

  // A box with room ends at `null` either way, so the transition is what says the answer was
  // measured: a seed of `null` would have claimed room before anything was read.
  it('lands the first measurement of a box with room', () => {
    const { seen, root } = measure(sized(600, 800), false)

    expect(seen).toEqual([undefined, null])
    act(() => root.unmount())
  })

  it('is too small under the width floor, and says so without claiming room first', () => {
    const { seen, root } = measure(sized(240, 800), false)

    expect(seen.at(-1)).toEqual({ width: 240, height: 800 })
    expect(seen).not.toContain(null)
    act(() => root.unmount())
  })

  it('reads a short box as too small only once the page has boxed it', () => {
    const free = measure(sized(600, 200), false)
    const boxed = measure(sized(600, 200), true)

    expect(free.seen.at(-1)).toBeNull()
    expect(boxed.seen.at(-1)).toEqual({ width: 600, height: 200 })
    act(() => free.root.unmount())
    act(() => boxed.root.unmount())
  })

  it('keeps the box it crossed the floor at, and lets go once there is room', () => {
    const element = sized(240, 800)
    const { seen, root } = measure(element, false)
    const crossed = seen.at(-1)

    element.getBoundingClientRect = () => ({ width: 250, height: 800 }) as DOMRect
    act(() => resize())
    // The same object, so nothing keyed on it — the marker, the console line — fires again.
    expect(seen.at(-1)).toBe(crossed)
    expect(crossed).toEqual({ width: 240, height: 800 })

    element.getBoundingClientRect = () => ({ width: 600, height: 800 }) as DOMRect
    act(() => resize())
    expect(seen.at(-1)).toBeNull()
    act(() => root.unmount())
  })
})

describe('stickyTrapped', () => {
  afterEach(() => {
    document.documentElement.removeAttribute('style')
  })

  const widget = () => {
    const host = document.createElement('sahaj-atlas')
    const inner = document.createElement('div')

    document.body.append(host)
    host.attachShadow({ mode: 'open' }).append(inner)

    return { host, inner }
  }

  it('is trapped where <html> and <body> both set overflow, as wemeditate.com does', () => {
    document.documentElement.style.overflowX = 'hidden'
    document.body.style.overflowX = 'hidden'

    expect(stickyTrapped(widget().inner)).toBe(true)
  })

  it('is not trapped where only <body> sets it: the window takes that over', () => {
    document.body.style.overflowX = 'hidden'

    expect(stickyTrapped(widget().inner)).toBe(false)
  })

  it('is not trapped where nothing sets overflow', () => {
    expect(stickyTrapped(widget().inner)).toBe(false)
  })

  it('is not trapped inside a box that does scroll', () => {
    const { host, inner } = widget()
    const scroller = document.createElement('div')

    scroller.style.overflowY = 'auto'
    Object.defineProperty(scroller, 'scrollHeight', { value: 900 })
    Object.defineProperty(scroller, 'clientHeight', { value: 400 })
    document.body.append(scroller)
    scroller.append(host)

    expect(stickyTrapped(inner)).toBe(false)
  })
})
