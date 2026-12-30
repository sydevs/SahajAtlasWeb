import type { TranslationKey } from '@/types/i18next'
import type { EventRegistrationErrorCode } from '@/types/payload/response-types'

import {
  type Control,
  type FieldError,
  type FieldErrors,
  type UseFormRegister,
  type UseFormRegisterReturn,
  type UseFormTrigger,
  Controller,
  useController,
  useForm,
} from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { DateTime } from 'luxon'
import { Check, RotateCw } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { type ReactNode, useEffect, useId, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import { Button } from '@/components/atoms/Button'
import { Alert } from '@/components/atoms/Alert'
import { Checkbox } from '@/components/atoms/Checkbox'
import { Link } from '@/components/atoms/Link'
import { Input } from '@/components/atoms/Input'
import { Select } from '@/components/atoms/Select'
import { Textarea } from '@/components/atoms/Textarea'
import { AddToCalendar } from '@/components/molecules/AddToCalendar'
import { InputField } from '@/components/molecules/InputField'
import { INPUT_REFUSAL_KEYS } from '@/components/organisms/ReportIssueForm/refusal-copy'
import { ShareContent } from '@/components/molecules/ShareContent'
import api from '@/config/api'
import {
  type RegistrationErrorCode,
  RegistrationRefusedError,
  USER_SUBMISSION_VALUE_MAX,
} from '@/config/api/mutate'
import livePreview from '@/config/live-preview/protocol'
import { classifyError } from '@/lib/report'
import { formatDate, formatLongDate, formatRelativeDate } from '@/lib/time'
import { enabledQuestions, eventTimeZone, isOnline, splitInlineLink } from '@/lib/shape'
import { useRegistrationDraft } from '@/config/store'
import {
  type Event,
  type NameRefusal,
  RecurrenceType,
  Registration,
  RegistrationInput,
  RegistrationQuestionName,
  RegistrationSchema,
} from '@/types'
import { useEventDisplay } from '@/hooks/use-event-display'
import { useLocale } from '@/hooks/use-locale'
import { useShareUrl } from '@/hooks/use-share-url'
import { useTurnstile } from '@/hooks/use-turnstile'
import { useViewerCountry } from '@/hooks/use-viewer-country'

/**
 * Our copy for each **state** refusal SahajCloud can return (409 and `code`, SahajCloud#601); the
 * endpoint's own messages are English-only prose. A total Record over the synced union, so a
 * `pnpm types:cms` that adds or renames a code fails the build here rather than degrading to the
 * generic error. Three of the four reuse the panel's display copy, so the two cannot word it apart.
 */
const STATE_MESSAGE_KEYS: Record<EventRegistrationErrorCode, TranslationKey> = {
  external_registration: 'event.display.registration_external',
  event_ended: 'event.display.class_ended',
  registration_closed: 'event.display.registration_closed',
  event_full: 'event.display.class_full',
}

/**
 * Every code a `RegistrationRefusedError` can carry, so a caller finds a refusal's copy once. It
 * splits in two only so the half above stays total over the SYNCED union. `event_not_found` borrows
 * the sentence the fallback alert shows for a class that cannot be joined — the event left the
 * caller's view since the read — and the three input refusals the report form's own words (#259).
 */
const REFUSAL_MESSAGE_KEYS: Record<RegistrationErrorCode, TranslationKey> = {
  ...STATE_MESSAGE_KEYS,
  event_not_found: 'errors.page.unavailable',
  ...INPUT_REFUSAL_KEYS,
  captcha_failed: 'common.form_errors.captcha',
  captcha_unavailable: 'common.form_errors.captcha',
  content_unscannable: 'common.form_errors.captcha',
}

/**
 * The refusals that mean our cached event is stale, so it is refetched. The
 * rest are about the request or the visitor's input, not the event.
 */
const EVENT_REFUSALS: ReadonlySet<string> = new Set([
  ...Object.keys(STATE_MESSAGE_KEYS),
  'event_not_found',
])

// `code` is a cast over a `z.string()`, so at runtime it is whatever the
// response body said. A bare lookup walks the prototype chain, and a code of
// `constructor` would hand `t()` a function.
const hasOwn = (table: object, key: string) => Object.prototype.hasOwnProperty.call(table, key)

const refusalKey = (error: unknown): TranslationKey | undefined =>
  error instanceof RegistrationRefusedError && hasOwn(REFUSAL_MESSAGE_KEYS, error.code)
    ? REFUSAL_MESSAGE_KEYS[error.code]
    : undefined

/**
 * The sentence under the generic title, for a failure that names no refusal.
 *
 * A request that got no response at all — offline, SahajCloud unreachable, a rejected CORS
 * preflight — never reached the captcha check, so asking again would repeat the same failure.
 * Anything that did respond may have spent the token, so it keeps the "wait, then register again".
 */
const unansweredKey = (error: unknown): TranslationKey => {
  const answered = typeof (error as { status?: unknown } | null)?.status === 'number'
  const kind = answered ? undefined : classifyError(error)

  if (kind === 'offline') return 'errors.page.offline'
  if (kind === 'server') return 'errors.page.server'

  return 'common.form_errors.captcha'
}

/** A field error set from a refusal, as opposed to one the schema raised. */
const REFUSED = 'refused'

const PRIVACY_POLICY_URL = 'https://wemeditate.com/privacy'

// Left-aligned like the fields above it, at the card's own size, in the quiet grey.
const CONSENT_CLASSES = 'text-sm text-gray-11'

/**
 * The consent line under the fields. A translation marks the words that link to the privacy
 * policy as `<link>…</link>`, so each language puts the link where its own sentence needs it. A
 * translation without the mark reads as plain text, as every one did before.
 */
function ConsentNote({ text }: { text: string }) {
  const parts = splitInlineLink(text)

  if (!parts) return <p className={CONSENT_CLASSES}>{text}</p>

  return (
    <p className={CONSENT_CLASSES}>
      {parts.before}
      <Link
        data-vaul-no-drag
        external
        className="underline underline-offset-2"
        href={PRIVACY_POLICY_URL}
      >
        {parts.link}
      </Link>
      {parts.after}
    </p>
  )
}

type RefusableField = 'email' | 'name' | `questions.${RegistrationQuestionName}`

/**
 * The form field a refusal is about, when the visitor can fix it there.
 *
 * SahajCloud names the input as `field`: `senderEmail` for the address (or `email`, when the
 * sender's `users` row refused it), and the `submissionData` key for an answer that carried a link.
 * An address refusal always means the one email field, named or not.
 */
const refusedField = (
  error: unknown,
  questions: RegistrationQuestionName[],
): RefusableField | undefined => {
  if (!(error instanceof RegistrationRefusedError) || !hasOwn(INPUT_REFUSAL_KEYS, error.code))
    return undefined

  if (error.code === 'invalid_email' || error.code === 'disposable_email') return 'email'

  if (error.field === 'name') return 'name'

  const question = questions.find((name) => name === error.field)

  return question ? `questions.${question}` : undefined
}

export type RegistrationFormProps = {
  /** The class registered for: its dates, questions, zone and links all come from it. */
  event: Event
  /** The drawer footer that holds Register; `null` until it mounts, and absent it ends the form. */
  // eslint-disable-next-line no-restricted-syntax -- `null` and absent are different states, as the comment says
  registerSlot?: HTMLElement | null
  /** Called once the registration is accepted. */
  onSubmitted?: () => void
  /** Opens on the confirmation screen without a submission, for unit specs. */
  initialSubmitted?: boolean
  /** Shows this refusal as if SahajCloud had just returned it, for unit specs. */
  initialRefusal?: RegistrationRefusedError
}

/**
 * The registration form for a class the app registers people for itself: date, name and email,
 * the privacy note, then the thank-you and share screen once accepted. It owns the form state and
 * the mutation, and renders as plain content in the registration drawer's body. Where a class is
 * registered for elsewhere, the class page links out instead (`EventRegisterBar`).
 *
 * The drawer unmounts its content on close, so this remounts fresh on each
 * reopen. It needs no manual reset-on-close.
 */
export function RegistrationForm({
  event,
  onSubmitted,
  registerSlot,
  initialSubmitted = false,
  initialRefusal,
}: RegistrationFormProps) {
  const [submitted, setSubmitted] = useState(initialSubmitted)
  const { t } = useTranslation()
  const { formatLocale } = useLocale()
  const { display, surfaces } = useEventDisplay(event)
  const eventId = event.id
  const online = isOnline(event)
  const timeZone = eventTimeZone(event)
  const questions = useMemo(() => enabledQuestions(event), [event])
  // One answer for both places the confirmation puts a URL, the calendar entry and the invite
  // block, so they cannot word the same class two ways. `undefined` where there is no honest
  // link (issue #115): both then degrade, rather than carry the host page's address.
  const eventUrl = useShareUrl(event.webUrl, event.path)

  // Starting dates roll past finished occurrences like the resolver's `next` (data cached before
  // a session would preselect one that already ended), falling back to that `next` when the
  // precomputed list is empty. A course binds to its full run: the first session alone.
  const nextMillis = display.next?.toMillis()
  const { futureDates, upcomingDates } = useMemo(() => {
    const listed = event.schedule?.upcomingDates ?? []
    const ahead = listed.filter((date) => date.getTime() >= (nextMillis ?? Infinity))
    const futureDates = ahead.length === 0 && nextMillis != null ? [new Date(nextMillis)] : ahead

    return {
      futureDates,
      upcomingDates: display.kind === 'course' ? futureDates.slice(0, 1) : futureDates,
    }
  }, [event.schedule?.upcomingDates, nextMillis, display.kind])

  // The confirmation's calendar export (issue #105), from the FULL event doc, whose schedule
  // carries the exclusions and end date the trimmed feed omits. `futureDates`, so it cannot
  // anchor on a finished session; no location online, where the where line names the host's
  // town; and the minted feed address, which carries a signed token (`lib/ics.ts`).
  const calendar = event.schedule && {
    id: event.id,
    title: event.title,
    schedule: { ...event.schedule, upcomingDates: futureDates },
    location: online ? undefined : surfaces.page.where,
    url: eventUrl,
    calendarFeedUrl: event.calendarFeedUrl,
  }
  const queryClient = useQueryClient()
  // The Register bar can render outside the form, in the drawer footer, so it names its form.
  const formId = useId()
  // The viewer's region orders the share targets on the thank-you screen (resolved
  // here so ShareContent stays a pure, prop-driven molecule).
  const country = useViewerCountry()
  // In live preview, the event is a draft. Previewing must never create a
  // real registration, so this disables the submit and short-circuits
  // `mutate()`.
  const isPreview = livePreview.active

  // This restores any in-progress values for this event once, so a drawer
  // remount (for example, the md-crossing direction remount) cannot drop a
  // half-filled form.
  const [defaultValues] = useState<Partial<RegistrationInput>>(() => {
    const draft = useRegistrationDraft.getState()

    if (draft.eventId !== eventId) return {}

    const { startingAt, ...values } = draft.values as Partial<RegistrationInput>
    // A date that has since passed is no option any more, and the dropdown would show it blank
    // while still submitting it. Dropped, the next date is chosen again.
    const offered = upcomingDates.some((date) => date.toISOString() === startingAt)

    return offered ? { ...values, startingAt } : values
  })

  const {
    register,
    control,
    handleSubmit,
    setError,
    trigger,
    watch,
    formState: { errors },
    // The three generics are what keep the coercion honest: the fields hold the INPUT shape
    // (`startingAt` is the ISO string below), and only `handleSubmit` is handed a `Registration`.
  } = useForm<RegistrationInput, unknown, Registration>({
    resolver: zodResolver(RegistrationSchema),
    defaultValues,
  })

  // This persists edits to the hoisted draft, via getState() so it never re-renders.
  useEffect(() => {
    const sub = watch((values) =>
      useRegistrationDraft.getState().setDraft(eventId, values as Record<string, unknown>),
    )

    return () => sub.unsubscribe()
  }, [watch, eventId])

  // This is the challenge for this submission. Only this form needs it, so a blocked challenge
  // shows here, with a retry, rather than stopping the whole widget.
  const {
    challengeRef,
    token,
    take: takeToken,
    status: challengeStatus,
    needsClick,
    reset: resetChallenge,
    retry: retryChallenge,
  } = useTurnstile()

  // A refusal the visitor can fix in one field lands ON that field, the way a
  // schema error does: the sentence under it, `aria-invalid`, and focus moved
  // there. Editing the field re-validates it, which clears this.
  const flagRefusal = (error: unknown, focus: boolean) => {
    const field = refusedField(error, questions)
    const key = refusalKey(error)

    if (field && key) setError(field, { type: REFUSED, message: key }, { shouldFocus: focus })
  }

  useEffect(() => {
    if (initialRefusal) flagRefusal(initialRefusal, false)
    // A remount restores what was typed, so a mistyped address comes back flagged on its box, as
    // leaving the field had flagged it.
    if (defaultValues.email && refusedField(initialRefusal, questions) !== 'email') {
      void trigger('email')
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- mount-only: the story's refusal and the restored draft never change
  }, [])

  const mutation = useMutation({
    scope: { id: `registration-for-${eventId}` },
    mutationFn: ({ registration, captcha }: { registration: Registration; captcha: string }) => {
      return api.createRegistration(eventId, registration, captcha)
    },
    onSuccess: () => {
      setSubmitted(true)
      onSubmitted?.()
      useRegistrationDraft.getState().clearDraft()
    },
    onError: (error) => {
      // A Turnstile token is single-use and the server redeems it before the work it gates, so once
      // a request reaches the captcha check the token is spent whatever failed, and re-sending it
      // would be refused for the rest of this form's life. Hence a reset on EVERY failure: a 500
      // after the guard spends it too, and one that stopped earlier costs only a fresh challenge.
      resetChallenge()

      if (!(error instanceof RegistrationRefusedError)) return

      flagRefusal(error, true)

      // A state refusal means our cached event disagrees with the server about whether it can be
      // joined — filled up, ended, or its course started since the read — so refetching it flips
      // the surfaces behind this form to the real state instead of still offering Register. A
      // prefix key, since the event is cached per locale (`['event', id, locale]`).
      if (EVENT_REFUSALS.has(error.code)) {
        void queryClient.invalidateQueries({ queryKey: ['event', eventId] })
      }
    },
  })

  // The form gives way to a much shorter screen. Moving focus to its first line brings it into
  // view from wherever Register was, and tells a screen reader what happened.
  const confirmationRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (submitted && !initialSubmitted) confirmationRef.current?.focus()
  }, [submitted, initialSubmitted])

  const registered = mutation.variables?.registration

  // A refused registration renders OUR copy for the reason, never the endpoint's English prose and
  // never the thrown message, which is developer text. Anything else — offline, a 5xx, a code this
  // build does not know — keeps the generic title, in the error colour, over a sentence saying what
  // to do next (`unansweredKey`).
  const refusal = mutation.error ?? initialRefusal
  const refusalMessage = refusalKey(refusal)
  const failureDescription = refusalMessage ? undefined : unansweredKey(refusal)
  // A field refusal is already said, and announced, on its field.
  const showAlert = refusal != null && !refusedField(refusal, questions)

  const onlineNotice = online && (
    <Alert
      color="primary"
      description={t('event.display.online_joining_note')}
      icon={false}
      title={t('registration.form.online_notice_title')}
      variant="bordered"
    />
  )

  // No token means no registration the server would accept, so Register stays disabled until
  // the challenge is solved — including while it is blocked and the alert offers a retry. The
  // line under it keeps its height when empty, so Register does not move as it turns on.
  const registerBar = (
    <div className="flex flex-col gap-1.5">
      <Button
        className="w-full font-semibold"
        color="primary"
        disabled={isPreview || !token}
        form={formId}
        loading={mutation.isPending}
        size="lg"
        type="submit"
        variant="solid"
      >
        {t('registration.form.submit')}
      </Button>
      {/* Blocked says nothing here: the Alert above already carries that sentence, and a
          second line under the button announced the same refusal twice. */}
      <p aria-live="polite" className="min-h-5 text-center text-xs text-gray-11">
        {isPreview || token || challengeStatus === 'blocked'
          ? ''
          : t(needsClick ? 'registration.form.security_check' : 'registration.form.checking')}
      </p>
    </div>
  )

  return (
    <form
      noValidate
      className="form-column flex flex-col gap-4"
      id={formId}
      onSubmit={handleSubmit((data) => {
        // `token` gates the submit button; this covers the Enter-key path, and two submits that
        // clear the async validation together, which `takeToken` hands one token between them.
        if (isPreview) return

        const captcha = takeToken()

        if (captcha) mutation.mutate({ registration: data, captcha })
      })}
    >
      {submitted ? (
        <div className="flex flex-col gap-5">
          {/* Focus lands here after a live submit; the Alert holds no ref of its own. */}
          <div ref={confirmationRef} className="scroll-mt-4 outline-none" tabIndex={-1}>
            <Alert
              color="primary"
              description={
                registered
                  ? t('registration.form.confirm_email', { email: registered.email })
                  : undefined
              }
              icon={Check}
              role="status"
              title={
                registered
                  ? t('registration.form.see_you', {
                      date: formatLongDate(
                        inClassZone(registered.startingAt, timeZone),
                        formatLocale,
                      ),
                    })
                  : t('registration.form.followup')
              }
            />
          </div>

          {onlineNotice}

          {/* Anchored on the session actually submitted, or on the next occurrence when the
              confirmation is previewed rather than earned. */}
          {calendar && <AddToCalendar event={{ ...calendar, from: registered?.startingAt }} />}

          {/* No link, no section. "Invite a friend" over nothing to press is a worse
              confirmation screen than one that simply does not offer it. */}
          {eventUrl && (
            <InviteFriend>
              <ShareContent country={country} label={event.title} url={eventUrl} />
            </InviteFriend>
          )}
        </div>
      ) : (
        <>
          <RegistrationFields
            control={control}
            errors={errors}
            mailingList={event.offersMailingList === true}
            questions={questions}
            recurrenceType={event.schedule?.recurrenceType ?? undefined}
            register={register}
            timeZone={timeZone}
            trigger={trigger}
            upcomingDates={upcomingDates}
          />

          {/* This is the challenge itself. It renders under the fields, so the one thing
              that can hold Register disabled sits where the visitor is looking. Until
              Cloudflare wants a click it takes no room at all (`useTurnstile`). */}
          <div
            ref={challengeRef}
            className={challengeStatus === 'blocked' ? 'hidden' : undefined}
          />

          {challengeStatus === 'blocked' && !isPreview && (
            <Alert
              actions={[{ label: t('errors.page.retry'), icon: RotateCw, onClick: retryChallenge }]}
              className="w-full"
              color="secondary"
              description={t('common.form_errors.captcha_blocked')}
              role="alert"
            />
          )}

          {/* A refusal states its own reason, without the "Something went wrong" framing or the
              endpoint's English message. */}
          {showAlert && (
            <Alert
              color="danger"
              description={failureDescription && t(failureDescription)}
              role="alert"
              title={t(refusalMessage ?? 'errors.page.generic')}
            />
          )}

          {onlineNotice}

          {registerSlot === undefined
            ? registerBar
            : registerSlot && createPortal(registerBar, registerSlot)}
        </>
      )}
    </form>
  )
}

