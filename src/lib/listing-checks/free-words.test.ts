import { describe, expect, it } from 'vitest'

import { parseFreeWords } from './free-words'

describe('parseFreeWords', () => {
  it('trims each word and drops the empty ones', () => {
    expect(parseFreeWords('kostenlos, gratis ,  umsonst')).toEqual([
      'kostenlos',
      'gratis',
      'umsonst',
    ])
    expect(parseFreeWords('gratis,, ,')).toEqual(['gratis'])
    expect(parseFreeWords('')).toEqual([])
  })
})
