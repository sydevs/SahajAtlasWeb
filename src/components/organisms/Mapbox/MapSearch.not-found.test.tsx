// @vitest-environment jsdom
import type { GeocodingResponse } from '@mapbox/search-js-core'

import { act, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { MapSearch } from './MapSearch'

/**
 * jsdom, because the subject is a re-render over time: an answer, a pause, and the keystrokes in
 * between. The geocoder is a custom element that cannot mount here, so a stub hands the test the
 * two callbacks the real one calls.
 */

const geocoder = vi.hoisted(() => ({
  suggest: (_: unknown) => {},
  change: (_: string) => {},
}))

vi.mock('@mapbox/search-js-react', () => ({
  Geocoder: (props: { onSuggest: (r: unknown) => void; onChange: (v: string) => void }) => {
    geocoder.suggest = props.onSuggest
    geocoder.change = props.onChange

    return null
  },
}))
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }))
vi.mock('@/config/i18n', () => ({ default: { resolvedLanguage: 'en' } }))
vi.mock('@/hooks/use-locale', () => ({
  useLocale: () => ({ locale: 'en', formatLocale: 'en-US' }),
}))
vi.mock('@/hooks/use-mapbox', () => ({ useMapbox: () => ({ mapbox: undefined }) }))
vi.mock('@tanstack/react-query', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@tanstack/react-query')>()),
  useQuery: () => ({ data: undefined }),
}))
vi.mock('@/config/api', () => ({ default: {}, clientQuery: () => ({ queryKey: ['client'] }) }))

const NOT_FOUND = 'common.errors.not_found_region'
const nothing = { features: [] } as unknown as GeocodingResponse

let host: HTMLElement
const status = () => host.querySelector('[role="status"]')?.textContent ?? ''

// The field's text lives with its owner, so the test owns it the way `SearchField` and the Where
// step do. Without that the typing below would never reach the field.
function Host() {
  const [text, setText] = useState('')

  return <MapSearch value={text} onChange={setText} onSelect={() => {}} />
}

beforeEach(() => {
  vi.useFakeTimers()
  host = document.createElement('div')
  document.body.append(host)
  act(() =>
    createRoot(host).render(
      <MemoryRouter>
        <Host />
      </MemoryRouter>,
    ),
  )
})

afterEach(() => {
  vi.useRealTimers()
  host.remove()
})

const type = (text: string) => act(() => geocoder.change(text))
const answerNothing = () => act(() => geocoder.suggest(nothing))
const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms))

describe('MapSearch — "We couldn\'t find that place"', () => {
  it('says so only once the empty answer has stood for a typing pause', () => {
    type('Xqzv')
    answerNothing()
    wait(299)
    expect(status()).toBe('')

    wait(1)
    expect(status()).toBe(NOT_FOUND)
  })

  it('says nothing for an empty answer the next keystroke replaces', () => {
    type('Xq')
    answerNothing()
    wait(150)
    type('Xqz')
    wait(300)

    expect(status()).toBe('')
  })

  it('withdraws the answer as soon as the text changes', () => {
    type('Xqzv')
    answerNothing()
    wait(300)
    type('Xqzvy')

    expect(status()).toBe('')
  })
})

describe('MapSearch — putting the answer away', () => {
  const wrapper = () => host.querySelector('[role="status"]')?.parentElement as HTMLElement
  const settle = () => {
    type('Xqzv')
    answerNothing()
    wait(300)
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

  it('puts it away on Escape, and brings it back on the next keystroke that still finds nothing', () => {
    settle()
    act(() => {
      wrapper().dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    })
    expect(status()).toBe('')

    type('Xqzvy')
    answerNothing()
    wait(300)
    expect(status()).toBe(NOT_FOUND)
  })
})
