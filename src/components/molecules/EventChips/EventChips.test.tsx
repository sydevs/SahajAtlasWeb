import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

import { EventChips } from './EventChips'

// Which chips a surface shows is `surfaceView`'s decision, specced beside it. This covers only the
// rendering. `languageLabel` echoes the code, so the combined language text is greppable.
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }))
vi.mock('@/hooks/use-locale', () => ({
  useLocale: () => ({ languageCode: 'en', languageLabel: (code: string) => code }),
}))

describe('EventChips', () => {
  it('names the type and folds every language into one chip', () => {
    const html = renderToStaticMarkup(<EventChips languages={['en', 'fr']} type="Weekly class" />)

    expect(html).toContain('Weekly class')
    expect(html).toContain('>en, fr<')
  })

  it('renders nothing when it is given nothing to show', () => {
    expect(renderToStaticMarkup(<EventChips languages={[]} />)).toBe('')
  })

  it('renders "Today" in contrast', () => {
    const html = renderToStaticMarkup(<EventChips today />)

    expect(html).toContain('event.display.chip_today')
    expect(html).toContain('text-contrast-11')
  })

  it('renders no type chip where none is given', () => {
    const html = renderToStaticMarkup(<EventChips languages={['en']} />)

    expect(html).not.toContain('text-primary-11')
    expect(html).toContain('>en<')
  })
})
