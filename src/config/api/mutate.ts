import type { EventRegistrationErrorCode } from '@/types/payload/response-types'
import type { ClientEmbedMetadata, ClientNominatedPages } from '@/types/payload/payload-types'
import type { EmbedFingerprint } from '@/loader/detect'
import type { MountParts } from '@/lib/mount'
import type { ReportContext, ReportPayload } from '@/lib/report'
import type { Registration } from '@/types'

import z from 'zod'

import { activeLocale, requestJson } from './client'

/**
 * This is the one public intake. Registrations, issue reports, mailing-list opt-ins and event
 * proposals are all rows on it, told apart by `type`. See sydevs/SahajCloud#695 and #800.
 */
const USER_SUBMISSIONS_PATH = '/user-submissions'

/**
 * Payload's create envelope, `201 { doc, message }`. **It pins only `doc.id`, deliberately**:
 * pinning a field this code never reads would turn a CMS-side rename into a failed submission for
 * every sender, while requiring `id` — Payload's primary key, so unrenamable — is what tells a real
 * create from any other 2xx body. `uuid` is the handle, issued in the same request, so optional.
 */
const UserSubmissionResponseSchema = z.object({
  doc: z.object({ id: z.number(), uuid: z.string().optional() }),
})

export type UserSubmissionResponse = z.infer<typeof UserSubmissionResponseSchema>

/**
 * This is everything a submission carries beyond its own columns, as the collection wants it:
 * `[{ field, value }]` rather than an object.
 *
 * SahajCloud bounds the keys per `type` and refuses an unknown one with a 400 naming it. So a key
 * added here has to exist in that collection's `submissionData.ts` first.
 *
 * A blank value is dropped rather than sent. Every key is optional, and an empty answer is not one.
 */
export const submissionData = (entries: Record<string, string | undefined>) =>
  Object.entries(entries)
    .filter((entry): entry is [string, string] => Boolean(entry[1]))
    .map(([field, value]) => ({ field, value }))

/**
 * Every code SahajCloud's create path raises for a `registration` row, from three layers: the
 * write-guard plugin, which gates every client write alike (sydevs/SahajCloud#629);
 * `gateRegistration`, the 409 state refusals (SahajCloud#601) plus `event_not_found` (404), which
 * the synced union omits though the same hook throws it; and `prepareUserSubmission`, which
 * re-raises the content codes for an answer carrying a link.
 *
 * Deliberately NOT validated: an unknown code is a copy problem, and takes the form's generic
 * sentence — as do `submission_data_invalid`, `submission_type_mismatch`, `proposed_field_invalid`
 * and `feedback_closed`, which no registration this widget sends can earn.
 */
export type RegistrationErrorCode =
  EventRegistrationErrorCode | UserSubmissionErrorCode | 'event_not_found'

export class RegistrationRefusedError extends Error {
  readonly code: RegistrationErrorCode
  /** The input SahajCloud named as the cause, for a per-field check. See `RefusalBodySchema`. */
  readonly field?: string

  constructor(code: RegistrationErrorCode, message: string, field?: string) {
    super(message)
    this.name = 'RegistrationRefusedError'
    this.code = code
    this.field = field
  }
}

/**
 * Duck-types the `PayloadSDKError` body rather than checking `instanceof`. ⚠ **The code sits in
 * one of two places and this schema accepts both** — Payload's `formatErrors` nests it under
 * `data`, and the flat `errors[].code` is what the hand-written register endpoint built before
 * SahajCloud#800 deleted it. Dropping either silently stops recognizing a class of refusal.
 */
const RefusalBodySchema = z.object({
  errors: z
    .array(
      z.object({
        message: z.string().optional(),
        code: z.string().optional(),
        // `data.field` names the input a per-field check refused — `senderEmail`, or the
        // `submissionData` key whose answer carried a link; a refusal about the request itself
        // carries none. Only the nested position is read: `APIError` puts `field` beside the code.
        // `.catch`: a malformed `field` must cost only the field, never the code beside it.
        data: z
          .object({ code: z.string().optional(), field: z.string().optional().catch(undefined) })
          .optional(),
      }),
    )
    .nonempty(),
})

/** This returns the code from one error entry, from whichever of the two positions carries it. */
const entryCode = (entry: { code?: string; data?: { code?: string } }) =>
  entry.code ?? entry.data?.code

/**
 * Re-casts a thrown SDK error as the caller's own refusal class where the body carries a `code`.
 * Any other failure — a network error, a 404, a validation error — passes through untouched.
 *
 * One helper for both mutations: every coded refusal SahajCloud sends has this body shape, and a
 * per-endpoint near-copy would leave the next one inheriting whichever spelling it landed beside.
 */
