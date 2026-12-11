import type {
  Event as CmsEvent,
  Region as SahajCloudRegion,
  Image as SahajCloudImage,
  TranslationSummary as SahajCloudTranslationSummary,
} from '@/types/payload/payload-types'
import type { PartialZodShape } from './zod-shape'

import z from 'zod'

import { RegionLevelSchema, RegionRefSchema } from './region-ref'

type SahajCloudAddress = NonNullable<CmsEvent['address']>
type SahajCloudSchedule = NonNullable<CmsEvent['schedule']>
type SahajCloudRecurrence = NonNullable<SahajCloudSchedule['recurrenceType']>
type SahajCloudMonthlyMode = NonNullable<SahajCloudSchedule['monthlyMode']>
type SahajCloudWeekNumber = NonNullable<SahajCloudSchedule['weekNumber']>
type SahajCloudEndingType = NonNullable<SahajCloudSchedule['endingType']>
type SahajCloudWeekday = NonNullable<SahajCloudSchedule['weekdays']>[number]
type SahajCloudWeekdayOfMonth = NonNullable<SahajCloudSchedule['weekdayOfMonth']>

// Every enum here is in `z.enum`'s object form so `satisfies Record<Theirs, Theirs>` can hold
// its members to the synced union in both directions (`docs/rules/data-layer.md`).
export const EventTypeSchema = z.enum({
  offline: 'offline',
  online: 'online',
} satisfies Record<CmsEvent['eventType'], CmsEvent['eventType']>)
export type EventType = z.infer<typeof EventTypeSchema>

// SahajCloud recurrence basis. Occurrence *instants* are pre-computed server-side
// into `upcomingDates` (exclusions applied). The structured pattern fields below
// drive the derived event type, the recurrence label, and the calendar grid.
export const RecurrenceTypeSchema = z.enum({
  DAILY: 'DAILY',
  WEEKLY: 'WEEKLY',
  MONTHLY: 'MONTHLY',
} satisfies Record<SahajCloudRecurrence, SahajCloudRecurrence>)
export type RecurrenceType = z.infer<typeof RecurrenceTypeSchema>

// Two schedule fields carry this union, and they are separate SahajCloud option lists. Each
// `Record` keys from one and values to the other, so a member added to EITHER is a missing key
// and one dropped from either is an unassignable value. One `Record` alone leaves the other
// field free to gain a member in silence.
export const WeekdaySchema = z.enum({
  MO: 'MO',
  TU: 'TU',
  WE: 'WE',
  TH: 'TH',
  FR: 'FR',
  SA: 'SA',
  SU: 'SU',
} satisfies Record<SahajCloudWeekday, SahajCloudWeekdayOfMonth> &
  Record<SahajCloudWeekdayOfMonth, SahajCloudWeekday>)
export type Weekday = z.infer<typeof WeekdaySchema>

// A recurring event's skipped window (holiday/seasonal break). `endDate` is
// nullish — a single skipped occurrence stores only `startDate`.
export const ScheduleExclusionSchema = z.object({
  startDate: z.coerce.date(),
  endDate: z.coerce.date().nullish(),
} satisfies PartialZodShape<NonNullable<SahajCloudSchedule['exclusions']>[number]>)
export type ScheduleExclusion = z.infer<typeof ScheduleExclusionSchema>

// Offline event location (`event.address` group). All fields are nullable. The
// geojson geometry comes from latitude/longitude when present.
export const EventAddressSchema = z.object({
  mapboxId: z.string().nullish(),
  // The building's own name. A list row leads with it in place of the street.
  venueName: z.string().nullish(),
  street: z.string().nullish(),
  room: z.string().nullish(),
  postCode: z.string().nullish(),
  country: z.string().nullish(), // ISO 3166-1 alpha-2
  region: z.string().nullish(), // ISO 3166-2 subdivision
  city: z.string().nullish(),
  latitude: z.number().nullish(),
  longitude: z.number().nullish(),
} satisfies PartialZodShape<SahajCloudAddress>)
export type EventAddress = z.infer<typeof EventAddressSchema>

const MonthlyModeSchema = z.enum({
  date: 'date',
  weekday: 'weekday',
} satisfies Record<SahajCloudMonthlyMode, SahajCloudMonthlyMode>)

const WeekNumberSchema = z.enum({
  '1': '1',
  '2': '2',
  '3': '3',
  '4': '4',
  '-1': '-1',
} satisfies Record<SahajCloudWeekNumber, SahajCloudWeekNumber>)

