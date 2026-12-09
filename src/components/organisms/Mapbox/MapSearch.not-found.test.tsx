// @vitest-environment jsdom
import type { GeocodingResponse } from '@mapbox/search-js-core'

import { act, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { MapSearch } from './MapSearch'

/**
 * jsdom, because the subject is a re-render over time: the keystrokes, and the answers between
 * them. The geocoder is a custom element that cannot mount here, so a stub hands the test the
 * two callbacks the real one calls.
 */

const geocoder = vi.hoisted(() => ({
  options: {} as { bbox?: unknown; country?: unknown },
  // What the element holds, written in a passive effect as the real wrapper writes it, and what it
  // held at each search the field's own input started.
  applied: {} as { bbox?: unknown; country?: unknown },
  searches: [] as Array<{ bbox?: unknown; country?: unknown }>,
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
      onSuggest: (r: unknown) => void
      onChange: (v: string) => void
      onSuggestError: () => void
    }) => {
      geocoder.options = props.options
      geocoder.suggest = props.onSuggest
      geocoder.change = props.onChange
      geocoder.fail = props.onSuggestError
      useEffect(() => {
        geocoder.applied = props.options
      }, [props.options])

      return (
        <>
          <input onInput={() => geocoder.searches.push(geocoder.applied)} />
          {createElement('mapbox-search-listbox', { ref: listbox })}
        </>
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
  regionsQuery: () => ({ queryKey: ['regions'] }),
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

function Host() {
  const [text, setText] = useState('')

  return <MapSearch value={text} within={within} onChange={setText} onSelect={() => {}} />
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
  mount()
})

afterEach(() => {
  host.remove()
})

const type = (text: string) => act(() => geocoder.change(text))
// The element draws the answer's rows, then reports it.
const answer = (response: GeocodingResponse) =>
  act(() => {
    geocoder.listbox?.handleSuggest(response.features as unknown as Array<{ id: string }>)
    geocoder.suggest(response)
  })
const places = (...ids: string[]) =>
  ({ features: ids.map((id) => ({ id })) }) as unknown as GeocodingResponse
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
  beforeEach(() => {
    host.remove()
    within = GENOVA
    route = '/it/liguria/genova'
    mount()
  })

  it('looks in the place, then the whole world, and heads what it found with where', () => {
    type('Milano')
    expect(geocoder.options).toMatchObject({ bbox: GENOVA.bounds })

    answer(nothing)
    expect(geocoder.options).not.toHaveProperty('bbox')

    answer(places('milano'))
    expect(listed()).toEqual([{ id: 'milano', band: 'search.chrome.not_in_place:Genova' }])
    expect(status()).toBe('search.chrome.not_in_place:Genova')
  })

  // Typed on Toscana's page, "Venezia" found one place near Bologna, and Venice was never offered.
  it('lists a few rows from the place first, then the world’s, each once', () => {
    type('Venezia')
    answer(places('via-venezia', 'venezia-quarter'))
    expect(geocoder.options).not.toHaveProperty('bbox')
    expect(status()).toBe('')

    answer(places('venezia', 'venezia-quarter', 'venezia-province'))
    expect(listed()).toEqual([
      { id: 'via-venezia', band: undefined },
      { id: 'venezia-quarter', band: undefined },
      { id: 'venezia', band: 'search.chrome.outside_place:Genova' },
      { id: 'venezia-province', band: undefined },
    ])
    expect(status()).toBe('search.chrome.outside_place:Genova')
  })

  it('heads nothing when the world adds no row of its own', () => {
    type('Nervi')
    answer(places('nervi'))
    answer(places('nervi'))

    expect(listed()).toEqual([{ id: 'nervi', band: undefined }])
    expect(status()).toBe('')
  })

  it('stays in the place when it answers more than a few rows', () => {
    type('Via')
    answer(places('a', 'b', 'c'))

    expect(geocoder.options).toMatchObject({ bbox: GENOVA.bounds })
    expect(listed().every((row) => !row.band)).toBe(true)
  })

  // The repeat once ran a frame after the release, and a frame can come before the wrapper's
  // effect writes the wider options, so the place was searched twice and the world never.
  it('repeats the query only once the element holds the wider options', () => {
    vi.stubGlobal('requestAnimationFrame', (run: FrameRequestCallback) => {
      run(0)

      return 0
    })
    geocoder.searches = []
    type('Milano')
    answer(nothing)
    vi.unstubAllGlobals()

    expect(geocoder.searches).toHaveLength(1)
    expect(geocoder.searches[0]).not.toHaveProperty('bbox')
  })

  it('looks in the place again for the next query', () => {
    type('Milano')
    answer(nothing)
    answer(rows)
    type('Nervi')

    expect(geocoder.options).toMatchObject({ bbox: GENOVA.bounds })
    expect(status()).toBe('')
  })
})
