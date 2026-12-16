import type { Region as SahajCloudRegion } from '@/types/payload/payload-types'
import type { PartialZodShape } from './zod-shape'

import z from 'zod'

// Low-level region primitives referenced by *events* and *clients* (which embed a region), split
// out from the region view-model in `region.ts` to break the import cycle: `event.ts` needs
// `RegionRef`, and the `Region` view-model needs `EventSlim`. Importing no `event.ts` here is what
// enforces the DAG region-ref → event → region.

// SahajCloud region taxonomy. The backend `level` values the widget routes on.
// SahajCloud#605 renamed the leaf level `center` → `venue`. No environment still
// serves the old spelling, so this tracks the new one only.
//
// (Unrelated to the `center` FIELD on RegionSchema — that one is a lat/lng point.)
//
// The object form plus `satisfies Record<Theirs, Theirs>` is what holds these members to
// SahajCloud's own union, in both directions (`docs/rules/data-layer.md`).
export const RegionLevelSchema = z.enum({
  country: 'country',
  region: 'region',
  city: 'city',
  venue: 'venue',
} satisfies Record<SahajCloudRegion['level'], SahajCloudRegion['level']>)
export type RegionLevel = z.infer<typeof RegionLevelSchema>

// Populated region reference — the subset selected in the geojson feed's
// `populate[regions]` and on raw region reads. `webPath` is the server-computed
// canonical route (ancestor slug chain incl. self).
// Ancestry comes from the wholesale regions dict (parent links), not breadcrumbs.
//
// ⚠ **No `webUrl`, and no populate may ask for one.** It follows the request's `?locale=`
// (sydevs/SahajCloud#1391), and a reference rides on whatever cache embedded it — the client
// record is keyed per API key alone. A place's absolute URL comes off `RegionNode`, whose cache
// carries the locale that filled it.
export const RegionRefSchema = z.object({
  id: z.number(),
  slug: z.string(),
  name: z.string().nullish(),
  level: RegionLevelSchema,
  subtitle: z.string().nullish(),
  webPath: z.string().nullish(),
} satisfies PartialZodShape<SahajCloudRegion>)
export type RegionRef = z.infer<typeof RegionRefSchema>
