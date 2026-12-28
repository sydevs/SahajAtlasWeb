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

type SkeletonShape = { header: SkeletonHeaderKind; body: SkeletonBodyKind }

/** Each loading panel by the view it stands for, and the header and body that view opens with. */
export const SKELETON_SHAPES = {
  home: { header: 'home', body: 'places' },
  search: { header: 'search', body: 'classes' },
  places: { header: 'titled-field', body: 'places' },
  classes: { header: 'titled-field', body: 'classes' },
  online: { header: 'titled', body: 'classes' },
  class: { header: 'class', body: 'class' },
  register: { header: 'titled-subtitle', body: 'form' },
  // The add-a-class flow's panel: its title with the X, over a form (#147).
  form: { header: 'closable', body: 'form' },
  filters: { header: 'closable', body: 'filters' },
  month: { header: 'calendar', body: 'month' },
  week: { header: 'calendar', body: 'week' },
} as const satisfies Record<string, SkeletonShape>

export type SkeletonView = keyof typeof SKELETON_SHAPES

/**
 * Where a loading panel stands: the route's own entry, plus the one thing the path cannot say —
 * `level`, the place's, once the region tree has it. The calendar's view is the entry's own, since
 * the Week is a route (#576).
 */
type SkeletonRoute = {
  entry?: StackEntry
  level?: RegionLevel
}

/** The view a route opens, so it loads under the outline of what arrives. */
export function skeletonView({ entry, level }: SkeletonRoute): SkeletonView {
  switch (entry?.kind) {
    case undefined:
      return 'home'
    case 'search':
      return 'search'
    case 'region':
      return guessListsPlaces(entry.path, level) ? 'places' : 'classes'
    case 'online':
      return 'online'
    case 'event':
      return 'class'
    case 'add':
    case 'correct':
      return 'form'
    case 'register':
      return 'register'
    case 'filters':
      return 'filters'
    case 'calendar':
      return entry.view
  }
}