/** The confirmation's way to pass the class on: Share, with the same networks as the class's own Share action, then Copy link. */
function InviteFriend({ children }: { children: ReactNode }) {
  const { t } = useTranslation()
  const headingId = useId()

  return (
    <section
      aria-labelledby={headingId}
      className="flex flex-col gap-3 border-t border-divider pt-4"
    >
      <h3 className="text-base font-medium" id={headingId}>
        {t('registration.form.invite_friend')}
      </h3>
      {children}
    </section>
  )
}

// Why the name was refused, which the schema names (`NameRefusal`), in the visitor's words.
const NAME_ERRORS: Record<NameRefusal, TranslationKey> = {
  short: 'registration.errors.name',
  symbols: 'registration.errors.name_symbols',
}

/**
 * A field's error sentence: a refusal's own copy, which travels as its key,
 * or else the schema's sentence for that field.
 */
const errorCopy = (
  error: FieldError | undefined,
  t: (key: TranslationKey) => string,
  schemaKey?: TranslationKey,
) => {
  if (!error) return undefined

  if (error.type === REFUSED) return t(error.message as TranslationKey)

  return schemaKey ? t(schemaKey) : error.message
}

function LabeledInput({
  autoComplete,
  label,
  maxLength,
  error,
  type = 'text',
  registration,
}: {
  /** The HTML autofill token, so a phone offers the visitor's own name or email. */
  autoComplete?: string
  label: string
  maxLength?: number
  error?: string
  type?: string
  registration: UseFormRegisterReturn
}) {
  return (
    <InputField required error={error} label={label} name={registration.name}>
      <Input autoComplete={autoComplete} maxLength={maxLength} type={type} {...registration} />
    </InputField>
  )
}

