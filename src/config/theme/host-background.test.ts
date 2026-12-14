import { describe, expect, it } from 'vitest'

import { cssRgb, over, readColor } from './host-background'

describe('readColor', () => {
  // Every form `getComputedStyle` writes a background colour in, `oklch()` included: Tailwind 4
  // writes every colour as one.
  // ⚠ `lab()` is read by colord's lab plugin, which `palette.ts` extends process-wide — so this
  // row answers for a plugin no module here imports, and would go back to `null` if that extend
  // moved. The two `oklch()` rows are re-measured values, not carried ones: `plugins/oklch.js`
  // differs between colord releases.
  it.each([
    ['rgb(1, 2, 3)', [1, 2, 3, 1]],
    ['rgba(1, 2, 3, 0.5)', [1, 2, 3, 0.5]],
    ['rgb(1 2 3)', [1, 2, 3, 1]],
    ['rgb(1 2 3 / 50%)', [1, 2, 3, 0.5]],
    ['rgba(0, 0, 0, 0)', [0, 0, 0, 0]],
    ['oklch(0.7 0.1 200)', [64, 177, 183, 1]],
    ['oklch(0.7 0.1 200 / 50%)', [64, 177, 183, 0.5]],
    ['lab(50% 40 59.5)', [191, 87, 0, 1]],
  ])('reads %s', (color, expected) => {
    expect(readColor(color)).toEqual(expected)
  })

  // Unknown is an answer: `use-theme.ts` falls back to the visitor's system setting on `null`,
  // where a guessed colour would pick a theme against the page.
  it.each(['color(srgb 0.1 0.2 0.3)', 'nonsense'])(
    'answers null for %s, which it cannot read',
    (color) => {
      expect(readColor(color)).toBeNull()
    },
  )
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
