// @vitest-environment jsdom
import type { GeocodingFeature, GeocodingResponse } from '@mapbox/search-js-core'

import { act, createElement, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { MapSearch } from './MapSearch'

/**
 * jsdom, because the subject is the geocoder ELEMENT: a caller's own suggestions reach its list
 * through `componentOptions.customSearch`, which no prop of the React wrapper carries, so the
 * wiring only exists once there is an element to set it on. The stub renders the same tag the
 * real wrapper does and hands the test its callbacks.
 */

const geocoder = vi.hoisted(() => ({
  suggest: (_response: unknown) => {},
  change: (_text: string) => {},
}))

vi.mock('@mapbox/search-js-react', () => ({
  Geocoder: (props: { onSuggest: (r: unknown) => void; onChange: (v: string) => void }) => {
    geocoder.suggest = props.onSuggest
    geocoder.change = props.onChange

    return createElement('mapbox-geocoder')
  },
}))
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }))
vi.mock('@/hooks/use-locale', () => ({
  useLocale: () => ({ locale: 'en', formatLocale: 'en-US' }),
}))
vi.mock('@/hooks/use-mapbox', () => ({ useMapbox: () => ({ mapbox: undefined }) }))
vi.mock('@tanstack/react-query', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@tanstack/react-query')>()),
  useQuery: () => ({ data: undefined }),
}))
vi.mock('@/config/api', () => ({ default: {}, clientQuery: () => ({ queryKey: ['client'] }) }))

type GeocoderElement = Element & {
  componentOptions?: {
    customSearch?: (text: string) => Promise<GeocodingFeature[]>
    flyTo?: boolean
  }
}

const library = { properties: { name: 'Balham Library' } } as unknown as GeocodingFeature
const nothing = { features: [] } as unknown as GeocodingResponse

let host: HTMLElement
let offered: GeocodingFeature[]
let asked: { text: string; scope: { locale?: string; country?: string } }[]

const element = () => host.querySelector<GeocoderElement>('mapbox-geocoder')
const customSearch = () => element()?.componentOptions?.customSearch
const status = () => host.querySelector('[role="status"]')?.textContent ?? ''

function Host({ offers, note }: { offers?: boolean; note?: string | null }) {
  const [text, setText] = useState('')

  return (
    <MapSearch
      inline
      note={note}
      suggest={
        offers
          ? async (asked_text, scope) => {
              asked.push({ text: asked_text, scope })

              return offered
            }
          : undefined
      }
      value={text}
      onChange={setText}
      onSelect={() => {}}
    />
  )
}

const mount = ({
  at = '/',
  ...props
}: { offers?: boolean; note?: string | null; at?: string } = {}) => {
  host = document.createElement('div')
  document.body.append(host)
  act(() =>
    createRoot(host).render(
      <MemoryRouter initialEntries={[at]}>
        <Host {...props} />
      </MemoryRouter>,
    ),
  )
}

// The not-found line waits out a typing pause before it shows.
const settle = async () => {
  await act(async () => {
    vi.advanceTimersByTime(400)
  })
}

beforeEach(() => {
  vi.useFakeTimers()
  offered = [library]
  asked = []
})

afterEach(() => {
  vi.useRealTimers()
  host.remove()
})

describe('suggestions of the caller’s own', () => {
  it('reach the geocoder’s own list, so they keep its keyboard and Escape', () => {
    mount({ offers: true })

    expect(customSearch()).toBeTypeOf('function')
  })

  // The header's place search and the online city field offer none, and must not start paying
  // for a second search service or lose the element's own camera behaviour.
  it('are not wired where the caller offers none', () => {
    mount()

    expect(customSearch()).toBeUndefined()
  })

  // One list, so one scoping. The field resolves the country itself — from the page, `?cc`, the
  // browsed country or the client's home — and a caller searching the world would rank a row
  // from another country above the addresses beside it.
  it('are scoped like the field’s own, in the language and country it searches', async () => {
    mount({ offers: true, at: '/gb/london' })
    await act(async () => void (await customSearch()?.('Balham Library')))

    expect(asked).toEqual([{ text: 'Balham Library', scope: { locale: 'en', country: 'GB' } }])
  })

  // A supplemental suggestion need not carry coordinates, and the element would fly a bound map
  // to whatever `geometry` says.
  it('stop the element flying a bound map on a pick', () => {
    mount({ offers: true })

    expect(element()?.componentOptions?.flyTo).toBe(false)
  })
})

describe('the not-found line', () => {
  // The defect this whole feature exists to remove: typing a building's name finds no ADDRESS,
  // so the geocoder answers nothing — but the building is listed, and saying "we couldn't find
  // that place" under a row the visitor can see is simply wrong.
  it('stays away while the caller’s own suggestions fill the list', async () => {
    mount({ offers: true })
    await act(async () => void (await customSearch()?.('Balham Library')))
    act(() => geocoder.change('Balham Library'))
    act(() => geocoder.suggest(nothing))
    await settle()

    expect(status()).toBe('')
  })

  it('still shows when nothing at all matched', async () => {
    offered = []
    mount({ offers: true })
    await act(async () => void (await customSearch()?.('zzzz')))
    act(() => geocoder.change('zzzz'))
    act(() => geocoder.suggest(nothing))
    await settle()

    expect(status()).toBe('common.errors.not_found_region')
  })
})

describe('the caller’s note', () => {
  it('takes the line, since it answers a pick rather than the typing', async () => {
    mount({ note: 'common.errors.no_street_address' })
    act(() => geocoder.change('zzzz'))
    act(() => geocoder.suggest(nothing))
    await settle()

    expect(status()).toBe('common.errors.no_street_address')
    // The panel's Escape closes this answer before it closes the panel.
    expect(host.querySelector('[data-sy-search-open]')).not.toBeNull()
  })
})