function LabeledTextarea({
  label,
  maxLength,
  error,
  registration,
}: {
  label: string
  maxLength?: number
  error?: string
  registration: UseFormRegisterReturn
}) {
  return (
    <InputField error={error} label={label} name={registration.name}>
      <Textarea maxLength={maxLength} rows={3} {...registration} />
    </InputField>
  )
}

type RegistrationFieldsProps = {
  upcomingDates: Date[]
  timeZone: string
  recurrenceType?: RecurrenceType
  questions: RegistrationQuestionName[]
  register: UseFormRegister<RegistrationInput>
  trigger: UseFormTrigger<RegistrationInput>
  control: Control<RegistrationInput, unknown, Registration>
  errors: FieldErrors<RegistrationInput>
  mailingList: boolean
}

function RegistrationFields({
  upcomingDates,
  timeZone,
  recurrenceType,
  questions,
  mailingList,
  register,
  trigger,
  control,
  errors,
}: RegistrationFieldsProps) {
  const { t } = useTranslation()
  const { formatLocale } = useLocale()

  const startingDates = useMemo(
    () => dateOptions(upcomingDates, recurrenceType, timeZone, formatLocale),
    [upcomingDates, recurrenceType, timeZone, formatLocale],
  )

  // ⚠ `shouldFocusError` walks the order `register` was CALLED in, not the DOM, and a
  // `Controller` registers from inside its own render — after this body. So the date, which the
  // form draws first, takes `useController` here instead, and the two below are hoisted because
  // the address's handlers wrap RHF's.
  const { field: startingAt } = useController({
    control,
    // The form value is the ISO string. `RegistrationSchema`'s `z.coerce.date()` turns it into a
    // Date on submit, so this casts across that string-to-Date coercion seam.
    defaultValue: upcomingDates[0]?.toISOString() as unknown as Date,
    name: 'startingAt',
    rules: { required: true },
  })

  const name = register('name', { required: true })

  // The form validates on submit, so an empty box waits for Register. A mistyped address is
  // flagged as soon as the visitor leaves it, and once flagged, each edit re-checks it — before
  // a submit, react-hook-form re-validates on nothing. Leaving the box never re-checks a
  // SahajCloud refusal: the schema would pass the address and erase the reason unedited.
  const email = register('email', { required: true })
  const emailFlagged = Boolean(errors.email)
  const emailRefused = errors.email?.type === REFUSED

  return (
    <div className="flex flex-col gap-4">
      <InputField
        required
        error={errors.startingAt && t('registration.errors.first_class')}
        label={t('registration.form.first_class')}
        name={startingAt.name}
      >
        {/* `startingAt.ref` is what makes a failed submit MOVE (issue #102): react-hook-form
            focuses the first invalid field, but only one it holds a ref for. A dropdown,
            so choosing a date never pushes the fields below it down. */}
        <Select
          ref={startingAt.ref}
          name={startingAt.name}
          options={startingDates}
          value={(startingAt.value as unknown as string | undefined) ?? ''}
          onBlur={startingAt.onBlur}
          onChange={startingAt.onChange}
        />
      </InputField>

      <LabeledInput
        autoComplete="name"
        error={errorCopy(
          errors.name,
          t,
          NAME_ERRORS[errors.name?.message as NameRefusal] ?? NAME_ERRORS.short,
        )}
        label={t('registration.form.name')}
        maxLength={USER_SUBMISSION_VALUE_MAX}
        registration={name}
        type="text"
      />

      <LabeledInput
        autoComplete="email"
        error={errorCopy(errors.email, t, 'common.form_errors.email')}
        label={t('common.form.your_email')}
        registration={{
          ...email,
          onBlur: async (event) => {
            await email.onBlur(event)
            if ((event.target as HTMLInputElement).value && !emailRefused) void trigger('email')
          },
          onChange: async (event) => {
            await email.onChange(event)
            if (emailFlagged) void trigger('email')
          },
        }}
        type="email"
      />

      {questions.map((question, index) => (
        <LabeledTextarea
          key={index}
          error={errorCopy(errors.questions?.[question], t)}
          label={t(`registration.questions.${question}`)}
          maxLength={USER_SUBMISSION_VALUE_MAX}
          registration={register(`questions.${question}`)}
        />
      ))}

      {mailingList && (
        <Controller
          control={control}
          name="subscribe"
          render={({ field }) => (
            <Checkbox
              checked={field.value === true}
              className="text-sm"
              id={field.name}
              onChange={field.onChange}
            >
              {t('registration.form.subscribe')}
            </Checkbox>
          )}
        />
      )}

      <ConsentNote text={t('registration.form.privacy_policy')} />
    </div>
  )
}

// The relative-label unit per recurrence, so the options read in the class's own cadence: "This
// week / Next week / In 2 weeks", "Today / Tomorrow / In 2 days", "This month / Next month". It
// replaces Luxon's auto unit, which drifts ("in 6 days," then "next month"). A one-off or course,
// with no recurrence, keeps the auto unit.
const RELATIVE_UNIT: Record<RecurrenceType, 'days' | 'weeks' | 'months'> = {
  DAILY: 'days',
  WEEKLY: 'weeks',
  MONTHLY: 'months',
}

/** A session in the zone its options are written in: the class's own, or the viewer's. */
const inClassZone = (date: Date, timeZone: string) => DateTime.fromJSDate(date).setZone(timeZone)

function dateOptions(
  dates: Date[],
  recurrenceType: RecurrenceType | undefined,
  timeZone: string,
  formatLocale: string,
): { value: string; label: string }[] {
  const unit = recurrenceType ? RELATIVE_UNIT[recurrenceType] : undefined

  return dates.map((date) => {
    const at = inClassZone(date, timeZone)

    return {
      value: date.toISOString(),
      label: `${formatDate(at, formatLocale)} · ${formatRelativeDate(at, formatLocale, unit)}`,
    }
  })
}
