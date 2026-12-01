import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import { SummaryList } from './SummaryList'

// Node-only SSR assertions (see `docs/testing.md`): every part is decided at render.
const LABELS = { previous: 'Was', current: 'Now' }

describe('SummaryList', () => {
  // A `<dl>` may hold only term-and-description groups, each at most one `<div>` deep: a term
  // nested any further is an orphan to assistive technology (axe's `dlitem`).
  it('pairs each label with its value, each pair one div deep in the list', () => {
    const html = renderToStaticMarkup(
      <SummaryList rows={[{ id: 'name', label: 'Class name', value: 'Evening Meditation' }]} />,
    )

    expect(html).toMatch(
      /^<dl[^>]*><div[^>]*><dt[^>]*><span[^>]*>Class name<\/span><\/dt><dd[^>]*>Evening Meditation<\/dd><\/div><\/dl>$/,
    )
  })

  it("puts a row's action in its term, beside the label, and nothing where it has none", () => {
    const html = renderToStaticMarkup(
      <SummaryList
        rows={[
          { id: 'a', label: 'A', value: '1', action: <button type="button">Edit</button> },
          { id: 'b', label: 'B', value: '2' },
        ]}
      />,
    )

    expect(html.match(/<button/g)).toHaveLength(1)
    expect(html).toMatch(/<dt[^>]*><span[^>]*>A<\/span><span[^>]*><button[^>]*>Edit<\/button>/)
  })

  it('greys a muted value', () => {
    const html = renderToStaticMarkup(
      <SummaryList rows={[{ id: 'w', label: 'Website', value: 'Not added', muted: true }]} />,
    )

    expect(html).toMatch(/<dd class="[^"]*text-gray-11[^"]*">Not added<\/dd>/)
  })

  it('shows a changed row as its before and after, each named', () => {
    const html = renderToStaticMarkup(
      <SummaryList
        changeLabels={LABELS}
        rows={[{ id: 'when', label: 'When', previous: 'Every Wednesday', value: 'Every Thursday' }]}
      />,
    )

    expect(html.indexOf('Was')).toBeLessThan(html.indexOf('Every Wednesday'))
    expect(html.indexOf('Now')).toBeLessThan(html.indexOf('Every Thursday'))
    expect(html.indexOf('Every Wednesday')).toBeLessThan(html.indexOf('Every Thursday'))
  })

  it('shows a plain value where a row has no before, even with the labels given', () => {
    const html = renderToStaticMarkup(
      <SummaryList changeLabels={LABELS} rows={[{ id: 'n', label: 'Name', value: 'X' }]} />,
    )

    expect(html).not.toContain('Was')
  })
})
