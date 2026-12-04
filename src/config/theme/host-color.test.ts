import { describe, expect, it, vi } from 'vitest'

import { cssRgb, over, toRgba } from './host-color'

// A 1×1 context that answers one colour, standing in for the canvas a browser would paint on.
const stubCanvas = (data: [number, number, number, number]) => ({
  clearRect: vi.fn(),
  fillRect: vi.fn(),
  fillStyle: '',
  getImageData: () => ({ data }),
})

const noCanvas = () => null

describe('toRgba', () => {
  // Every form `getComputedStyle` writes a background colour in, and `oklch()`, which Tailwind 4
  // writes every colour as. Each must be read without a canvas: making one costs the host's page
  // its first 2D context.
  it.each([
    ['rgb(1, 2, 3)', [1, 2, 3, 1]],
    ['rgba(1, 2, 3, 0.5)', [1, 2, 3, 0.5]],
    ['rgb(1 2 3)', [1, 2, 3, 1]],
    ['rgb(1 2 3 / 50%)', [1, 2, 3, 0.5]],
    ['rgba(0, 0, 0, 0)', [0, 0, 0, 0]],
    ['oklch(0.7 0.1 200)', [64, 177, 183, 1]],
    ['oklch(0.7 0.1 200 / 0.4)', [64, 177, 183, 0.4]],
  ])('reads %s with no canvas', (color, expected) => {
    const paint = vi.fn(noCanvas)

    expect(toRgba(color, paint)).toEqual(expected)
    expect(paint).not.toHaveBeenCalled()
  })

  it('paints a colour colord cannot read onto the canvas', () => {
    const canvas = stubCanvas([10, 20, 30, 128])

    expect(toRgba('color(srgb 0.1 0.2 0.3)', () => canvas as unknown as CanvasRenderingContext2D)) //
      .toEqual([10, 20, 30, 128 / 255])
  })

  it('answers null where the page gives no 2D context', () => {
    expect(toRgba('color(srgb 0.1 0.2 0.3)', noCanvas)).toBeNull()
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
