import type { CalendarViewName } from '@/lib/shape/calendar-view'
import type { StackEntry } from '@/lib/shape/path'
import type { RegionLevel } from '@/types'

import { guessListsPlaces } from '@/lib/shape/hierarchy'

/**
 * The header a view opens with: the title over the search and its location line (the first
 * screen), the field over Filters and Sort (search results), Back and a title (with the search box
 * under it on a place), or a class's own header.
 */
export type SkeletonHeaderKind =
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
 * Where a loading panel stands: the route's own entry, plus the two things the path cannot say.
 * `level` is the place's, once the region tree has it. `view` is the calendar's, which the route
 * carries as a parameter (`calendarViewFromSearch`).
 */
export type SkeletonRoute = {
  entry?: StackEntry
  level?: RegionLevel
  view?: CalendarViewName
}

/**
 * The shape of the view a route opens, so it loads under the outline of what arrives. `view` names
 * the body it draws, so nothing converts it on the way.
 */
export function skeletonShape({ entry, level, view = 'month' }: SkeletonRoute): SkeletonShape {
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
    case 'register':
      return { header: 'titled-subtitle', body: 'form' }
    case 'filters':
      return { header: 'closable', body: 'filters' }
    case 'calendar':
      return { header: 'calendar', body: view }
  }
}
