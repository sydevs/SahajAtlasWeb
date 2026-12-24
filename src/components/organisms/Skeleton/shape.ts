import type { StackEntry } from '@/lib/shape/path'
import type { RegionLevel } from '@/types'

import { guessListsPlaces } from '@/lib/shape/hierarchy'

/**
 * The header a view opens with: the title over the search and its location line (the first
 * screen), the field over Filters and Sort (search results), Back and a title (with the search box
 * under it on a place), or a class's own header.
 */
type SkeletonHeaderKind =
  | 'home'
  | 'search'
  | 'titled'
  | 'titled-subtitle'
  | 'titled-field'
  | 'closable'
  | 'class'
  | 'calendar'

/**
 * What fills the panel: place rows, class cards, a class page, the registration form, the filter
 * questions, the calendar's Month as a grid of days, or its Week as a list of them — class rows
 * under a date band each, which no other view draws and which stands 36px above the first row.
 */
export type SkeletonBodyKind =
  'places' | 'classes' | 'class' | 'form' | 'filters' | 'month' | 'week'

export type SkeletonShape = { header: SkeletonHeaderKind; body: SkeletonBodyKind }

/**
 * Where a loading panel stands: the route's own entry, plus the one thing the path cannot say —
 * `level`, the place's, once the region tree has it. The calendar's view is the entry's own, since
 * the Week is a route (#576).
 */
export type SkeletonRoute = {
  /** The route being loaded, whose kind picks the outline. */
  entry?: StackEntry
  /** The place's level, once the region tree knows it. */
  level?: RegionLevel
}

/**
 * The shape of the view a route opens, so it loads under the outline of what arrives. A calendar
 * entry's view names the body it draws, so nothing converts it on the way.
 */
export function skeletonShape({ entry, level }: SkeletonRoute): SkeletonShape {
  switch (entry?.kind) {
    case undefined:
      return { header: 'home', body: 'places' }
    case 'search':
      return { header: 'search', body: 'classes' }
    case 'region':
      return {
        header: 'titled-field',
        body: guessListsPlaces(entry.path, level) ? 'places' : 'classes',
      }
    case 'online':
      return { header: 'titled', body: 'classes' }
    case 'event':
      return { header: 'class', body: 'class' }
    // The add-a-class flow's panel: its title with the X, over a form (#147).
    case 'add':
    case 'correct':
      return { header: 'closable', body: 'form' }
    case 'register':
      return { header: 'titled-subtitle', body: 'form' }
    case 'filters':
      return { header: 'closable', body: 'filters' }
    case 'calendar':
      return { header: 'calendar', body: entry.view }
  }
}
