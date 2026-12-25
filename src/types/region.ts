import type { Region as SahajCloudRegion } from '@/types/payload/payload-types'
import type { PartialZodShape } from './zod-shape'

import z from 'zod'

import { EventSlimSchema } from './event'
import { atlasName, RegionLevelSchema } from './region-ref'

// Re-export what `@/types` consumers take from the low-level refs. `RegionLevelSchema` is not
// among them — read it from `./region-ref`, as `event.ts` does.
export { RegionRefSchema } from './region-ref'
export type { RegionLevel, RegionRef } from './region-ref'

// Shared geo primitives for derived view-models.
const BoundsSchema = z.tuple([z.number(), z.number(), z.number(), z.number()])

/** `[west, south, east, north]`, two-dimensional: what the camera fits. */
export type Bounds = z.infer<typeof BoundsSchema>

/** A place page's own extent, which the place search narrows to there (`searchAreaOf`). */
const SearchAreaSchema = z.object({ name: z.string(), bounds: BoundsSchema })

export type SearchArea = z.infer<typeof SearchAreaSchema>
const PositionSchema = z.tuple([z.number(), z.number()])

const RingSchema = z.array(PositionSchema)

/**
 * A country's or state's outline as SahajCloud stores it: a bare GeoJSON geometry, WGS84. The map
 * outlines a state by it and fades what lies outside, and frames a country by its parts.
 */
export const RegionShapeSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('Polygon'), coordinates: z.array(RingSchema) }),
  z.object({ type: z.literal('MultiPolygon'), coordinates: z.array(z.array(RingSchema)) }),
])
export type RegionShape = z.infer<typeof RegionShapeSchema>

// One node of the wholesale region tree from `GET /api/regions` (depth 0, every
// level, read once). `parent` is the parent region's id — null for a country root —
// and the widget walks these links client-side for ancestry + child lists, which
// replaces the per-navigation region reads. `webPath`/`webUrl` are the
// server-computed canonical route, resolved in the REQUEST's locale
// (sydevs/SahajCloud#1391), so a cached one belongs to its key's locale (#694).
export const RegionNodeSchema = z
  .object({
    id: z.number(),
    slug: z.string(),
    // A country's ISO 3166-1 alpha-2 code, or a state's ISO 3166-2 code (SahajCloud#1360).
    isoCode: z.string().nullish(),
    name: z.string().nullish(),
    placeName: z.string().nullish(),
    subtitle: z.string().nullish(),
    level: RegionLevelSchema,
    parent: z.number().nullish(),
    webPath: z.string().nullish(),
    webUrl: z.string().nullish(),
    mapboxId: z.string().nullish(),
    // SahajCloud's own point for the place: where an online class under it stands on the map.
    latitude: z.number().nullish(),
    longitude: z.number().nullish(),
    // The place's own extent, Mapbox's box for it (sydevs/SahajCloud#1376): what its page's place search
    // narrows to. Not what the map frames, which is the box round its classes.
    bbox: BoundsSchema.nullish(),
  } satisfies PartialZodShape<SahajCloudRegion>)
  .transform(atlasName)
export type RegionNode = z.infer<typeof RegionNodeSchema>

// Derived list item for a region shown under a parent (country/region page) or in
// the home country list. `countryCode` is set only for countries (drives the flag
// + localized name). `path` is the item's full nested route.
export const RegionListItemSchema = z.object({
  id: z.number(),
  slug: z.string(),
  level: RegionLevelSchema,
  name: z.string(),
  subtitle: z.string().nullish(),
  countryCode: z.string().nullish(),
  eventCount: z.number(),
  path: z.string(),
  /** Set when exactly one in-person class sits under this place: the row opens it directly. */
  singleEventPath: z.string().optional(),
})
export type RegionListItem = z.infer<typeof RegionListItemSchema>

// One derived view-model for every region level. `subregions` lists child regions
// with any located events. `events` holds this region's own *located* events (those
// under no child — a leaf's whole list), and `onlineEvents` rolls up every placeless
// online event under it. `bounds` frames the map for all levels (online events never
// contribute). `center` is the derived point a venue uses when it has no
// bounds. `countryCode` is set only for countries.
export const RegionSchema = z.object({
  id: z.number(),
  slug: z.string(),
  name: z.string(),
  level: RegionLevelSchema,
  subtitle: z.string().nullish(),
  countryCode: z.string().nullish(),
  eventCount: z.number(),
  bounds: BoundsSchema.nullable(),
  /** The outline the camera fits: a country's, or a state's with no located class (`getRegion`). */
  shape: RegionShapeSchema.nullish(),
  center: PositionSchema.nullable(),
  /** What this page's place search narrows to: its own box, a venue's city's. `searchAreaOf`. */
  searchArea: SearchAreaSchema.nullish(),
  path: z.string(),
  parentPath: z.string().nullish(),
  // Absolute canonical URL for the page's <link rel="canonical">, copied off the tree node, so
  // it names the locale that tree was read in (#694).
  webUrl: z.string().nullish(),
  subregions: z.array(RegionListItemSchema),
  /**
   * Set when this place holds exactly one in-person class and nothing else: opening the place
   * opens that class, unless a filter is answered. Derived beside the rows' own `singleEventPath`, so the
   * row shortcut and the page redirect cannot read the list differently.
   */
  singleEventPath: z.string().optional(),
  // This region's own located events (those under no child — a leaf's whole list).
  // Never online — those live in `onlineEvents`. The two sets are disjoint.
  events: z.array(EventSlimSchema),
  // Placeless online events under this region's subtree, rolled up onto every level.
  onlineEvents: z.array(EventSlimSchema),
})
export type Region = z.infer<typeof RegionSchema>
