// @vitest-environment jsdom
import type { GeocodingFeature } from '@mapbox/search-js-core'

import { createRequire } from 'node:module'

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { headRow, showRows } from './geocoder-list'

/**
 * jsdom, against the installed `@mapbox/search-js-web` build rather than a stand-in: what this
 * module leans on is the listbox's own `handleSuggest` and the rows it draws, and a stand-in
 * would keep passing whatever a release of the library changes. `MapSearch`'s specs stub both.
 *
 * ⚠ The ESM build, by path, as `src/lib/shadow-patches.test.ts` drives it: the one every consumer
 * loads. Resolved from `@mapbox/search-js-react`, which is what declares it.
 */
const ESM_BUILD = createRequire(
  createRequire(import.meta.url).resolve('@mapbox/search-js-react'),
).resolve('@mapbox/search-js-web/dist/index-esm.js')

const feature = (name: string) =>
  ({
    id: name,
    type: 'Feature',
    properties: { name, place_formatted: 'Italy' },
  }) as unknown as GeocodingFeature

let scope: HTMLDivElement

const rows = () => [...scope.querySelectorAll('[role="option"]')]
const names = () => rows().map((row) => row.querySelector('[class$="SuggestionName"]')?.textContent)
const bands = () => rows().map((row) => row.querySelector('[data-sy-band]')?.textContent)

beforeAll(async () => {
  // Two jsdom gaps the library falls into, as in `shadow-patches.test.ts`: it scopes its CSS
  // through a sub-document whose `<style>` jsdom gives no `sheet`, and its list opens a popover
  // that needs `ResizeObserver`.
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  )
  vi.spyOn(document.implementation, 'createHTMLDocument').mockReturnValue(document)
  await import(/* @vite-ignore */ ESM_BUILD)
})

afterAll(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

beforeEach(() => {
  // The geocoder mounts its listbox beside itself, so the field around it is the scope.
  scope = document.createElement('div')
  scope.append(document.createElement('mapbox-geocoder'))
  document.body.append(scope)
})

afterEach(() => {
  scope.remove()
})

describe('geocoder-list — the element’s own suggestion list', () => {
  it('lists the rows it is given, in that order', () => {
    showRows(scope, [feature('Venezia'), feature('Mestre')])

    expect(names()).toEqual(['Venezia', 'Mestre'])
  })

  // The listbox takes its list's nth child for its nth row, which is why the band lives inside one.
  it('heads a row without adding one, so each row still picks its own answer', () => {
    const listbox = scope.querySelector('mapbox-search-listbox') as HTMLElement
    const picked = vi.fn()

    listbox.addEventListener('select', (event) =>
      picked((event as CustomEvent<{ suggestion: GeocodingFeature }>).detail.suggestion.id),
    )
    showRows(scope, [feature('Bologna'), feature('Venezia'), feature('Mestre')])
    headRow(scope, 1, 'Outside Toscana')

    expect(rows()).toHaveLength(3)
    expect(bands()).toEqual([undefined, 'Outside Toscana', undefined])

    rows()[2].querySelector<HTMLElement>('[class$="SuggestionName"]')?.click()
    expect(picked).toHaveBeenLastCalledWith('Mestre')
  })

  it('keeps a press on the band from picking the row it heads', () => {
    const listbox = scope.querySelector('mapbox-search-listbox') as HTMLElement
    const picked = vi.fn()

    listbox.addEventListener('select', picked)
    showRows(scope, [feature('Bologna'), feature('Venezia')])
    headRow(scope, 1, 'Outside Toscana')
    scope.querySelector<HTMLElement>('[data-sy-band]')?.click()

    expect(picked).not.toHaveBeenCalled()
  })

  // The library fills the rows it already drew rather than drawing new ones, band and all.
  it('moves the band to the next heading, and takes it away with none', () => {
    showRows(scope, [feature('Bologna'), feature('Venezia'), feature('Mestre')])
    headRow(scope, 1, 'Outside Toscana')
    showRows(scope, [feature('Milano'), feature('Monza')])
    headRow(scope, 0, 'Couldn’t find that in Toscana.')

    expect(names()).toEqual(['Milano', 'Monza'])
    expect(bands()).toEqual(['Couldn’t find that in Toscana.', undefined])

    headRow(scope)
    expect(bands()).toEqual([undefined, undefined])
    expect(scope.querySelector('[data-sy-banded]')).toBeNull()
  })
})
