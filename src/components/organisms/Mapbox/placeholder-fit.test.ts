import { describe, expect, it } from 'vitest'

import { MIN_PLACEHOLDER_PX, fittedSize } from './placeholder-fit'

describe('fittedSize', () => {
  it('keeps the field’s own size where the placeholder fits', () => {
    expect(fittedSize(204, 214, 16)).toBeUndefined()
    expect(fittedSize(214, 214, 16)).toBeUndefined()
  })

  it('shrinks to the largest half pixel that fits', () => {
    // Kannada's placeholder, 268px at 16px, in a 280px widget's 226px of room.
    expect(fittedSize(268, 226, 16)).toBe(13)
    expect((268 * 13) / 16).toBeLessThanOrEqual(226)
    expect(fittedSize(268, 266, 16)).toBe(15.5)
  })

  it('stops at the floor, where the words truncate instead', () => {
    expect(fittedSize(400, 150, 16)).toBe(MIN_PLACEHOLDER_PX)
  })
})
