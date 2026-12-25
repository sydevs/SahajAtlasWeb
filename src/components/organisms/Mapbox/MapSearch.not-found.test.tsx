// @vitest-environment jsdom
import type { GeocodingResponse } from '@mapbox/search-js-core'

import { act, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { MapSearch } from './MapSearch'

/**
 * jsdom, because the subject is a re-render over time: the keystrokes, and the answers between
 * them. The geocoder is a custom element that cannot mount here, so a stub stands in for what
 * the field leans on: its callbacks, the search it starts on input, and its listbox. The real
 * element's side of that is pinned in `geocoder-list.test.ts`.
 */

const geocoder = vi.hoisted(() => ({
  // What the element holds, written in a passive effect as the real wrapper writes it, and what it
  // held at each search, with the query, after `interceptSearch` ran.
  applied: {} as { bbox?: unknown; country?: unknown },
  searches: [] as Array<{ q: string; bbox?: unknown; country?: unknown }>,
  search: (_: string) => {},
  // The listbox the element renders its rows through, standing in for the real one.
  listbox: null as (HTMLElement & { handleSuggest: (rows: Array<{ id: string }>) => void }) | null,
  suggest: (_: unknown) => {},
  change: (_: string) => {},
  fail: () => {},
}))

vi.mock('@mapbox/search-js-react', async () => {
  const { createElement, useEffect } = await import('react')
  const listbox = (node: HTMLElement | null) => {
    if (!node) return
    geocoder.listbox = Object.assign(node, {
      handleSuggest: (rows: Array<{ id: string }>) =>
        node.replaceChildren(
          ...rows.map((row) => {
            const option = document.createElement('div')

            option.setAttribute('role', 'option')
            option.textContent = row.id

            return option
          }),
        ),
    })
  }

  return {
    Geocoder: (props: {
      options: { bbox?: unknown; country?: unknown }
      interceptSearch: (text: string) => string
      componentOptions?: { customSearch?: (text: string) => Promise<unknown> }
      onSuggest: (r: unknown) => void
      onChange: (v: string) => void
      onSuggestError: () => void
    }) => {
      geocoder.suggest = props.onSuggest
      geocoder.change = props.onChange
      geocoder.fail = props.onSuggestError
      useEffect(() => {
        geocoder.applied = props.options
      }, [props.options])
      // As the element does on input: the hook, then a search with whatever options it then holds.
      geocoder.search = (text) => {
        const element = document.querySelector('mapbox-geocoder') as HTMLElement & {
          options?: object
        }

        element.options = geocoder.applied
        props.interceptSearch(text)
        geocoder.searches.push({ q: text, ...element.options })
        void props.componentOptions?.customSearch?.(text)
      }

      return createElement(
        'mapbox-geocoder',
        null,
        <input onInput={(event) => geocoder.search(event.currentTarget.value)} />,
        createElement('mapbox-search-listbox', { ref: listbox }),
      )
    },
  }
})
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, values?: { place?: string }) =>
      values?.place ? `${key}:${values.place}` : key,
  }),
}))
vi.mock('@/config/i18n', () => ({ default: { resolvedLanguage: 'en' } }))
vi.mock('@/hooks/use-locale', () => ({
  useLocale: () => ({ locale: 'en', formatLocale: 'en-US' }),
}))
vi.mock('@/hooks/use-mapbox', () => ({ useMapbox: () => ({ mapbox: undefined }) }))
vi.mock('@tanstack/react-query', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@tanstack/react-query')>()),
  useQuery: () => ({ data: undefined }),
}))
vi.mock('@/config/api', () => ({
  default: {},
  clientQuery: () => ({ queryKey: ['client'] }),
  regionsQuery: (locale: string) => ({ queryKey: ['regions', locale] }),
}))

const NOT_FOUND = 'errors.page.not_found_region'
const SEARCHING = 'search.chrome.searching'
const nothing = { features: [] } as unknown as GeocodingResponse
const rows = { features: [{}] } as unknown as GeocodingResponse

