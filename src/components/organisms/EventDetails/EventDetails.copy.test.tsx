import { renderToStaticMarkup } from 'react-dom/server'
import { describe, it, expect, vi } from 'vitest'

import { EventDetails } from './EventDetails'

import { mockEvent } from '@/mocks/events'

// Node-only SSR assertions (see `docs/testing.md`): which copy the page shows for the language
// it was read in, from SahajCloud's `translationFallback`.
vi.mock('react-i18next', () => {
  const i18n = { on() {}, store: { on() {} } }

  return { useTranslation: () => ({ t: (key: string) => key, i18n }) }
})
vi.mock('@/hooks/use-map-controller', () => ({
  useMapController: () => ({ highlightEvent: () => {} }),
}))
vi.mock('./EventShareAndReport', () => ({ EventShareAndReport: () => null }))
vi.mock('./EventRegister', () => ({
  EventRegisterBar: () => null,
  useStickyRegister: () => false,
}))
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
  <EventDetails basePath="/fr/lyon/1" event={event} />
)

const render = (overrides: Partial<typeof mockEvent>) =>
  renderToStaticMarkup(<Page event={{ ...mockEvent, ...overrides }} />)

describe('EventDetails copy languages', () => {
  it('says the class is not offered in the read language, and marks the original’s language', () => {
    const html = render({
      description: DESCRIPTION,
      translationFallback: 'de',
    })

    // Under the About heading, ahead of the description it introduces.
    expect(html).toMatch(/event\.display\.about.*event\.display\.not_offered.*Kommen Sie vorbei/s)
    expect(html).toMatch(/lang="de">.*Kommen Sie vorbei/)
  })

  it('says nothing of the language where the class is offered in it, or nothing came', () => {
    expect(render({ translationFallback: null })).not.toContain('event.display.not_offered')
    expect(render({ translationFallback: undefined })).not.toContain('event.display.not_offered')
  })

  it('describes a class whose organisers wrote nothing in general terms', () => {
    const html = render({ description: null })

    expect(html).toContain('event.display.about')
    expect(html).toContain('event.display.generic_description')
  })
})
