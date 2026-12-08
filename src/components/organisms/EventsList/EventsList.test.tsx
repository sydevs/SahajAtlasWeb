import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

import { EventsList } from './EventsList'

import { mockEventSlim } from '@/mocks/events'

// The row is stubbed to print the region it is handed: what the row does with it is
// `place-line.test.ts`'s, and this spec holds only that the list passes it on.
vi.mock('@/components/molecules/EventListItem', () => ({
  EventListItem: ({ listedUnder }: { listedUnder?: number }) => (
    <li>listedUnder:{listedUnder ?? 'none'}</li>
  ),
}))

describe('EventsList', () => {
  it('hands every row the region the list is narrowed to', () => {
    const events = [mockEventSlim, { ...mockEventSlim, id: mockEventSlim.id + 1 }]
    const html = renderToStaticMarkup(<EventsList events={events} listedUnder={7} />)

    expect(html.match(/listedUnder:7/g)).toHaveLength(2)
  })
})
