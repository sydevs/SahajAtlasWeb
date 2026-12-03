import { describe, expect, it } from 'vitest'

import { skeletonShape } from './shape'

import { resolveStack } from '@/lib/shape/path'

const shapeAt = (path: string) => skeletonShape({ entry: resolveStack(path).at(-1) })

describe('skeletonShape', () => {
  it.each([
    ['/', { header: 'home', body: 'places' }],
    ['/search', { header: 'search', body: 'classes' }],
    ['/gb', { header: 'titled-field', body: 'places' }],
    ['/gb/south-east', { header: 'titled-field', body: 'places' }],
    ['/gb/south-east/london', { header: 'titled-field', body: 'classes' }],
    ['/gb/online', { header: 'titled', body: 'classes' }],
    ['/gb/south-east/london/1817', { header: 'class', body: 'class' }],
    ['/calendar', { header: 'calendar', body: 'month' }],
    ['/filters', { header: 'closable', body: 'filters' }],
    ['/gb/south-east/london/1817/register', { header: 'titled-subtitle', body: 'form' }],
    // The add-a-class flow's panel, and a correction to a class (#147).
    ['/gb/add', { header: 'closable', body: 'form' }],
    ['/gb/south-east/london/1817/correct', { header: 'closable', body: 'form' }],
    // A retired share link opens its class.
    ['/gb/south-east/london/1817/share', { header: 'class', body: 'class' }],
  ])('%s loads as %o', (path, shape) => {
    expect(shapeAt(path)).toEqual(shape)
  })

  // The route says which view is on its way, so the panel draws the body that arrives: the Week
  // lists classes under a date band each, where the Month draws a grid.
  it('loads the calendar’s Week as a list and its Month as a grid', () => {
    expect(skeletonShape({ entry: resolveStack('/calendar/week').at(-1) }).body).toBe('week')
    expect(skeletonShape({ entry: resolveStack('/calendar').at(-1) }).body).toBe('month')
  })

  it('trusts the region tree over the route once it has the level', () => {
    const entry = resolveStack('/cz/prague').at(-1)

    expect(skeletonShape({ entry }).body).toBe('places')
    expect(skeletonShape({ entry, level: 'city' }).body).toBe('classes')
  })
})