const asRefusal = <Code extends string>(
  error: unknown,
  refused: (code: Code, message: string, field?: string) => Error,
  fallbackMessage: string,
): unknown => {
  const parsed = RefusalBodySchema.safeParse(error)
  const refusal = parsed.success ? parsed.data.errors.find(entryCode) : undefined
  const code = refusal && entryCode(refusal)

  if (!code) return error

  return refused(
    code as Code,
    refusal.message ?? (error instanceof Error ? error.message : fallbackMessage),
    refusal.data?.field,
  )
}

/**
 * This is the header every client-originated write carries its solved Turnstile token in.
 *
 * This uses a header, not a body field, with the same name on every endpoint.
 * The write-guard that reads it is a plugin sitting above the handlers, so it cannot know one endpoint's body shape from another's.
 * #171 moves the report form onto the same header.
 */
const TURNSTILE_HEADER = 'x-turnstile-token'

/**
 * ⚠ **The refusal is synchronous, and that is what makes this usable.** `gateRegistration` runs as
 * a `beforeValidate`, so a full, ended, closed or external event is refused by the request that
 * tried to register, and a resolved promise means a real row. ⚠ **The confirmation EMAIL is not**:
 * it is a delivery job, so word the copy as receipt (`registration.form.followup`), never arrival.
 */
const createRegistration = async (
  eventId: number,
  data: Registration,
  turnstileToken: string,
): Promise<UserSubmissionResponse> => {
  // Only the REQUEST is guarded here.
  // A `.parse()` call inside this try would hand `asRefusal` a `ZodError`, and schema drift
  // would then read as a server refusal. zod 3's `ZodError.errors` was `RefusalBodySchema`'s
  // shape exactly; zod 4 renamed it `issues`, so that collision closed by luck, not by design.
  let response: unknown

  try {
    // `request` throws a `PayloadSDKError` on a non-2xx response.
    // So a failed registration still rejects to the caller.
    response = await requestJson({
      method: 'POST',
      path: USER_SUBMISSIONS_PATH,
      // `sdk.request` merges these headers over its `baseInit` headers.
      // `interceptFetch` then adds auth and the locale on top.
      // So the token rides alongside them, and replaces nothing. See `applyRequestContext`.
      init: { headers: { [TURNSTILE_HEADER]: turnstileToken } },
      json: {
        type: 'registration',
        event: eventId,
        startingAt: data.startingAt.toISOString(),
        // The collection's own column for who sent this. It is what the confirmation goes to,
        // and what the sender's history across all four intakes is keyed on.
        senderEmail: data.email,
        submissionData: submissionData({
          // The answers go FIRST, so our own keys are written last and a question the CMS
          // names `name` or `locale` cannot replace them — the same ordering `sendReport` relies
          // on. Today's four question names do not collide, so this is the guard, not a fix.
          ...data.questions,
          name: data.name,
          // The registrant's language, so the confirmation and its reminders arrive in it rather
          // than SahajCloud's own default English. The same resolved language the request's
          // `locale` param carries. SahajCloud REJECTS an unknown code rather than defaulting, so
          // this must stay a subset of its LOCALES — all ten widget languages since SahajCloud#578.
          locale: activeLocale(),
          // The pair SahajCloud's `spawnSubscribeFromRegistration` reads to open a linked
          // `subscribe` row. An unticked box sends nothing, which SahajCloud reads as no.
          subscribe: data.subscribe ? 'yes' : undefined,
        }),
      },
    })
  } catch (error) {
    throw asRefusal<RegistrationErrorCode>(
      error,
      (code, message, field) => new RegistrationRefusedError(code, message, field),
      'Registration refused',
    )
  }

  return UserSubmissionResponseSchema.parse(response)
}

/**
 * The codes ANY user submission can be refused with: the write-guard plugin above the collection
 * raises every one, so `RegistrationErrorCode` folds in all six.
 *
 * Mirrors `AntiSpamCode` in SahajCloud's `src/lib/antiSpam/antiSpamGuard.ts`, the real definition.
 * `pnpm types:cms` syncs `responseTypes.ts` and the generated `Config`, neither of which holds it.
 *
 * `invalid_email` is belt-and-braces — the widget validates with zod, but the guard checks
 * `senderEmail` itself. `content_unscannable` (sydevs/SahajCloud#948) needs a `proposed` patch so
 * only `sendEventSubmission` earns it, and neither it nor `captcha_unavailable` is fixable by
 * editing a field, so both take the generic send-failed copy.
 */
export type UserSubmissionErrorCode =
  | 'captcha_failed'
  | 'captcha_unavailable'
  | 'invalid_email'
  | 'disposable_email'
  | 'urls_not_allowed'
  | 'content_unscannable'

