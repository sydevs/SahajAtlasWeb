import type { TFunction } from 'i18next'

import { describe, it, expect } from 'vitest'

import { backLabel, panelLabel } from './nav-names'

import { resolveStack } from '@/lib/shape'

// A stand-in for i18next. It returns the en copy for the handful of keys this test
// reaches, so the assertions read as the sentence a screen reader would speak, not a key.
const t = ((key: string, opts?: { title?: string; place?: string }) => {
  const copy: Record<string, string> = {
    'common.chrome.back': 'Back',
    'common.chrome.back_to': `Back to ${opts?.title}`,
    'common.chrome.back_to_class': 'Back to class',
    'common.chrome.back_to_world_map': 'Back to the world map',
    'common.chrome.back_to_results_near': `Back to results near ${opts?.place}`,
    'search.chrome.title': 'Search',
    'online.title': 'Online classes',
    'calendar.title': 'Calendar',
    'filters.chrome.title': 'Filters',
    'countries.title': 'Free meditation classes',
    'countries.a11y.panel_label': 'Countries',
    'event.a11y.panel_label': 'Meditation class',
    'registration.form.title': 'Register for this class',
  }

  return copy[key] ?? key
}) as unknown as TFunction

const regionName = (slug: string) =>
  ({ gb: 'United Kingdom', london: 'London' })[slug as 'gb' | 'london']
const eventName = (id: number) => ({ 7: 'Evening Meditation at The Hut' })[id as 7]
const naming = { t, regionName }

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
  ])('names %s as "%s"', (route, label) => {
    expect(backLabel(route, naming)).toBe(label)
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

describe('panelLabel', () => {
  const top = (route: string) => resolveStack(route).at(-1)

  it("gives the root its own name, apart from the widget's", () => {
    expect(panelLabel(top('/'), naming)).toBe('Countries')
  })

  it.each([
    ['/search', 'Search'],
    ['/gb', 'United Kingdom'],
    ['/gb/online', 'Online classes'],
    ['/calendar', 'Calendar'],
  ])('names %s as Back names it', (route, label) => {
    expect(panelLabel(top(route), naming)).toBe(label)
  })

  it.each([
    ['/gb/london/7/register', 'Register for this class'],
    ['/filters', 'Filters'],
  ])('names %s as "%s", which no heading of its own would say', (route, label) => {
    expect(panelLabel(top(route), naming)).toBe(label)
  })

  it('names a class by the cached title its own heading will show', () => {
    expect(panelLabel(top('/gb/london/7'), { ...naming, eventName })).toBe(
      'Evening Meditation at The Hut',
    )
  })

  it('gives a class with no cached title a name of its own, never the atlas’s', () => {
    // Nothing loads the titles sliver on a class's own route, so a class opened from a poster
    // reaches this until its heading claims the panel.
    expect(panelLabel(top('/gb/london/7'), naming)).toBe('Meditation class')
  })

  it('reads a place by the name Back gives it, cache or no cache', () => {
    expect(panelLabel(top('/gb'), { t })).toBe('GB')
    expect(panelLabel(top('/united-kingdom'), { t })).toBe('United Kingdom')
  })
})