const EndingTypeSchema = z.enum({
  count: 'count',
  until: 'until',
} satisfies Record<SahajCloudEndingType, SahajCloudEndingType>)

// `event.schedule` group. `upcomingDates` is a virtual field of ISO date strings
// pre-computed by SahajCloud. `upcomingDates[0]` is the next occurrence.
// NB: the CMS form leaves stale values in sub-fields its discriminators no longer
// select (e.g. `count` populated while `endingType` is 'until', or monthly fields
// on a weekly event) — consumers must only read the fields the discriminators
// (`recurrenceType` / `monthlyMode` / `endingType`) make meaningful.
export const EventScheduleSchema = z.object({
  firstDate: z.coerce.date(),
  // IANA tz of firstDate. The collection type marks it required, but the feed
  // returns null for events with no stored timezone — consumers fall back to UTC.
  firstDate_tz: z.string().nullish(),
  endTime: z.string().nullish(), // "HH:MM", same day
  recurrenceType: RecurrenceTypeSchema.nullish(),
  interval: z.number().nullish(), // repeat every N days/weeks/months
  weekdays: z.array(WeekdaySchema).nullish(), // WEEKLY only. Multi-day is authorable
  monthlyMode: MonthlyModeSchema.nullish(),
  monthDay: z.number().nullish(), // MONTHLY 'date' mode: day of month (1-31)
  weekNumber: WeekNumberSchema.nullish(), // MONTHLY 'weekday' mode
  weekdayOfMonth: WeekdaySchema.nullish(), // MONTHLY 'weekday' mode
  endingType: EndingTypeSchema.nullish(), // set = limited-run course
  count: z.number().nullish(), // 'count' ending: total sessions
  untilDate: z.coerce.date().nullish(), // 'until' ending: last possible date
  exclusions: z.array(ScheduleExclusionSchema).nullish(),
  upcomingDates: z.array(z.coerce.date()).nullish(),
  icalRule: z.string().nullish(),
} satisfies PartialZodShape<SahajCloudSchedule>)
export type EventSchedule = z.infer<typeof EventScheduleSchema>

// SahajCloud sends an inactive listing an all-null group, and `z.coerce.date()` reads its null
// `firstDate` as 1970-01-01. A group with no first date is no schedule at all.
export const OptionalScheduleSchema = z.preprocess(
  (value) =>
    value && typeof value === 'object' && (value as { firstDate?: unknown }).firstDate == null
      ? null
      : value,
  EventScheduleSchema.nullish(),
)

// Populated `images` upload (the SahajCloud `Image` collection). `url` is a
// virtual field derived from `filename` (which `getEvent` selects). It is nullish,
// so a single file-less image cannot fail the whole event read. Consumers skip
// images without a url (mirrors the `SafeUrlSchema` / `firstDate_tz` tolerance).
// `width` and `height` are the stored file's, so the gallery can reserve each tile's box.
export const EventImageSchema = z.object({
  url: z.string().nullish(),
  alt: z.string().nullish(),
  width: z.number().nullish(),
  height: z.number().nullish(),
} satisfies PartialZodShape<SahajCloudImage>)
export type EventImage = z.infer<typeof EventImageSchema>

// The registration questions a manager can enable per event — SahajCloud's
// EVENT_REGISTRATION_QUESTIONS contract. The key set is DERIVED from the synced CMS
// types (`pnpm types:cms`) rather than hardcoded, so it cannot drift from the backend.
export type RegistrationQuestionName = keyof NonNullable<CmsEvent['registrationQuestions']>

// `event.registrationQuestions` — each enabled boolean adds a question to the form.
// `satisfies Record<RegistrationQuestionName, …>` pins these keys to the CMS field: a
// `types:cms` resync that adds or drops a question fails the build here until the
// schema (and the form) are updated to match.
//
// ⚠ **The guard only fires once `pnpm types:cms` has been RUN** — the `contractStep`
// in `.claude/workflow.json`. `src/types/payload/` is a checked-in copy, so between
// resyncs this compares the schema against a snapshot of its own past agreement, and
// zod strips an unknown key silently when it is wrong (#191).
export const RegistrationQuestionsSchema = z.object({
  experience: z.boolean().nullish(),
  referral: z.boolean().nullish(),
  aspirations: z.boolean().nullish(),
  questions: z.boolean().nullish(),
} satisfies Record<RegistrationQuestionName, z.ZodTypeAny>)
export type RegistrationQuestions = z.infer<typeof RegistrationQuestionsSchema>

