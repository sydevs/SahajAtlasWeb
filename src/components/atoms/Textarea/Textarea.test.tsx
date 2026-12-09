import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import { Textarea } from './Textarea'

const markup = (props: Parameters<typeof Textarea>[0] = {}) =>
  renderToStaticMarkup(<Textarea aria-label="Questions" {...props} />)

describe('Textarea', () => {
  it('switches Grammarly off', () => {
    const html = markup()

    expect(html).toContain('data-gramm="false"')
    expect(html).toContain('data-gramm_editor="false"')
    expect(html).toContain('data-enable-grammarly="false"')
  })

  it('grows from a floor of `rows` lines', () => {
    const html = markup({ rows: 3 })

    expect(html).toContain('field-rows')
    expect(html).toContain('--sy-field-rows:3')
  })

  it('keeps the floor beside a caller style', () => {
    expect(markup({ rows: 3, style: { color: 'red' } })).toContain('--sy-field-rows:3;color:red')
  })
})
