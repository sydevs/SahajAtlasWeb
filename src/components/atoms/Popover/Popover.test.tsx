import { renderToStaticMarkup } from 'react-dom/server'
import { describe, it, expect } from 'vitest'

import { Popover, popoverPanel } from './Popover'

// Node-only SSR assertions (`docs/testing.md`). Floating UI portals and positions the panel on
// the client only, so this asserts the trigger contract and that panel content stays absent
// until opened. Open, placement, flip, shift and dismiss belong in Ladle or the browser.

describe('Popover', () => {
  it('renders the trigger as a focusable button and keeps the panel closed', () => {
    const html = renderToStaticMarkup(
      <Popover trigger={<span>Open</span>}>
        <p>Panel content</p>
      </Popover>,
    )

    expect(html).toContain('role="button"')
    expect(html).toContain('aria-haspopup="menu"')
    expect(html).toContain('aria-expanded="false"')
    expect(html).toContain('tabindex="0"')
    expect(html).toContain('Open')
    // Closed by default: the portaled panel, and its content, is not in the SSR output.
    expect(html).not.toContain('Panel content')
  })

  it('takes its ARIA role from `role` so a dialog panel is announced correctly', () => {
    const html = renderToStaticMarkup(
      <Popover aria-label="Filters" role="dialog" trigger={<span>Open</span>}>
        <p>Panel content</p>
      </Popover>,
    )

    expect(html).toContain('aria-haspopup="dialog"')
  })
})

// The recipe is the Share button's fallback panel's skin too (`molecules/ShareContent`), so each
// panel's whole class list is pinned here: an edit to a shared variant otherwise repaints the
// other panel with every gate green, which is the defect the sharing exists to stop (#367).
const classes = (props: Parameters<typeof popoverPanel>[0]) => popoverPanel(props).split(' ').sort()

describe('popoverPanel', () => {
  it("skins this atom's panel on the subtle surface, with no padding of its own", () => {
    expect(classes({ width: 'md', fitHeight: false })).toEqual(
      'z-50 rounded-lg border border-gray-6 bg-gray-2 shadow-xl min-w-64'.split(' ').sort(),
    )
  })

  it("skins the Share button's panel, which names all three of its differences", () => {
    expect(classes({ surface: 'background', padded: true, fitViewport: true })).toEqual(
      'z-50 max-w-[calc(100vw-16px)] rounded-lg border border-gray-6 bg-background p-3 shadow-xl'
        .split(' ')
        .sort(),
    )
  })
})