/**
 * A user submission SahajCloud refused for a reason the write-guard named, so the caller can
 * render its own localized copy instead of the guard's English prose. The report path throws this;
 * the registration path throws `RegistrationRefusedError`, whose gate adds five codes of its own.
 * It arrives as a 403 for `captcha_failed`, a 400 for the email and URL checks, or a 500 for
 * `captcha_unavailable`, and the code always sits at `errors[].data.code`.
 * It carries no `field`, unlike `RegistrationRefusedError`: the report form says a refusal in one
 * form-level alert, because its own fields are operator-authored and announce per keystroke
 * (#102), so there is no field to put a sentence on.
 */
export class UserSubmissionError extends Error {
  readonly code: UserSubmissionErrorCode

  constructor(code: UserSubmissionErrorCode, message: string) {
    super(message)
    this.name = 'UserSubmissionError'
    this.code = code
  }
}

/**
 * The copy key for a refusal, from a form's own map, or `fallback` for anything the map does not
 * name. Takes the thrown error, or a bare code (a story's seeded refusal).
 *
 * `code` is a cast over a `z.string()`, so at runtime it is whatever the response body said. This
 * uses `hasOwnProperty`, not a bare index or `in`: a code of `constructor` or `toString` would
 * walk the prototype chain and hand `t()` a truthy non-string. `isErrorKind` in lib/report.ts uses
 * the same spelling.
 */
export const refusalCopyKey = <Code extends string, Key, Fallback>(
  refusal: unknown,
  keys: Record<Code, Key>,
  fallback: Fallback,
): Key | Fallback => {
  const code =
    refusal instanceof UserSubmissionError || refusal instanceof RegistrationRefusedError
      ? refusal.code
      : refusal

  return typeof code === 'string' && Object.prototype.hasOwnProperty.call(keys, code)
    ? keys[code as Code]
    : fallback
}

/** This is the caller's label for this channel. It becomes the email's subject line. */
const REPORT_SUBJECT = 'Issue report'

/**
 * The collection's own bound on one `submissionData` value. An over-long value 400s THE WHOLE
 * SUBMISSION as a codeless `ValidationError`, so the sender gets the generic failure and loses
 * everything they typed.
 *
 * So both forms stop the viewer AT this figure rather than truncating prose they wrote. Truncation
 * is for the values this code builds — above all `userAgent`, the one piece of foreign input in
 * the report's context, where a truncated string still identifies the browser.
 *
 * `DEFAULT_MAX_VALUE_LENGTH` in SahajCloud's `src/collections/UserSubmissions/submissionData.ts`,
 * which allows `message` and `error` 5000; both stay lower, bounded at the control and at 500.
 */
export const USER_SUBMISSION_VALUE_MAX = 2000

/**
 * The keys the collection bounds ABOVE `USER_SUBMISSION_VALUE_MAX` — `VALUE_MAX_LENGTHS` in
 * SahajCloud's `src/collections/UserSubmissions/submissionData.ts`.
 *
 * ⚠ **The bound is keyed on the KEY, never on the control that collected the value.** A field
 * named outside this map takes the default, so a form offering more prose loses the submission.
 */
const RAISED_VALUE_MAX: Readonly<Record<string, number>> = {
  message: 5000,
  note: 5000,
  error: 5000,
}

/** The collection's bound on the value under `key`. */
export const userSubmissionValueMax = (key: string): number =>
  RAISED_VALUE_MAX[key] ?? USER_SUBMISSION_VALUE_MAX

const clamp = (value: string, max: number) => value.slice(0, max)

/**
 * The context a submission carries as `submissionData` pairs, each clamped to the collection's
 * bound. Our field is `pageUrl` and the collection's is `hostUrl`, for the same value: the host
 * page as origin plus path, which `buildReportContext` has already stripped of its query and
 * fragment, since a host's own URL can carry a reset token.
 *
 * `context.client` is deliberately NOT sent. The collection derives the client from the
 * authenticated API key, so our cached copy would be a second, forgeable source for the row.
 */
export const contextSubmissionData = (context: ReportContext) => ({
  path: clamp(context.path, USER_SUBMISSION_VALUE_MAX),
  hostUrl: clamp(context.pageUrl, USER_SUBMISSION_VALUE_MAX),
  locale: clamp(context.locale, USER_SUBMISSION_VALUE_MAX),
  userAgent: clamp(context.userAgent, USER_SUBMISSION_VALUE_MAX),
})

/**
 * Posts one row to the user-submissions intake, with the Turnstile token on the shared header,
 * and re-casts a coded refusal as a `UserSubmissionError`.
 *
 * The parse deliberately sits OUTSIDE the try. See `createRegistration`.
 */
