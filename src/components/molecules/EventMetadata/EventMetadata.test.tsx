import type { Event } from '@/types'

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { HelmetProvider } from 'react-helmet-async'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

import { EventMetadata } from './EventMetadata'

import { mockEvent } from '@/mocks/events'

// The SDK is stubbed at the boundary so importing the client query cannot reach a network
// client, and `@/config/i18n` so the import does not boot the real backend — the shape
// `ReportIssueForm.test.tsx` established.
vi.mock('@payloadcms/sdk', () => ({
  PayloadSDK: class {
    request = vi.fn()
  },
}))
vi.mock('@/config/i18n', () => ({ default: { resolvedLanguage: 'en' } }))
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { on: () => {}, off: () => {}, resolvedLanguage: 'en' },
  }),
}))
// Only `locale` — the component reads no region-name lookup, which is half of what the cases
// below are about.
vi.mock('@/hooks/use-locale', () => ({ useLocale: () => ({ locale: 'en' }) }))

/**
 * The `schema.org/Event` graph this component publishes to a search engine. Under
 * `renderToStaticMarkup` Helmet emits its children into the returned markup rather than into
 * its SSR context, so the `ld+json` block is read back out of that string.
 *
 * Fixture pre-mortem: `mockEvent` is the repo's own schema-typed event, whose `region` is a
 * city-level `RegionRef` (`slug: 'cambridge'`, `name: 'Cambridge'`) and whose address names
 * `5 Market St` in Cambridge. `src/mocks/sahajcloud.test.ts` runs the wire fixtures derived
 * from it through the real fetchers, so the shape is the one the parse accepts.
 */
const publishedSchema = (event: Event): Record<string, unknown> => {
  const markup = renderToStaticMarkup(
    <QueryClientProvider client={new QueryClient()}>
      <HelmetProvider>
        <EventMetadata event={event} />
      </HelmetProvider>
    </QueryClientProvider>,
  )

  const open = '<script type="application/ld+json">'
  const start = markup.indexOf(open)

  // A graph the component never emitted would make every assertion below vacuous.
  expect(start).toBeGreaterThan(-1)

  return JSON.parse(
    markup.slice(start + open.length, markup.indexOf('</script>', start)),
  ) as Record<string, unknown>
}

const place = (event: Event) =>
  publishedSchema(event).location as { '@type': string; name?: string; address?: unknown }

describe('EventMetadata — the structured-data place', () => {
  it('names the venue by its region, which at this level IS the venue', () => {
    expect(place(mockEvent)).toMatchObject({ '@type': 'Place', name: 'Cambridge' })
  })

  it('falls back to the street where the region names nothing', () => {
    expect(place({ ...mockEvent, region: { ...mockEvent.region!, name: null } })).toMatchObject({
      name: '5 Market St',
    })
  })

  // A slug was the third rung. It is a machine identifier, and publishing one as a venue's
  // name told a search engine a place was called "cambridge" (#572).
  it('publishes no name at all rather than the region slug', () => {
    const nameless = {
      ...mockEvent,
      region: { ...mockEvent.region!, name: null },
      address: { ...mockEvent.address!, street: null },
    }

    expect(place(nameless).name).toBeUndefined()
    expect(JSON.stringify(place(nameless))).not.toContain('cambridge')
  })

  // The town belongs to the postal address, which is why the name above is the venue and not
  // the locality the display layer's `localityName` resolves.
  it('carries the town as the address locality, not as the name', () => {
    expect(place(mockEvent).address).toMatchObject({ addressLocality: 'Cambridge' })
  })
})
