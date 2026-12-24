import { renderToStaticMarkup } from 'react-dom/server'
import { describe, it, expect } from 'vitest'

import { Checkbox } from './Checkbox'

// Node-only SSR-markup assertions (`docs/testing.md`). The disabled styling is pure CSS hung
// off Radix's `data-disabled`, so were Radix to stop emitting it every disabled rule would
// silently stop matching and the control would go back to a faded brand fill.

describe('Checkbox', () => {
  it('marks the disabled box with the attribute the styling keys off', () => {
    const html = renderToStaticMarkup(<Checkbox checked disabled />)

    expect(html).toContain('data-disabled=""')
    expect(html).toContain('data-[disabled]:data-[state=checked]:bg-gray-9')
    // The box fills when unchecked. So "off and disabled" is not a fainter plain box.
    expect(html).toContain('data-[disabled]:bg-gray-4')
  })

  it('leaves the attribute off an enabled box', () => {
    const html = renderToStaticMarkup(<Checkbox checked />)

    expect(html).not.toContain('data-disabled')
    expect(html).toContain('data-[state=checked]:bg-primary-12')
  })
})
