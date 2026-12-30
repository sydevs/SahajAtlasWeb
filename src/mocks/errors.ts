import type { ErrorKind } from '@/lib/report'

import { atlasError } from '@/lib/report'

// One representative throw per failure kind (issue #89) — the REAL values, so a story exercises
// `classifyError` rather than asserting a kind it was handed. Shared by the app-level (Fallbacks)
// and drawer (Views) error stories so the two cannot drift, and by `report.test.ts`. Typed
// `Record<ErrorKind, unknown>`, so adding a kind fails the build here until it has a fixture.

/** A `PayloadSDKError` as a fallback sees it: an Error carrying an HTTP status. */
export const sdkError = (status: number, message = 'Request failed') =>
  Object.assign(new Error(message), { status })

export const mockErrors: Record<ErrorKind, unknown> = {
  // In the app this is a fetch TypeError ("Failed to fetch", Chrome's wording) raised while
  // `navigator.onLine` is false. Tagged here rather than thrown raw, so the story does not
  // classify differently depending on whether the machine rendering it is online: an ambiguous
  // network failure is `server`, and only the browser's own verdict makes it `offline`.
  offline: atlasError('offline', 'Failed to fetch'),
  // The undefined-body path `validateSDKResponse` guards (payloadcms/payload#14495).
  server: atlasError('server', 'SahajCloud request returned no data: /events/geojson'),
  // A hand-typed or dead region URL.
  'not-found': atlasError('not-found', 'Region not found: atlantis'),
  // An embed whose API key SahajCloud rejects.
  config: sdkError(401, 'Unauthorized'),
  // Anything unrecognized — the catch-all that offers both a retry and a report. A zod
  // parse failure lands here too, which is why the fixture IS one: `contract` used to be
  // its own kind, and collapsing it means the shape that once had a bespoke row must go
  // on classifying (and rendering) as the catch-all.
  unknown: Object.assign(new Error('Invalid input'), {
    name: 'ZodError',
    issues: [{ code: 'invalid_type', expected: 'number', path: ['events', 0, 'id'] }],
  }),
}

export const mockErrorKinds = Object.keys(mockErrors) as ErrorKind[]

/**
 * A not-found fixture per ENTITY, so a view story reproduces the failure it actually reaches
 * rather than a generic stand-in. `mockErrors['not-found']` is region-flavoured, which is wrong
 * for the views whose dead link is an event.
 *
 * Per entity, not per throw site: `views/shared.tsx` also throws not-found from `useEventFromPath`
 * when a hand-typed `/register` sits over a region, but that reaches the boundary as the same
 * kind, at the same path, and renders the same screen. What differs is the two paths through
 * `classifyError` — our own tag vs. an HTTP status — and `report.test.ts` covers both.
 */
export const mockNotFound = {
  /** `fetch.ts` — a slug the region tree does not carry. RegionView, OnlineView. */
  region: atlasError('not-found', 'Region not found: atlantis'),
  /** SahajCloud answers 404 and `classifyError` reads the status — the only not-found
   *  fixture exercising the status path rather than our own tag. EventView,
   *  RegistrationView. */
  event: sdkError(404, 'Not Found'),
}
