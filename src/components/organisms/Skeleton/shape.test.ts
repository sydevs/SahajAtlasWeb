import { describe, expect, it } from 'vitest'

import { skeletonView } from './shape'

import { resolveStack } from '@/lib/shape/path'

const viewAt = (path: string) => skeletonView({ entry: resolveStack(path).at(-1) })

describe('skeletonView', () => {
  it.each([
    ['/', 'home'],
    ['/search', 'search'],
    ['/gb', 'places'],
    ['/gb/south-east', 'places'],
    ['/gb/south-east/london', 'classes'],
    ['/gb/online', 'online'],
    ['/gb/south-east/london/1817', 'class'],
    // The Week lists classes under a date band each, where the Month draws a grid.
    ['/calendar', 'month'],
    ['/calendar/week', 'week'],
    ['/filters', 'filters'],
    ['/gb/south-east/london/1817/register', 'register'],
    // The add-a-class flow's panel, and a correction to a class (#147).
    ['/gb/add', 'form'],
    ['/gb/south-east/london/1817/correct', 'form'],
    // A retired share link opens its class.
    ['/gb/south-east/london/1817/share', 'class'],
  ])('%s loads as %s', (path, view) => {
    expect(viewAt(path)).toBe(view)
  })

  it('trusts the region tree over the route once it has the level', () => {
    const entry = resolveStack('/cz/prague').at(-1)

    expect(skeletonView({ entry })).toBe('places')
    expect(skeletonView({ entry, level: 'city' })).toBe('classes')
  })
})
