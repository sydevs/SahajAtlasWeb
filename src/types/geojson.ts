import type {
  EventFeature,
  EventFeatureCollection,
  GeoJsonPoint,
} from '@/types/payload/response-types'
import type { PartialZodShape } from './zod-shape'

import z from 'zod'

import { FeedEventSchema } from './event'

// `GET /api/events/geojson` — a FeatureCollection whose feature `properties` is the
// selected event document, in the request's locale. Geometry is null for online events or when coordinates were not selected.
// Pagination foreign members are ignored.
export const GeoFeatureSchema = z.object({
  type: z.literal('Feature'),
  id: z.number().optional(),
  geometry: z
    .object({
      type: z.literal('Point'),
      coordinates: z.tuple([z.number(), z.number()]),
    } satisfies PartialZodShape<GeoJsonPoint>)
    .nullable(),
  properties: FeedEventSchema,
} satisfies PartialZodShape<EventFeature>)
export type GeoFeature = z.infer<typeof GeoFeatureSchema>

// Never `.parse`d — re-parsing the merged collection would run the app's largest zod pass twice
// (docs/rules/data-layer.md). The declaration stays because `satisfies` pins the container's shape
// to the synced types, which is a check nothing else makes.
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- read by `z.infer` below only
const GeojsonSchema = z.object({
  type: z.literal('FeatureCollection'),
  features: z.array(GeoFeatureSchema),
} satisfies PartialZodShape<EventFeatureCollection>)

export type Geojson = z.infer<typeof GeojsonSchema>
