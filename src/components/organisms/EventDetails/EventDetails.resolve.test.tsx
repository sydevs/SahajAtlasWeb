import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { EventDetails } from './EventDetails'

import { mockEvent } from '@/mocks/events'
import { countResolves } from '@/test-support/count-resolves'

// Every surface on the class page renders for real — chips, facts, Register and the action
// row — so a surface that resolves for itself again shows in the count.
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }))
vi.mock('@/hooks/use-locale', () => ({
  useLocale: () => ({ locale: 'en', languageCode: 'en', languageLabel: (code: string) => code }),
}))
// DOMPurify binds a real `window` at module scope; `sanitize.test.ts` owns that allowlist.
vi.mock('./EventShareAndReport', () => ({ EventShareAndReport: () => null }))
vi.mock('./sanitize', () => ({ sanitizeDescription: (html: string) => html }))

let resolves: ReturnType<typeof countResolves>

beforeEach(() => {
  resolves = countResolves()
})
afterEach(() => {
  resolves.restore()
  vi.restoreAllMocks()
})

// EventView's half: one resolve, handed to the panel.
const Page = () => <EventDetails basePath="/gb/cambridge/1" event={mockEvent} />

it('resolves the class page once, for every surface on it', () => {
  const html = renderToStaticMarkup(
    <MemoryRouter>
      <Page />
    </MemoryRouter>,
  )

  // Both CTAs rendered, so the count covers them.
  expect(html).toContain('event.actions.directions')
  expect(resolves.count).toBe(1)
})

// Its own event, so each case reads the entry its own render built.
const PageFor = (event: typeof mockEvent) => (
  <MemoryRouter>
    <EventDetails basePath="/gb/cambridge/1" event={event} />
  </MemoryRouter>
)

// Reading the clock per caller made this spec fail about once in nine lane runs (#756): the page's
// own surface landed in one minute bucket and `useStickyRegister` in the next, 6 ms later. The
// clock here moves a minute under every read, which no single render pass may notice.
it('resolves once however far the clock moves between surfaces', () => {
  let reading = Date.now()

  vi.spyOn(Date, 'now').mockImplementation(() => (reading += 60_000))

  renderToStaticMarkup(PageFor({ ...mockEvent }))

  expect(resolves.count).toBe(1)
})

it('resolves again on a render a minute later', async () => {
  const event = { ...mockEvent }
  const start = Date.now()
  let reading = start

  vi.spyOn(Date, 'now').mockImplementation(() => reading)
  renderToStaticMarkup(PageFor(event))

  reading = start + 60_000
  // The pass that read the clock ends here, so the second render reads it again.
  await Promise.resolve()
  renderToStaticMarkup(PageFor(event))

  expect(resolves.count).toBe(2)
})
