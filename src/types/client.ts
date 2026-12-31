import type { Client as SahajCloudClient } from '@/types/payload/payload-types'
import type { PartialZodShape } from './zod-shape'

import z from 'zod'

import { RegionRefSchema } from './region-ref'

// `GET /api/clients/me` — the SahajCloud service document that bootstraps the widget's theme colors
// and home region. `region` resolves to a RegionRef at depth=1, `allowedDomains` is newline-separated.
//
// ⚠ **`locale` is deliberately absent.** SahajCloud still has the field; the language follows the
// PAGE (`<html lang>`), not a record-level setting that says it once for every page a client embeds
// on. Removing it from the schema as well as the `select` is what stops it quietly coming back.
//
// `legacyConfig` is gone (#153): a hand-maintained `routing_type`/`embed_type` beside what the
// widget now *observes* is a second, contradictory source, and the legacy values are wrong in the
// field — `sahajayoga.at` is recorded as `script` while serving an iframe. Hence `loader/detect.ts`.
export const ClientSchema = z.object({
  id: z.number(),
  // `website` or `app`. A plain string, so a kind this build has never heard of does not fail the
  // read the whole widget waits on; `APP_CLIENT_TYPE` pins the one value it is compared against.
  type: z.string().nullish(),
  // The public name of the service, which `EventMetadata` names as the JSON-LD organizer.
  // SahajCloud leaves it empty to mean "use the site's domain", so empty is an answer and the
  // organizer is omitted. `label` is the internal name and is deliberately not read.
  title: z.string().nullish(),
  color1: z.string().nullish(),
  color2: z.string().nullish(),
  color3: z.string().nullish(),
  allowedDomains: z.string().nullish(),
  clientId: z.string().nullish(),
  // A bare id is a region SahajCloud could not resolve, which every reader treats as none.
  region: z.union([RegionRefSchema, z.number().transform(() => null), z.null()]).optional(),
  /**
   * Canonical ownership (SahajCloud #635). The widget reads exactly one thing from it: `embed`, the
   * mount key naming the page whose URLs this client owns, which is where `routing=path` gets its
   * prefix (`mountPrefix`, `lib/shape/routing.ts`). ⚠ **Everything here is nullish on purpose,
   * including the group**: path routing degrades to query, so a missing field must not fail the read.
   */
  canonical: z
    .object({
      embed: z.string().nullish(),
    } satisfies PartialZodShape<NonNullable<SahajCloudClient['canonical']>>)
    .nullish(),
} satisfies PartialZodShape<SahajCloudClient>)
export type Client = z.infer<typeof ClientSchema>

// A rename upstream fails `pnpm types:cms` here rather than silently ending every app's report,
// which no spec could catch: each one supplies the literal itself (`UNVERIFIED_STAGE` does the same).
export const APP_CLIENT_TYPE = 'app' satisfies SahajCloudClient['type']