// Runtime list + enum of the same names — types erase, so the registration-payload
// validator and the form's enabled-question loop need real values. Derived from the
// schema shape above, which the `satisfies` keeps in step with the CMS contract, so
// this stays exhaustive without a second hand-maintained list.
export const REGISTRATION_QUESTION_NAMES = Object.keys(RegistrationQuestionsSchema.shape) as [
  RegistrationQuestionName,
  ...RegistrationQuestionName[],
]

export const RegistrationQuestionNameSchema = z.enum(REGISTRATION_QUESTION_NAMES)

// Lexical richText document (`event.description`). Validated structurally. The
// minimal serializer in src/lib/shape/lexical.ts renders and flattens it.
export const LexicalDocumentSchema = z
  .object({ root: z.object({ children: z.array(z.unknown()) }).passthrough() })
  .passthrough()
export type LexicalDocument = z.infer<typeof LexicalDocumentSchema>

// CMS-authored URLs that get rendered into an `<a href>` (our Link atom, outside
// the DOMPurify path). Reject non-http(s) schemes so a `javascript:`/`data:`
// value cannot reach an href. Drop the offending value rather than failing the
// whole event read.
//
// Naming Zod's own http(s) pattern also demands the `//`, so `http:example.org` and
// `https:/classes` — a path relative to the host page, which `new URL` parses happily —
// drop to null instead of rendering as a link nobody can open.
const SafeUrlSchema = z.url({ protocol: z.regexes.httpProtocol }).nullish().catch(null)

// Deliberately not an enum: a live-preview proposal for a NEW event carries no stage
// (#163), and SahajCloud can add one, so a strict enum would fail the whole event read
// and blank the page over a value the widget only ever compares against one literal.
const VerificationStageSchema = z.string().nullish().catch(null)

// The tolerant parse above means the type-checker cannot see the one value the badge and
// both rankings turn on, so pin it to the synced CMS union instead — the same guard
// `RegistrationQuestionsSchema` carries, for the same reason (#191). A rename upstream
// fails `pnpm types:cms` here rather than switching the feature off in silence, which no
// spec could catch: every one of them supplies this literal itself.
export const UNVERIFIED_STAGE = 'unverified' satisfies NonNullable<CmsEvent['verificationStage']>

// Raw event as it appears in a geojson feature's `properties`. The feed is fetched and cached
// per locale (`['geojson', locale]`), because `title` and the address text come back in the
// request's locale. Map points and list items build from this directly (see `EventSlimSchema`).
export const FeedEventSchema = z.object({
  id: z.number(),
  // Tolerant: one event with a null title degrades to a blank card (coalesced in `toSlim`)
  // rather than failing the whole read.
  title: z.string().nullish(),
  eventType: EventTypeSchema,
  languages: z.array(z.string()),
  // An inactive listing (CMS requires contact info on it). In the feed so cards resolve the
  // same inactive state as the panel.
  inactive: z.boolean().nullish(),
  address: EventAddressSchema.nullish(),
  schedule: OptionalScheduleSchema,
  region: RegionRefSchema,
  // Denormalized "at capacity" flag (SahajCloud#601) — a boolean, never a raw
  // count, so cards resolve the same Full state as the panel. Nullish: the CMS
  // migration backfills `DEFAULT false` and rows only recompute on a
  // registration change or capacity edit, so absent/false both mean not-full.
  registrationsFull: z.boolean().nullish(),
  // In the feed so the recommended score and the region partition can rank an
  // unverified listing down. It is never rendered off a feed event — the badge is
  // the event page's alone.
  verificationStage: VerificationStageSchema,
  // Server-computed canonical route (region chain + `/<id>`). The list/map
  // navigate to it directly.
  webPath: z.string().nullish(),
} satisfies PartialZodShape<CmsEvent>)
export type FeedEvent = z.infer<typeof FeedEventSchema>

/**
 * One region a class sits under, as the region tree names it. Built client-side from the wholesale
 * tree, never read from SahajCloud: it names a class's state and country, and tells a place's page
 * which of them it already says.
 *
 * It restates `RegionNodeSchema`'s four fields rather than picking from it: `event.ts` may not
 * import `region.ts` (`region-ref.ts` says why), and a `.pick` there reads the schema as
 * `undefined` at module init. The pin below is what holds the names to the tree's own instead.
 */
