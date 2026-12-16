import { renderToStaticMarkup } from 'react-dom/server'
import { describe, it, expect } from 'vitest'

import { Checkbox, switchSurface } from './Checkbox'

// Node-only SSR-markup assertions (`docs/testing.md`). The disabled styling is pure CSS hung
// off Radix's `data-disabled`, so were Radix to stop emitting it every disabled rule would
// silently stop matching and the control would go back to a faded brand fill. Which of the two
// colours wins is specificity, which SSR markup cannot express — that belongs in a browser.

describe('Checkbox', () => {
  it('marks the disabled switch and its thumb with the attribute the styling keys off', () => {
    const html = renderToStaticMarkup(<Checkbox checked disabled color="primary" />)

    // The root (the track) and the thumb both need it. They carry separate overrides.
    expect(html.match(/data-disabled=""/g)).toHaveLength(2)
    expect(html).toContain('data-[disabled]:data-[state=checked]:bg-gray-9')
    expect(html).toContain('data-[disabled]:bg-gray-5')
  })

  it('marks the disabled checkbox box with the same attribute', () => {
    const html = renderToStaticMarkup(<Checkbox checked disabled appearance="checkbox" />)

    expect(html).toContain('data-disabled=""')
    expect(html).toContain('data-[disabled]:data-[state=checked]:bg-gray-9')
    // The box fills when unchecked. So "off and disabled" is not a fainter plain box.
    expect(html).toContain('data-[disabled]:bg-gray-4')
  })

  // The knob slides by `translate`, which knows no direction: right to left, it sat off the track.
  it.each(['xs', 'sm', 'md'] as const)(
    'mirrors the %s knob’s slide in a right-to-left language',
    (size) => {
      const thumb = switchSurface({ size }).thumb().split(' ')
      const across = thumb.find((c) => c.startsWith('data-[state=checked]:translate-x-'))

      expect(thumb).toContain('rtl:-translate-x-[2px]')
      expect(thumb).toContain(`rtl:${across?.replace('translate-x-', '-translate-x-')}`)
    },
  )

  it('leaves the attribute off an enabled control', () => {
    const html = renderToStaticMarkup(<Checkbox checked color="primary" />)

    expect(html).not.toContain('data-disabled')
    expect(html).toContain('data-[state=checked]:bg-primary-12')
  })
})
