import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { Plus } from 'lucide-react'
import { describe, it, expect } from 'vitest'

import { ListItem } from './ListItem'

// Node-only SSR assertions (see `docs/testing.md`). ListRow's own specs
// (List.test.tsx) cover the <li><a> nesting and the chevron. MemoryRouter
// supplies the router context the internal Link needs.

describe('ListItem', () => {
  // The trailing count and chevron step down from the title, and not to the same place. The count
  // is still information, so it holds the ramp's readable text step — `gray-10` is a hover solid,
  // measured 3.9:1 here (#432) — while the chevron only restates what tapping the row does, so it
  // goes one step further. Unstyled, both inherited the row's colour and flattened the hierarchy.
  it('steps the count and the chevron below the title, the chevron furthest', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <ListItem count={12} href="/regions/france" label="France" />
      </MemoryRouter>,
    )

    const count = html.match(/<div class="([^"]*)">12<\/div>/)?.[1] ?? ''

    expect(count.split(' ')).toContain('text-gray-11')
    // The chevron is the row's last element and the only <svg> in it.
    expect(html.match(/<svg[^>]*class="([^"]*)"/)?.[1] ?? '').toContain('text-gray-9')
    // The title keeps the row's inherited foreground — it stays the loudest thing here.
    expect(html).toContain('<div class="flex-grow text-lg">France</div>')
  })

  it('sets a description under the title, one step quieter, only when given', () => {
    const row = (description?: string) =>
      renderToStaticMarkup(
        <MemoryRouter>
          <ListItem count={22} description={description} href="/search" label="Online Classes" />
        </MemoryRouter>,
      )

    expect(row('Join from anywhere')).toContain(
      'Online Classes<div class="text-sm text-gray-11">Join from anywhere</div>',
    )
    expect(row()).toContain('<div class="flex-grow text-lg">Online Classes</div>')
  })

  // The add-a-class row: set off from the places above it, its glyph in a tinted circle, and its
  // line under the label at body weight rather than the row's own.
  it('sets an action row apart: a line above, a tinted circle, a lighter line under it', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <ListItem action description="Hint" href="/add" icon={() => <i>+</i>} label="Add a class" />
      </MemoryRouter>,
    )

    expect(html).toMatch(/<a[^>]*class="[^"]*\bborder-t\b[^"]*"/)
    expect(html).toMatch(/<span class="[^"]*rounded-full[^"]*bg-primary-3[^"]*"><i>\+<\/i><\/span>/)
    expect(html).toMatch(/<div class="[^"]*font-normal[^"]*">Hint<\/div>/)
    // A size under a place row's label and hint, so the call to action rarely wraps.
    expect(html).toMatch(/<div class="[^"]*\btext-sm\b[^"]*font-semibold[^"]*">Add a class/)
    expect(html).toMatch(/<div class="[^"]*\btext-xs\b[^"]*">Hint<\/div>/)
    expect(
      renderToStaticMarkup(
        <MemoryRouter>
          <ListItem description="Hint" href="/x" label="X" />
        </MemoryRouter>,
      ),
    ).not.toMatch(/border-t|rounded-full|font-normal/)
  })

  it('answers in place as a button, given onClick instead of href', () => {
    const html = renderToStaticMarkup(
      <ListItem icon={() => <i>!</i>} label="It moved" onClick={() => {}} />,
    )

    expect(html).toMatch(/^<li><button[^>]*type="button"/)
    expect(html).toMatch(/^<li><button[^>]*class="[^"]*\bmin-h-14\b/)
    expect(html).toContain('It moved')
    expect(html).not.toContain('<a')
  })

  // One slot owns the glyph's size: a plain row's 20px, an action row's 18px in its tinted circle.
  it('draws an icon component at the slot size, 18px in an action row', () => {
    const row = (action: boolean) =>
      renderToStaticMarkup(
        <MemoryRouter>
          <ListItem action={action} href="/x" icon={Plus} label="X" />
        </MemoryRouter>,
      )

    expect(row(false)).toMatch(/<span class="[^"]*\btext-\[20px\][^"]*"><svg[^>]*data-icon/)
    expect(row(true)).toMatch(/<span class="[^"]*\btext-\[18px\][^"]*"><svg[^>]*data-icon/)
    expect(row(true)).not.toMatch(/text-\[20px\]/)
  })

  it('draws a country flag in the same slot, and a tag as a chip', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <ListItem flag="in" href="/in" label="India" tag="Online" />
      </MemoryRouter>,
    )

    expect(html).toMatch(/<span class="[^"]*\bh-6 w-6\b[^"]*"><img[^>]*circle-country-flag/)
    expect(html).toMatch(/India<span class="ms-2 inline-flex align-middle"><span[^>]*>.*Online/)
  })
})
