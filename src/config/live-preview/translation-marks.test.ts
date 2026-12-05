import { describe, it, expect } from 'vitest'

import { encodeKey, hasMarks, markText, readMarks, stripMarks } from './translation-marks'

describe('translation-key marks', () => {
  it('carry the key through, in characters with no width', () => {
    const marked = markText('Back', 'common.chrome.back')

    expect(stripMarks(marked)).toBe('Back')
    expect(readMarks(marked)).toEqual(['common.chrome.back'])
    expect(encodeKey('common.chrome.back')).toMatch(/^[⁣⁤​‌‍﻿]+$/)
  })

  it('read every key in a string built from several marked ones', () => {
    const inner = markText('Sunday', 'filters.days.label')
    const outer = markText(`Remove ${inner} (3 classes)`, 'filters.chrome.widen')

    expect(readMarks(outer)).toEqual(['filters.days.label', 'filters.chrome.widen'])
    expect(stripMarks(outer)).toBe('Remove Sunday (3 classes)')
  })

  it('leave an empty string empty, so a blank check still reads it as blank', () => {
    expect(markText('', 'countries.place_title')).toBe('')
    expect(markText('  ', 'countries.place_title')).toBe('  ')
    expect(hasMarks(markText('', 'x'))).toBe(false)
  })

  it('tell two keys apart that differ in one character', () => {
    expect(encodeKey('search.results.back_to')).not.toBe(encodeKey('search.results.back_ta'))
  })
})
