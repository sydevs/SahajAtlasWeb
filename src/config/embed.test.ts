import { describe, expect, it } from 'vitest'

import { introShown } from './embed'

describe('introShown', () => {
  it.each(['true', '1'])('shows the intro line for intro=%s', (value) => {
    expect(introShown(value)).toBe(true)
  })

  // Off unless asked for, so a misspelt value leaves a host's page as it was.
  it.each([undefined, '', 'false', '0', 'yes', 'on', 'TRUE'])(
    'leaves the intro line off for intro=%s',
    (value) => {
      expect(introShown(value)).toBe(false)
    },
  )
})
