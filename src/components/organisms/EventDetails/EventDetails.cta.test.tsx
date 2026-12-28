import { renderToStaticMarkup } from 'react-dom/server'
import { describe, it, expect, vi } from 'vitest'

import { EventDetails } from './EventDetails'

import { WidgetWidthContext } from '@/config/responsive'
import { mockEvent, mockEventInactive } from '@/mocks/events'

// Node-only SSR assertions (`docs/testing.md`). Register and the action row travel
// together: the mobile map sheet's footer is pinned over the body's last band (#320).
//
// ⚠ Both stubs render a MARKER, not null. `not.toContain` against a null stub passes
// whether or not the component was called, which is how this spec would go vacuous.
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}))
vi.mock('./EventShareAndReport', () => ({ EventShareAndReport: () => null }))
// The bar is a marker; where it goes is the real `useStickyRegister`, which this spec is about.
vi.mock('./EventRegister', async (original) => ({
  ...(await original<typeof import('./EventRegister')>()),
  EventRegisterBar: () => <i>register-slot</i>,
}))
vi.mock('@/hooks/use-locale', () => ({
  useLocale: () => ({ locale: 'en', formatLocale: 'en-US', languageCode: 'en' }),
}))
vi.mock('@/components/molecules/EventActions', () => ({
  EventActions: () => <i>actions-slot</i>,
}))
vi.mock('@/components/molecules/EventChips', () => ({
  EventChips: () => <i>chips-slot</i>,
}))
vi.mock('@/components/molecules/EventFacts', () => ({
  EventFacts: () => <i>facts-slot</i>,
}))
// DOMPurify binds a real `window` at module scope. `sanitize.test.ts` owns that allowlist.
vi.mock('./sanitize', () => ({
  sanitizeDescription: (html: string) => html,
}))

// The widget's own width decides it: a side panel keeps Register in the page, and the phone
// sheet over a map (the default mode) pins it to the sheet's foot.
const panel = (wide = true, event = mockEvent) =>
  renderToStaticMarkup(
    <WidgetWidthContext value={wide}>
      <EventDetails basePath="/gb/london/1" event={event} />
    </WidgetWidthContext>,
  )

describe('EventDetails — where the calls to action render', () => {
  it('renders both inline in a side panel, in panel order', () => {
    const markup = panel()

    expect(markup).toContain('register-slot')
    expect(markup).toContain('actions-slot')
    expect(markup.indexOf('actions-slot')).toBeLessThan(markup.indexOf('register-slot'))
  })

  // Only Register pins to the phone sheet's footer. The action row stays in the panel, where
  // a visitor scrolling the class still finds Directions, Contact and Share.
  it('keeps the action row when the sticky footer owns Register', () => {
    const markup = panel(false)

    expect(markup).not.toContain('register-slot')
    expect(markup).toContain('actions-slot')
  })

  // A class with no Register has nothing to pin, so its slot stays in the page, where it draws
  // nothing, and the footer is never left holding an empty bar.
  it('pins nothing for a class with no Register', () => {
    expect(panel(false, mockEventInactive)).toContain('register-slot')
  })

  // The rest of the panel is unaffected, so a reader who drags the sheet up still gets
  // the facts and the prose.
  it('keeps the rest of the panel when the footer owns Register', () => {
    const markup = panel(false)

    expect(markup).toContain('facts-slot')
    expect(markup).toContain('chips-slot')
  })
})
