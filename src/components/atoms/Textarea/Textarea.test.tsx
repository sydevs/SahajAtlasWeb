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

  it('keeps `rows` lines as the floor it grows from, in px', () => {
    expect(markup({ rows: 3 })).toContain('min-height:calc(3lh + 18px)')
  })

  it('lets a caller style replace the floor', () => {
    expect(markup({ style: { minHeight: '160px' } })).toContain('min-height:160px')
  })
})
