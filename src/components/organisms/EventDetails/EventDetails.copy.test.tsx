import { renderToStaticMarkup } from 'react-dom/server'
import { describe, it, expect, vi } from 'vitest'

import { EventDetails } from './EventDetails'

import { useEventDisplay } from '@/hooks/use-event-display'
import { mockEvent } from '@/mocks/events'

// Node-only SSR assertions (see `docs/testing.md`): which copy the page shows for the language
// it was read in, from SahajCloud's `translation` summary.
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}))
vi.mock('@/hooks/use-map-controller', () => ({
  useMapController: () => ({ highlightEvent: () => {} }),
}))
vi.mock('./EventShareAndReport', () => ({ EventShareAndReport: () => null }))
vi.mock('./EventRegister', () => ({ EventRegisterBar: () => null }))
vi.mock('@/components/molecules/EventActions', () => ({ EventActions: () => null }))
vi.mock('@/components/molecules/EventFacts', () => ({ EventFacts: () => null }))
// DOMPurify binds a real `window` at module scope; `sanitize.test.ts` owns that allowlist.
vi.mock('./sanitize', () => ({ sanitizeDescription: (html: string) => html }))

const DESCRIPTION = {
  root: {
    type: 'root',
    children: [{ type: 'paragraph', children: [{ type: 'text', text: 'Kommen Sie vorbei.' }] }],
  },
}

const Page = ({ event }: { event: typeof mockEvent }) => (
  <EventDetails basePath="/fr/lyon/1" event={event} strings={useEventDisplay(event)} />
)

const render = (overrides: Partial<typeof mockEvent>) =>
  renderToStaticMarkup(<Page event={{ ...mockEvent, ...overrides }} />)

describe('EventDetails copy languages', () => {
  it('says the class is not offered in the read language, and marks the original’s language', () => {
    const html = render({
      description: DESCRIPTION,
      translation: { offered: false, languages: { title: 'en', description: 'de' } },
    })

    expect(html).toContain('event.display.not_offered')
    expect(html).toMatch(/lang="de">.*Kommen Sie vorbei/)
  })

  it('says nothing of the language where the class is offered in it, or no summary came', () => {
    expect(render({ translation: { offered: true, languages: {} } })).not.toContain(
      'event.display.not_offered',
    )
    expect(render({ translation: null })).not.toContain('event.display.not_offered')
  })

  it('describes a class whose organisers wrote nothing in general terms', () => {
    const html = render({ description: null })

    expect(html).toContain('event.display.about')
    expect(html).toContain('event.display.generic_description')
  })
})
