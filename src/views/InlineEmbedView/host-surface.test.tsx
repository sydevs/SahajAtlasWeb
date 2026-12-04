// @vitest-environment jsdom
//
// What the page paints behind the inline box is a layout question jsdom cannot answer, so each
// case stands in for the two reads the hook makes: the box's rect, and the stack of elements the
// page paints under a point of it.
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it } from 'vitest'

import { useHostSurface } from './host-surface'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const CLEAR = 'rgba(0, 0, 0, 0)'
const WHITE = 'rgb(255, 255, 255)'
const realStack = document.elementsFromPoint

afterEach(() => {
  document.body.replaceChildren()
  document.elementsFromPoint = realStack
})

// jsdom computes an unset `background-image` as '', where a browser says `none`.
function painted<T extends HTMLElement>(element: T, background: Partial<CSSStyleDeclaration>): T {
  Object.assign(element.style, { backgroundImage: 'none', ...background })

  return element
}

/** A `<sahaj-atlas>` holding the inline box in its shadow root, on a white page. */
function page() {
  painted(document.documentElement, { backgroundColor: CLEAR })
  painted(document.body, { backgroundColor: WHITE })
  const host = painted(document.createElement('sahaj-atlas'), { backgroundColor: CLEAR })
  const box = document.createElement('div')

  host.attachShadow({ mode: 'open' }).append(box)
  document.body.append(host)
  box.getBoundingClientRect = () => ({ left: 0, right: 800, top: 0, bottom: 600 }) as DOMRect

  return { host, box }
}

function surfaceOf(box: HTMLElement) {
  let surface: string | undefined
  const Probe = () => ((surface = useHostSurface(box)), null)
  const root = createRoot(document.createElement('div'))

  act(() => root.render(<Probe />))
  act(() => root.unmount())

  return surface
}

describe('what the page paints behind the inline box', () => {
  it('reads its ancestors while nothing is painted under it on screen', () => {
    const { box } = page()

    document.elementsFromPoint = () => []

    expect(surfaceOf(box)).toBe('rgb(255 255 255)')
  })

  it('reads a colour a site builder paints in a layer beside its ancestors', () => {
    const { host, box } = page()
    const layer = painted(document.createElement('div'), { backgroundColor: 'rgb(250, 247, 242)' })

    document.body.append(layer)
    document.elementsFromPoint = () => [host, layer, document.body, document.documentElement]

    expect(surfaceOf(box)).toBe('rgb(250 247 242)')
  })

  it('frames the box over an image painted in such a layer', () => {
    const { host, box } = page()
    const layer = painted(document.createElement('div'), {
      backgroundColor: CLEAR,
      backgroundImage: 'url("texture.jpg")',
    })

    document.body.append(layer)
    document.elementsFromPoint = () => [host, layer, document.body, document.documentElement]

    expect(surfaceOf(box)).toBeUndefined()
  })

  it('never reads the box’s own background, outside a shadow root', () => {
    painted(document.body, { backgroundColor: 'rgb(250, 247, 242)' })
    const box = painted(document.createElement('div'), { backgroundColor: WHITE })

    document.body.append(box)
    box.getBoundingClientRect = () => ({ left: 0, right: 800, top: 0, bottom: 600 }) as DOMRect
    document.elementsFromPoint = () => [box, document.body, document.documentElement]

    expect(surfaceOf(box)).toBe('rgb(250 247 242)')
  })

  it('frames the box over a picture painted as an element of its own', () => {
    const { host, box } = page()
    const picture = painted(document.createElement('img'), { backgroundColor: CLEAR })

    document.body.append(picture)
    document.elementsFromPoint = () => [host, picture, document.body, document.documentElement]

    expect(surfaceOf(box)).toBeUndefined()
  })
})