let host: HTMLElement
const status = () => host.querySelector('[role="status"]')?.textContent ?? ''

// The field's text lives with its owner, so the test owns it the way `SearchField` and the Where
// step do. Without that the typing below would never reach the field.
const GENOVA = {
  name: 'Genova',
  bounds: [8.7, 44.38, 9.1, 44.52] as [number, number, number, number],
}
let within: typeof GENOVA | undefined
let route = '/'
// The scope each of the caller's own searches was handed, where the caller offers rows.
let offers: Array<string | undefined> | undefined

function Host() {
  const [text, setText] = useState('')

  return (
    <MapSearch
      suggest={
        offers &&
        (async (_, scope) => {
          offers?.push(scope.country)

          return []
        })
      }
      value={text}
      within={within}
      onChange={setText}
      onSelect={() => {}}
    />
  )
}

const mount = () => {
  host = document.createElement('div')
  document.body.append(host)
  act(() =>
    createRoot(host).render(
      <MemoryRouter initialEntries={[route]}>
        <Host />
      </MemoryRouter>,
    ),
  )
}

beforeEach(() => {
  within = undefined
  route = '/'
  offers = undefined
  geocoder.searches = []
  mount()
})

afterEach(() => {
  host.remove()
})

// A keystroke: the element searches, then reports the text.
const type = (text: string) =>
  act(() => {
    const input = host.querySelector('input') as HTMLInputElement

    input.value = text
    if (text) geocoder.search(text)
    geocoder.change(text)
  })
// The element draws the answer's rows, then reports it, carrying the request it answers: the
// last search, or the one `asked` names.
const answer = (response: GeocodingResponse, asked = geocoder.searches.at(-1)) =>
  act(() => {
    const url = new URL('https://geocode.test/forward')

    url.searchParams.set('q', asked?.q ?? '')
    if (asked?.bbox) url.searchParams.set('bbox', String(asked.bbox))
    if (asked?.country) url.searchParams.set('country', String(asked.country))
    geocoder.listbox?.handleSuggest(response.features as unknown as Array<{ id: string }>)
    geocoder.suggest({ ...response, url: url.toString() })
  })
const places = (...ids: string[]) =>
  ({ features: ids.map((id) => ({ id })) }) as unknown as GeocodingResponse
// What the element last searched with, which `interceptSearch` decides.
const searched = () => geocoder.searches.at(-1)
const listed = () =>
  [...(geocoder.listbox?.querySelectorAll('[role="option"]') ?? [])].map((row) => ({
    id: row.lastChild?.textContent,
    band: row.querySelector('[data-sy-band]')?.textContent,
  }))
const fail = () => act(() => geocoder.fail())

describe('MapSearch — the answer line under the field', () => {
  it('says "Searching…" while the first search runs, and "couldn\'t find" when it finds nothing', () => {
    type('Xqzv')
    expect(status()).toBe(SEARCHING)

    answer(nothing)
    expect(status()).toBe(NOT_FOUND)
  })

  // The defect this line exists to remove: each keystroke took the not-found line away and put it
  // back when its answer came, so everything under the field jumped as the visitor typed.
  it('keeps its place as typing goes on after an empty answer, swapping only its words', () => {
    type('Xqzv')
    answer(nothing)
    type('Xqzvy')

    expect(status()).toBe(SEARCHING)

    answer(nothing)
    expect(status()).toBe(NOT_FOUND)
  })

  // The geocoder keeps its rows on screen while the next keystroke's search runs.
  it('stays out of the way of a list that has rows', () => {
    type('Lond')
    answer(rows)
    type('Londo')

    expect(status()).toBe('')
  })

  it('says nothing for an empty field or a failed search', () => {
    type('Xqzv')
    type('')
    expect(status()).toBe('')

    type('Xqzv')
    fail()
    expect(status()).toBe('')
  })
})

