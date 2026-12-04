import { describe, expect, it } from 'vitest'

import { nearestTheme, readComputedColor } from './host-background'

const noCanvas = () => null

describe('readComputedColor', () => {
  it('reads the rgb() forms a browser computes, without a canvas', () => {
    expect(readComputedColor('rgb(18, 52, 86)', noCanvas)).toEqual([18, 52, 86, 1])
    expect(readComputedColor('rgba(0, 0, 0, 0)', noCanvas)).toEqual([0, 0, 0, 0])
    expect(readComputedColor('rgb(10 20 30 / 50%)', noCanvas)).toEqual([10, 20, 30, 0.5])
  })

  it('answers null for a form it cannot paint', () => {
    expect(readComputedColor('oklch(0.5 0.1 200)', noCanvas)).toBeNull()
  })
})

describe('nearestTheme', () => {
  it.each([
    [[255, 255, 255, 1], 'light'],
    [[244, 242, 238, 1], 'light'],
    [[150, 150, 150, 1], 'light'],
    [[100, 100, 100, 1], 'dark'],
    [[30, 108, 113, 1], 'dark'],
    [[0, 0, 0, 1], 'dark'],
  ] as const)('%j → %s', (page, theme) => {
    expect(nearestTheme([...page])).toBe(theme)
  })
})