export const PlaceAncestorSchema = z.object({
  id: z.number(),
  level: RegionLevelSchema,
  name: z.string().nullish(),
  isoCode: z.string().nullish(),
} satisfies PartialZodShape<SahajCloudRegion>)
export type PlaceAncestor = z.infer<typeof PlaceAncestorSchema>

// Derived list/map view-model: a feed event plus its route and (when sorting by
// proximity) the distance from the search point in kilometres.
export const EventSlimSchema = FeedEventSchema.extend({
  title: z.string(),
  path: z.string(),
  distance: z.number().optional(),
  // The class's region and every region above it, nearest first.
  ancestry: z.array(PlaceAncestorSchema).optional(),
})
export type EventSlim = z.infer<typeof EventSlimSchema>

const RegistrationModeSchema = z.enum({
  'sahaj-atlas': 'sahaj-atlas',
  external: 'external',
} satisfies Record<CmsEvent['registrationMode'], CmsEvent['registrationMode']>)

/**
 * Which language each piece of a class's copy came back in, for the locale it was read in, and
 * whether the class is offered in that locale at all. Keyed by field path (`title`,
 * `description`, `address.venueName`, …), ready for a `lang` attribute: undefined where the
 * field has no value.
 */
export const TranslationSummarySchema = z.object({
  offered: z.boolean(),
  languages: z.record(
    z.string(),
    z
      .string()
      .nullable()
      .transform((language) => language ?? undefined),
  ),
} satisfies PartialZodShape<SahajCloudTranslationSummary>)
export type TranslationSummary = z.infer<typeof TranslationSummarySchema>

// Raw full event document from `GET /api/events/:id`.
// No `onlineUrl` here: joining details are delivered CMS-side after registration,
// so Atlas never selects or renders a join link (issue #52).
export const EventDocSchema = z.object({
  id: z.number(),
  // The auto-title stands in for a class with no title of its own. A live-preview proposal for
  // a new online class has nothing to name it after yet, and reads null: a blank heading.
  title: z.string().catch(''),
  eventType: EventTypeSchema,
  languages: z.array(z.string()),
  inactive: z.boolean().nullish(),
  address: EventAddressSchema.nullish(),
  schedule: OptionalScheduleSchema,
  description: LexicalDocumentSchema.nullish(),
  images: z.array(EventImageSchema).default([]),
  contactPhone: z.string().nullish(),
  contactName: z.string().nullish(),
  // The host's own site, surfaced as a secondary action. Runs through
  // SafeUrlSchema like the other CMS-authored hrefs — a `javascript:`/`data:`
  // value is dropped rather than failing the whole event read.
  website: SafeUrlSchema,
  registrationMode: RegistrationModeSchema,
  externalRegistrationUrl: SafeUrlSchema,
  registrationLimit: z.number().nullish(),
  // See FeedEventSchema — the widget's only capacity signal (the raw
  // count stays server-side).
  registrationsFull: z.boolean().nullish(),
  registrationQuestions: RegistrationQuestionsSchema.nullish(),
  // Whether registrants are offered a mailing list. Only `getEventDoc` reads it.
  offersMailingList: z.boolean().nullish(),
  // Nullish, unlike the feed's, because a live-preview proposal for a NEW event has no
  // region until a manager accepts it — SahajCloud resolves one from the submission row at
  // that moment (`applyReview`), so the merged `previewEvent` it posts carries none (#163).
  // Every fetched event still has one. Read it optionally.
  region: RegionRefSchema.nullish(),
  verificationStage: VerificationStageSchema,
  webPath: z.string().nullish(),
  webUrl: SafeUrlSchema,
  // The class's subscribable calendar address. `SafeUrlSchema` like the other
  // hrefs — `lib/ics.ts` swaps the scheme to `webcal:` to build the subscribe
  // rows, so a non-http value dropping to null costs those rows and not the
  // whole event read. Absent for an unpublished class, and on every list read.
  calendarFeedUrl: SafeUrlSchema,
  // Tolerant: a summary SahajCloud reshapes costs the page its `lang` marks and the
  // not-offered note, never the class. Absent, as on a live-preview proposal, the class is
  // taken as offered.
  translation: TranslationSummarySchema.nullish().catch(null),
} satisfies PartialZodShape<CmsEvent>)
export type EventDoc = z.infer<typeof EventDocSchema>

// Derived event-detail view-model: the document plus its route, and the regions above it once the
// region tree is at hand.
export const EventSchema = EventDocSchema.extend({
  path: z.string(),
  ancestry: z.array(PlaceAncestorSchema).optional(),
})
export type Event = z.infer<typeof EventSchema>
