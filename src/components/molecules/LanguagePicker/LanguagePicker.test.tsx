import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

import { LanguagePicker } from './LanguagePicker'

// Node-only SSR assertions (see `docs/testing.md`): the order and the search box are decided at
// render; typing in the box is the story's to show. Every key renders as itself.
vi.mock('react-i18next', () => {
  const i18n = { on() {}, store: { on() {} } }

  return { useTranslation: () => ({ t: (key: string) => key, i18n }) }
})

const CODES = ['en', 'fr', 'de', 'es', 'hi', 'it', 'pt', 'nl', 'ro', 'pl', 'sv']
const NAMES = ['English', 'French', 'German', 'Spanish', 'Hindi', 'Italian', 'Portuguese']

const render = (n: number, value: string[], counts = false) =>
  renderToStaticMarkup(
    <LanguagePicker
      aria-label="Language"
      languages={CODES.slice(0, n).map((code, i) => ({ code, count: counts ? i * 2 : undefined }))}
      value={value}
      onChange={() => {}}
    />,
  )

const order = (html: string) =>
  [...html.matchAll(/English|French|German|Spanish|Hindi|Italian|Portuguese/g)].map((m) =>
    NAMES.indexOf(m[0]),
  )

describe('LanguagePicker', () => {
  it('names each language itself, in the order given, with no search box on a short list', () => {
    const html = render(7, ['pt'])

    expect(order(html)).toEqual([0, 1, 2, 3, 4, 5, 6])
    expect(html).not.toContain('type="search"')
  })

  it("prints each language's count, and nothing where it has none", () => {
    expect(render(2, [], true)).toContain('>2</span>')
    expect(render(2, [])).not.toContain('tabular-nums')
  })

  it('opens a long list with its checked languages first, and a search box', () => {
    const html = render(11, ['it', 'fr'])

    expect(order(html).slice(0, 3)).toEqual([1, 5, 0])
    expect(html).toContain('type="search"')
  })

  it('disables a language no class uses, unless it is already checked', () => {
    const html = renderToStaticMarkup(
      <LanguagePicker
        aria-label="Language"
        languages={[
          { code: 'en', count: 0 },
          { code: 'fr', count: 0 },
        ]}
        value={['fr']}
        onChange={() => {}}
      />,
    )

    expect(html.match(/<button[^>]*\bdisabled=""/g)).toHaveLength(1)
  })
})
