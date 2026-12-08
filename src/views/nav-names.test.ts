import type { TFunction } from 'i18next'

import { describe, it, expect } from 'vitest'

import { backLabel, pageHeader } from './nav-names'

// A stand-in for i18next. It returns the en copy for the handful of keys this test
// reaches, so the assertions read as the sentence a screen reader would speak, not a key.
const t = ((key: string, opts?: { title?: string; place?: string }) => {
  const copy: Record<string, string> = {
    'common.chrome.back': 'Back',
    'common.chrome.back_to': `Back to ${opts?.title}`,
    'common.chrome.back_to_class': 'Back to class',
    'common.chrome.back_to_world_map': 'Back to the world map',
    'common.chrome.back_to_all_classes': 'Back to all classes',
    'search.results.back_to': `Back to results near ${opts?.place}`,
    'search.chrome.title': 'Search',
    'countries.online_title': 'Online classes',
    'countries.online_page_title': 'Online meditation classes',
    'countries.online_place_title': `Online meditation classes in ${opts?.place}`,
    'calendar.title': 'Calendar',
    'filters.chrome.title': 'Filters',
    'registration.form.reassurance': 'No account needed',
  }

  return copy[key] ?? key
}) as unknown as TFunction

// The LEVEL comes with the name: only a country's slug is its ISO code, so a two-letter slug
// further down must keep the tree's own name (`slugPlaceName`).
const regionNode = (slug: string) =>
  ({
    gb: { level: 'country', name: 'United Kingdom', isoCode: 'GB' },
    london: { level: 'city', name: 'London' },
  })[slug as 'gb' | 'london']
const naming = { t, regionNode }

describe('backLabel', () => {
  it.each([
    ['/', 'Back to the world map'],
    ['/gb', 'Back to United Kingdom'],
    ['/gb/london', 'Back to London'],
    ['/gb/london/7', 'Back to class'],
    ['/search?q=Prague%2C+Czechia&center=14.4,50.1', 'Back to results near Prague'],
    ['/search', 'Back to Search'],
    ['/calendar', 'Back to Calendar'],
    ['/filters', 'Back to Filters'],
    ['/gb/online', 'Back to Online classes'],
    ['/search?format=online', 'Back to Online classes'],
    ['/search?q=Prague%2C+Czechia&format=online', 'Back to results near Prague'],
  ])('names %s as "%s"', (route, label) => {
    expect(backLabel(route, naming)).toBe(label)
  })

  it('names the first screen by what it shows: a world map, or inline the list of every class', () => {
    expect(backLabel('/', naming)).toBe('Back to the world map')
    expect(backLabel('/', { ...naming, inline: true })).toBe('Back to all classes')
    expect(backLabel('/gb', { ...naming, inline: true })).toBe('Back to United Kingdom')
  })

  it('falls back to a readable slug, or a code, when the region cache has not been filled', () => {
    // The read is cache-only by design, so a miss has to cost the pretty name and nothing else.
    expect(backLabel('/united-kingdom', { t })).toBe('Back to United Kingdom')
    expect(backLabel('/gb', { t })).toBe('Back to GB')
  })

  it("prefers a country's display name, as RegionView's heading does", () => {
    const countryName = (code: string) => (code === 'GB' ? 'Royaume-Uni' : undefined)

    expect(backLabel('/gb', { ...naming, countryName })).toBe('Back to Royaume-Uni')
  })

  it('never returns an empty name', () => {
    // Whatever the caches hold, Back is a button. A button with no accessible name is a worse
    // outcome than a vague one.
    for (const route of ['/', '/gb/london/7/register']) expect(backLabel(route, { t })).toBeTruthy()
  })
})

describe('pageHeader', () => {
  const countryName = (code: string) => (code === 'GB' ? 'United Kingdom' : undefined)
  const brighton = { name: 'Brighton', level: 'city', subtitle: 'East Sussex' } as const

  // The drawer's loading header, so a deep link into the flow is titled before its chunk lands.
  it('titles each add-a-class flow by its kind', () => {
    expect(pageHeader('add', { t }).title).toBe(t('submit.chrome.title_add'))
    expect(pageHeader('correct', { t }).title).toBe(t('correction.chrome.title'))
  })

  it('names a place and carries the subtitle the place page itself shows', () => {
    expect(pageHeader('region', { t, place: brighton, countryName })).toEqual({
      title: 'Brighton',
      subtitle: 'East Sussex',
    })
  })

  it('withholds a subtitle only a city page shows', () => {
    const eastSussex = { name: 'East Sussex', level: 'region', subtitle: 'The South East' } as const

    expect(pageHeader('region', { t, place: eastSussex, countryName }).subtitle).toBeUndefined()
  })

  it("names a country in the visitor's language", () => {
    expect(
      pageHeader('region', { t, place: { countryCode: 'gb', name: 'UK' }, countryName }).title,
    ).toBe('United Kingdom')
  })

  it('names the region in the roll-up, and no place where none is known yet', () => {
    const place = { name: 'East Sussex', level: 'region' } as const

    expect(pageHeader('online', { t, place, countryName })).toEqual({
      title: 'Online meditation classes in East Sussex',
    })
    expect(pageHeader('online', { t, countryName })).toEqual({
      title: 'Online meditation classes',
    })
  })

  it('gives the register form its own reassurance', () => {
    expect(pageHeader('register', { t }).subtitle).toBe('No account needed')
  })

  it('names a class from its caller, and an unknown route from nothing', () => {
    expect(pageHeader('event', { t, eventTitle: 'Thursday class' }).title).toBe('Thursday class')
    expect(pageHeader(undefined, { t })).toEqual({})
  })
})