export const postUserSubmission = async (
  json: Record<string, unknown>,
  turnstileToken: string,
  fallbackMessage: string,
): Promise<UserSubmissionResponse> => {
  let response: unknown

  try {
    response = await requestJson({
      method: 'POST',
      path: USER_SUBMISSIONS_PATH,
      init: { headers: { [TURNSTILE_HEADER]: turnstileToken } },
      json,
    })
  } catch (error) {
    throw asRefusal<UserSubmissionErrorCode>(
      error,
      (code, message) => new UserSubmissionError(code, message),
      fallbackMessage,
    )
  }

  return UserSubmissionResponseSchema.parse(response)
}

/**
 * A viewer's issue report as a `contact` row on the shared intake (sydevs/SahajCloud#632, #695,
 * #800; issues #80, #103, #171). **The row names the AUTHORED form** the operator set on
 * `sy-atlas-config.reportIssueForm` (SahajCloud#813, issue #216): the collection refuses a
 * `contact` row naming none, and the id is read off the config, never invented here.
 */
const sendReport = async (payload: ReportPayload): Promise<UserSubmissionResponse> => {
  const { context } = payload

  const json = {
    type: 'contact',
    form: payload.form,
    // A blank optional input registers as `''`.
    // This omits it, instead of sending an empty Reply-To. The guard validates the address on anything present.
    ...(payload.senderEmail ? { senderEmail: payload.senderEmail } : {}),
    submissionData: submissionData({
      // The authored answers go FIRST, so the context below wins a name collision: an operator
      // naming a field `locale` must not replace the locale the widget is running in. Delivery
      // renders these pairs itself (SahajCloud#832), so nothing is copied under a reserved name.
      // NOT clamped — prose a person wrote, bounded at the control (`USER_SUBMISSION_VALUE_MAX`).
      ...payload.answers,
      subject: REPORT_SUBJECT,
      ...contextSubmissionData(context),
      // `buildReportContext` already caps this at 500.
      error: context.error && clamp(context.error, USER_SUBMISSION_VALUE_MAX),
    }),
  }

  // ⚠ **A 201 means ACCEPTED, not delivered.** Delivery is a job minutes later; a failed send
  // reaches SahajCloud admins as a `failed` row and the sender not at all. So the success copy
  // promises receipt (`report.sent`), and the form shows it only off a resolved promise.
  return postUserSubmission(json, payload.turnstileToken, 'Report refused')
}

/**
 * The `POST /api/clients/report` body: the loader's observation flattened onto the mount (#153), a
 * transport type, so a field added to `EmbedFingerprint` is not sent by itself. An embed adds
 * `locale`, `base`, `home` (#667), an app's map `channel`: each typed off the record SahajCloud
 * stores it on, so a renamed key upstream fails here after the next resync. `alternates` are the
 * pages the host names in other languages (#691), absent when it names none.
 */
type EmbedReportBody = EmbedFingerprint &
  MountParts & {
    alternates?: (MountParts & Pick<ClientNominatedPages[string], 'locale'>)[]
  } & (
    | (Required<Pick<ClientEmbedMetadata[string], 'locale' | 'base' | 'home'>> & {
        channel?: never
      })
    | (Required<Pick<ClientEmbedMetadata[string], 'channel'>> & {
        locale?: never
        base?: never
        home?: never
      })
  )

// `ok` is the whole receipt this schema checks. The endpoint also returns `mounts` and
// `updated: false` for a suppressed, unchanged report; neither is pinned, because pinning a field
// this code never reads would turn a harmless CMS-side rename into a "could not record this embed"
// warning on every host's console.
const EmbedReportResponseSchema = z.object({ ok: z.literal(true) })

type EmbedReportResponse = z.infer<typeof EmbedReportResponseSchema>

/**
 * What this embed looks like from the inside (sydevs/SahajCloud#633, issue #153).
 * `lib/embed-announce.ts` calls it once per page, never from a component and never through
 * React Query: a retry would rewrite a record the server already collapses. It throws on any
 * non-2xx (`403` outside the allowlist, `429` at the mount cap), which that call site logs.
 */
const reportEmbed = async (body: EmbedReportBody): Promise<EmbedReportResponse> => {
  // The body goes over the wire whole; only a page address, the mount's or a named translation's,
  // could carry anything of the host's, and `mountParts` already reduces each.
  const response = await requestJson({ method: 'POST', path: '/clients/report', json: body })

  return EmbedReportResponseSchema.parse(response)
}

export default {
  createRegistration,
  sendReport,
  reportEmbed,
}
