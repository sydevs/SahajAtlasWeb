import type { RegionShape } from '@/types'

import shapes from './region-shapes.json'

/** One feature of `region-shapes.json`: a country by its code, a state by its name within one. */
export type Outline = {
  properties: { iso: string; level: string; name?: string }
  geometry: RegionShape
}

/**
 * A place's Natural Earth outline from the set beside this file, as SahajCloud would serve it.
 * A state is found by its name within its country; a country by its code alone.
 *
 * ⚠ The set carries roughly the precision SahajCloud serves, not Natural Earth's own: a country
 * simplified to 1/60 of its width capped at 10 km, a state to 1/130 capped at 3 km, both at
 * 0.001°. Those are the intervals sydevs/SahajCloud's `scripts/build-region-shapes.ts` passes
 * mapshaper, so a refresh of this file follows them rather than shipping raw Natural Earth.
 */
export const regionShape = (
  iso: string | null | undefined,
  level: string,
  name?: string | null,
): RegionShape | undefined =>
  (shapes.features as unknown as Outline[]).find(
    ({ properties }) =>
      properties.iso === iso &&
      properties.level === level &&
      (level === 'country' || properties.name === name),
  )?.geometry
