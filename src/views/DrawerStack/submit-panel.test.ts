import { describe, expect, it } from 'vitest'

import { submitSheetChrome } from './submit-panel'

describe('submitSheetChrome', () => {
  it('docks to the bottom corner on a wide widget, up to the map controls, with no :has()', () => {
    const { direction, className } = submitSheetChrome(true)

    expect(direction).toBe('right')
    // `!top-auto` twice: the bare class, and again at `lg`, where the variant re-insets.
    expect(className).toContain('!top-auto')
    expect(className).toContain('lg:!top-auto')
    expect(className).toContain('!h-auto')
    // Below the control row: 16px over it, its 40px, a 16px gap, and 16px under the panel.
    expect(className).toContain('max-h-[calc(100%-88px)]')
    expect(className).not.toContain('has-')
  })

  it('rises from the bottom on a narrow widget, sized to its content', () => {
    const { direction, className } = submitSheetChrome(false)

    expect(direction).toBe('bottom')
    expect(className).toContain('!h-auto')
    expect(className).toContain('max-h-[70%]')
  })
})
