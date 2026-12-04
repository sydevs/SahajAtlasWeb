import { describe, expect, it, vi } from 'vitest'

import { cssRgb, over, readColor } from './host-background'

// A document whose 1×1 context answers one colour, standing in for the canvas a browser paints on.
const pageWith = (data: [number, number, number, number] | null) => {
  const context = data && {
    clearRect: vi.fn(),
    fillRect: vi.fn(),
    fillStyle: '',
    getImageData: () => ({ data }),
  }
  const createElement = vi.fn(() => ({ getContext: () => context }))

  return { doc: { createElement } as unknown as Document, createElement }
}

describe('readColor', () => {
  // Every form `getComputedStyle` writes a background colour in. Each must be read without a
  // canvas: making one costs the host's page its first 2D context.
  it.each([
    ['rgb(1, 2, 3)', [1, 2, 3, 1]],
    ['rgba(1, 2, 3, 0.5)', [1, 2, 3, 0.5]],
    ['rgb(1 2 3)', [1, 2, 3, 1]],
    ['rgb(1 2 3 / 50%)', [1, 2, 3, 0.5]],
    ['rgba(0, 0, 0, 0)', [0, 0, 0, 0]],
  ])('reads %s with no canvas', (color, expected) => {
    const { doc, createElement } = pageWith(null)

    expect(readColor(color, doc)).toEqual(expected)
    expect(createElement).not.toHaveBeenCalled()
  })

  it('paints any other form onto one canvas, and reads it back', () => {
    const { doc, createElement } = pageWith([10, 20, 30, 128])

    expect(readColor('oklch(0.7 0.1 200)', doc)).toEqual([10, 20, 30, 128 / 255])
    expect(readColor('color(srgb 0.1 0.2 0.3)', doc)).toEqual([10, 20, 30, 128 / 255])
    expect(createElement).toHaveBeenCalledTimes(1)
  })

  it('answers null where the page gives no 2D context', () => {
    expect(readColor('oklch(0.7 0.1 200)', pageWith(null).doc)).toBeNull()
  })
})

describe('over', () => {
  // Source-over, as the compositor paints it — not an interpolation between the two colours, which
  // is what a colour library's `mix` answers.
  it('composites a translucent layer onto what is behind it', () => {
    expect(over([255, 255, 255, 0.8], [0, 0, 0, 1])).toEqual([204, 204, 204, 1])
  })

  it('keeps an opaque layer and drops what is behind it', () => {
    expect(over([244, 242, 238, 1], [0, 0, 0, 1])).toEqual([244, 242, 238, 1])
  })
})

describe('cssRgb', () => {
  it('drops the alpha a composited colour no longer carries', () => {
    expect(cssRgb([244, 242, 238, 1])).toBe('rgb(244 242 238)')
  })
})