describe('MapSearch — putting the answer away', () => {
  const wrapper = () => host.querySelector('[role="status"]')?.parentElement as HTMLElement
  const settle = () => {
    type('Xqzv')
    answer(nothing)
  }

  it('puts it away when focus leaves the field, and shows it again on return', () => {
    settle()
    expect(wrapper().hasAttribute('data-sy-search-open')).toBe(true)

    act(() => {
      wrapper().dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: null }))
    })
    expect(status()).toBe('')
    expect(wrapper().hasAttribute('data-sy-search-open')).toBe(false)

    act(() => {
      wrapper().dispatchEvent(new FocusEvent('focusin', { bubbles: true }))
    })
    expect(status()).toBe(NOT_FOUND)
  })

  it('puts it away on Escape, and brings it back on the next keystroke', () => {
    settle()
    act(() => {
      wrapper().dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    })
    expect(status()).toBe('')

    type('Xqzvy')
    expect(status()).toBe(SEARCHING)
    answer(nothing)
    expect(status()).toBe(NOT_FOUND)
  })
})

describe('MapSearch — a place page’s search', () => {
  // The widen waits out the typing, so every case here decides when that pause happens.
  const pause = () => act(() => vi.advanceTimersByTime(300))

  beforeEach(() => {
    host.remove()
    within = GENOVA
    route = '/it/liguria/genova'
    vi.useFakeTimers()
    mount()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('waits for the typing to stop before it widens a short answer', () => {
    type('Milano')
    answer(places('via-milano'))
    expect(geocoder.searches).toHaveLength(1)

    pause()
    expect(geocoder.searches).toHaveLength(2)
    expect(searched()).not.toHaveProperty('bbox')
  })

  // Nothing is on screen to read, so the world's rows are what the visitor is waiting for.
  it('widens an empty answer at once, without waiting', () => {
    type('Xqzv')
    answer(nothing)

    expect(geocoder.searches).toHaveLength(2)
    expect(searched()).not.toHaveProperty('bbox')
  })

  // Each prefix of a word being typed comes back short, and widening every one doubles the bill.
  it('sends no world search for a prefix the next keystroke replaces', () => {
    type('Germ')
    answer(places('germ-street'))
    type('Germa')
    pause()

    expect(geocoder.searches.map((search) => search.q)).toEqual(['Germ', 'Germa'])
  })

  it('looks in the place, then the whole world, and heads what it found with where', () => {
    type('Milano')
    expect(searched()).toMatchObject({ bbox: GENOVA.bounds })

    answer(nothing)
    expect(searched()).not.toHaveProperty('bbox')

    answer(places('milano'))
    expect(listed()).toEqual([{ id: 'milano', band: 'search.chrome.not_in_place:Genova' }])
    expect(status()).toBe('search.chrome.not_in_place:Genova')
  })

  // Typed on Toscana's page, "Venezia" found one place near Bologna, and Venice was never offered.
  it('lists a few rows from the place first, then the world’s, each once', () => {
    type('Venezia')
    answer(places('via-venezia', 'venezia-quarter'))
    pause()
    expect(searched()).not.toHaveProperty('bbox')
    expect(status()).toBe('')

    answer(places('venezia', 'venezia-quarter', 'venezia-province'))
    expect(listed()).toEqual([
      { id: 'via-venezia', band: undefined },
      { id: 'venezia-quarter', band: undefined },
      { id: 'venezia', band: 'search.chrome.outside_place:Genova' },
      { id: 'venezia-province', band: undefined },
    ])
    // The band is a short fragment and `aria-hidden`, so the status line says it as a sentence.
    expect(status()).toBe('search.a11y.outside_place:Genova')
  })

  it('heads nothing when the world adds no row of its own', () => {
    type('Nervi')
    answer(places('nervi'))
    pause()
    answer(places('nervi'))

    expect(listed()).toEqual([{ id: 'nervi', band: undefined }])
    expect(status()).toBe('')
  })

  it('stays in the place when it answers more than a few rows', () => {
    type('Via')
    answer(places('a', 'b', 'c'))

    expect(searched()).toMatchObject({ bbox: GENOVA.bounds })
    expect(listed().every((row) => !row.band)).toBe(true)
  })

  // The repeat once ran before the wrapper's effect wrote the wider options, so the place was
  // searched twice and the world never.
  it('repeats the query in the world at once, ahead of any render', () => {
    type('Milano')
    answer(nothing)

    expect(geocoder.searches.map((search) => [search.q, !!search.bbox])).toEqual([
      ['Milano', true],
      ['Milano', false],
    ])
  })

  // "Germ" found one row in Toscana and widened; the "a" typed next searched with the world's
  // options the element still held, so "Germany" came back worldwide with no band.
  it('searches the place for a query typed on after a widened one', () => {
    type('Germ')
    answer(places('germ-street'))
    type('Germa')
    expect(geocoder.searches.at(-1)).toMatchObject({ q: 'Germa', bbox: GENOVA.bounds })

    answer(nothing)
    answer(places('germany'))
    expect(listed()).toEqual([{ id: 'germany', band: 'search.chrome.not_in_place:Genova' }])
  })

  it('reads a late answer by the query it was asked, not the text now in the field', () => {
    type('Germ')
    const germ = geocoder.searches.at(-1)

    type('Germa')
    answer(places('one-row'), germ)
    pause()

    expect(geocoder.searches.at(-1)).toMatchObject({ q: 'Germa', bbox: GENOVA.bounds })
  })

  // A duplicate of the place's answer, landing after the repeat went out, would search the world a
  // second time and drop the place's rows the first one held.
  it('repeats a query in the world once, however many of the place’s answers land', () => {
    type('Venezia')
    const inPlace = searched()

    answer(places('via-venezia'), inPlace)
    answer(places('via-venezia'), inPlace)
    pause()
    expect(geocoder.searches).toHaveLength(2)

    answer(places('venezia'))
    expect(listed().map((row) => row.id)).toEqual(['via-venezia', 'venezia'])
  })

  it('searches the world again for a query the last place released, on the next place’s page', () => {
    type('Milano')
    answer(places('via-milano'))
    pause()
    answer(places('milano'))
    within = { name: 'Savona', bounds: [8.3, 44.25, 8.55, 44.35] }
    type('Milan')
    type('Milano')
    expect(searched()).toMatchObject({ q: 'Milano', bbox: within.bounds })

    answer(places('corso-milano'))
    pause()
    expect(searched()).toMatchObject({ q: 'Milano' })
    expect(searched()).not.toHaveProperty('bbox')

    answer(places('milano'))
    expect(listed()).toEqual([
      { id: 'corso-milano', band: undefined },
      { id: 'milano', band: 'search.chrome.outside_place:Savona' },
    ])
  })

  it('looks in the place again for the next query', () => {
    type('Milano')
    answer(nothing)
    answer(rows)
    type('Nervi')

    expect(searched()).toMatchObject({ bbox: GENOVA.bounds })
    expect(status()).toBe('')
  })
})

describe('MapSearch — a country’s search, with rows of the caller’s own', () => {
  beforeEach(() => {
    host.remove()
    route = '/?cc=GB'
    offers = []
    mount()
  })

  // One list is scoped one way, and the repeat starts before any render could hand the caller
  // the wider scope.
  it('hands the caller the world for the repeat, as the field searches it', () => {
    type('Xqzv')
    answer(nothing)

    expect(geocoder.searches.map((search) => [search.q, search.country])).toEqual([
      ['Xqzv', 'GB'],
      ['Xqzv', undefined],
    ])
    expect(offers).toEqual(['GB', undefined])
  })
})
