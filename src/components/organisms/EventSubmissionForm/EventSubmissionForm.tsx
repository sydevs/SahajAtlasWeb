import type { TFunction } from 'i18next'
import type { UserSubmissionErrorCode } from '@/config/api/mutate'
import type { ReportContext } from '@/lib/report'
import type {
  BuiltEventSubmission,
  FixIntent,
  ListingDraft,
  ListingReport,
  ListingSection,
  ListingSender,
  ListingStep,
  PickedPlace,
  ReportIntent,
} from '@/lib/event-submission'
import type { ListingChecks, ListingErrors } from '@/lib/listing-checks'
import type { Event } from '@/types'
import type { TranslationKey } from '@/types/i18next'
import type { GeocodingFeature } from '@mapbox/search-js-core'

import { type Ref, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Check } from 'lucide-react'

import { type PossibleDuplicate, CheckStep, revertRow } from './CheckStep'
import { CONTACT_MAX } from './fields'
import { DetailsStep } from './DetailsStep'
import { useChecksReady, useListingChecks } from './use-checks'
import { FixStep, NoteStep } from './FixStep'
import { PlaceStep } from './PlaceStep'
import { TimeStep } from './TimeStep'

import { Alert } from '@/components/atoms/Alert'
import { Button } from '@/components/atoms/Button'
import { DrawerBody, DrawerFooter, useDrawerMode } from '@/components/atoms/Drawer'
import eventSubmissionApi from '@/config/api/event-submission'
import { refusalCopyKey, userSubmissionValueMax } from '@/config/api/mutate'
import { USER_SUBMISSION_REFUSAL_KEYS } from '@/components/organisms/ReportIssueForm/refusal-copy'
import { useLocale } from '@/hooks/use-locale'
import { useTurnstile } from '@/hooks/use-turnstile'
import {
  EMPTY_REPORT,
  LISTING_STEPS,
  buildEventSubmission,
  draftPlace,
  featureToPlace,
  fixStep,
  hasReport,
  isReportIntent,
  todayIn,
} from '@/lib/event-submission'
import { formatDate, viewerTimeZone } from '@/lib/time'
import { tv } from '@/styles/tv'

export type EventSubmissionFormProps = {
  /** A new listing, or a correction to the published class `correction` names. */
  correction?: { event: Event; baseDraft: ListingDraft }
  draft: ListingDraft
  step: ListingStep
  onChange: (patch: Partial<ListingDraft>) => void
  onStep: (step: ListingStep) => void
  /** The submitter's address and note, kept beside the draft so an Edit round trip keeps them. */
  sender: ListingSender
  onSender: (patch: Partial<ListingSender>) => void
  /** Whether Check has already been reached, as the owner records it. */
  reviewed?: boolean
  /** A correction's report: what no field holds. */
  report?: ListingReport
  onReport?: (patch: Partial<ListingReport>) => void
  /** The answer to "What needs fixing?" being worked on, and the owner's way to record one. */
  intent?: FixIntent | null
  onAnswer?: (intent: FixIntent, step: ListingStep) => void
  /** Whether the submission has been accepted. The form then shows its receipt. */
  sent: boolean
  onSent: () => void
  onClose: () => void
  /** The context the visitor never types: the route, the host page, the locale. */
  context: ReportContext
  /** The draft as it will publish, for the schedule's words. The view builds it. */
  listing: Event
  /** Where the place searches start: the region the flow opened from. */
  proximity?: { lng: number; lat: number }
  /** The zone a picked place implies, when one can be told. */
  timeZoneFor?: (place: PickedPlace) => string | undefined
  /** The languages offered on Details, beyond the ones already chosen. */
  languageOptions?: string[]
  /**
   * Listed classes this new one may duplicate — at about the same place, meeting at the same time
   * (`possibleDuplicates`) — which Check names until the sender says it is a different class.
   */
  duplicates?: PossibleDuplicate[]
  /** The ids the sender said are a different class; the admins' note says so. */
  distinct?: number[]
  onDistinct?: (ids: number[]) => void
  /** Story-only: open Check showing this refusal, without a real request. */
  initialRefusal?: UserSubmissionErrorCode | 'unknown'
}

/**
 * The add-a-class and correction flow (#147), guided: Place, Time, Details, then Check — the
 * listing read back, and the sender's own address. A correction asks "What needs fixing?" first,
 * opens only the step that fixes it, and its Check lists only what changes.
 *
 * It edits a draft its view owns and sends it as a `proposal` submission. It renders the drawer's
 * body and footer, so Continue and Send stay in reach while the step scrolls.
 */
export function EventSubmissionForm({
  correction,
  draft,
  step,
  onChange,
  onStep,
  reviewed = false,
  sender,
  onSender,
  report = EMPTY_REPORT,
  onReport = () => {},
  intent = null,
  onAnswer = () => {},
  sent,
  onSent,
  onClose,
  context,
  listing,
  proximity,
  timeZoneFor,
  languageOptions = [],
  duplicates = [],
  distinct = [],
  onDistinct = () => {},
  initialRefusal,
}: EventSubmissionFormProps) {
  const { t } = useTranslation()
  // Errors show once a step has been attempted, never while it is first being filled in.
  const [attempted, setAttempted] = useState<ListingStep | null>(null)
  const base = correction?.baseDraft
  // SahajCloud lands a correction on the text its sender read, so every translatable field whose
  // text came back in another language is withheld rather than retyped into that language.
  const copyOffered = !correction?.event.translationFallback
  const checks = useListingChecks()
  const body = useRef<HTMLDivElement>(null)

  const inline = useDrawerMode() === 'inline'
  // Every screen's body — the steps, Check and the receipt — takes the ref and this class.
  const bodyScroll = inline ? 'scroll-mt-[var(--sy-stick-top,0px)]' : ''
  const shown = useRef<string | null>(null)

  // Each screen opens at its top: the panel keeps one scrolling body across steps, so it would
  // otherwise open the next one wherever the last was left. Inline the page scrolls instead, so a
  // screen whose top has gone above the screen brings it back, below the host's header. Keyed on
  // the screen, so an effect re-run with none changed — the inline column shown again after the
  // expanded map closes — moves nothing.
  useLayoutEffect(() => {
    const node = body.current
    const screen = `${sent ? 'sent' : step}:${intent ?? ''}`
    const first = shown.current === null
    const moved = shown.current !== screen

    shown.current = screen
    if (!node || !moved) return
    if (!inline) node.scrollTop = 0
    else if (!first && node.getBoundingClientRect().top < 0) node.scrollIntoView({ block: 'start' })
  }, [step, intent, inline, sent])
  const checksReady = useChecksReady()
  const index = LISTING_STEPS.indexOf(step as (typeof LISTING_STEPS)[number])
  const errors: ListingErrors =
    (attempted === step && checks?.step(step, draft, base, report)) || {}
  // A correction's step, or a step reached once Check has been seen, returns to Check — never
  // through every step after it again.
  const onward: ListingStep =
    correction || reviewed ? 'review' : (LISTING_STEPS[index + 1] ?? 'review')
  const backTo: ListingStep | undefined = correction
    ? step === 'fix'
      ? undefined
      : 'fix'
    : LISTING_STEPS[index - 1]
  const go = (next: ListingStep) => {
    setAttempted(null)
    onStep(next)
  }

  const advance = async () => {
    const invalid = (await checksReady()).step(step, draft, base, report)

    if (Object.keys(invalid).length > 0) return setAttempted(step)
    go(onward)
  }

  const pick = (key: 'address' | 'city') => (feature: GeocodingFeature, building?: string) => {
    const place = featureToPlace(feature)
    // A new address is a new building, so a correction drops the old building's name unless the
    // visitor has already typed a new one.
    const newBuilding = key === 'address' && base && draft.venueName === base.venueName
    // A building picked by its name lends that name, where the visitor has not typed their own.
    const named = building && (newBuilding || !draft.venueName.trim())

    onChange({
      [key]: place,
      // Without a nearby class to lend one: a correction keeps the class's own zone, whose
      // schedule would otherwise move by the difference; a new listing takes the visitor's.
      timeZone: timeZoneFor?.(place) ?? base?.timeZone ?? viewerTimeZone(),
      ...(newBuilding && { venueName: '' }),
      ...(named && { venueName: building.slice(0, CONTACT_MAX) }),
    })
  }

  const answer = (next: FixIntent) => {
    // A report is kept as soon as it is answered, so its Check lists it even with nothing typed.
    if (next === 'stopped') onReport({ stopped: true })
    if (next === 'nobody') onReport({ nobodyOn: report.nobodyOn ?? '' })
    if (next === 'other') onReport({ other: report.other ?? '' })
    setAttempted(null)
    onAnswer(next, fixStep(next))
  }

  const removeReport = (which: ReportIntent) =>
    onReport(
      which === 'stopped'
        ? { stopped: false, lastClass: '', stoppedNote: '' }
        : which === 'nobody'
          ? { nobodyOn: null, nobodyNote: '' }
          : { other: null },
    )

  if (sent) {
    const built =
      correction &&
      buildEventSubmission(draft, {
        eventId: correction.event.id,
        baseDraft: correction.baseDraft,
      })
    // A report that changes no field leaves the listing as it is, and its receipt says so.
    const reportOnly = Boolean(
      built &&
      hasReport(report) &&
      Object.keys(built.proposed).length === 0 &&
      Object.keys(built.location).length === 0,
    )

    return (
      <Done
        bodyClassName={bodyScroll}
        bodyRef={body}
        correction={Boolean(correction)}
        draft={draft}
        reportOnly={reportOnly}
        onClose={onClose}
      />
    )
  }

  if (step === 'review') {
    return (
      <Review
        bodyClassName={bodyScroll}
        bodyRef={body}
        checksReady={checksReady}
        context={context}
        correction={correction}
        distinct={distinct}
        draft={draft}
        duplicates={duplicates}
        initialRefusal={initialRefusal}
        listing={listing}
        report={report}
        sender={sender}
        onChange={onChange}
        onDistinct={onDistinct}
        onInvalid={(invalid) => {
          setAttempted(invalid)
          onStep(invalid)
        }}
        onInvalidReport={() => {
          setAttempted('note')
          onAnswer('other', 'note')
        }}
        onRemoveReport={removeReport}
        onSender={onSender}
        onSent={onSent}
        onStep={go}
      />
    )
  }

  return (
    <form
      noValidate
      className="contents"
      onSubmit={(event) => {
        event.preventDefault()
        if (step !== 'fix') void advance()
      }}
    >
      <DrawerBody ref={body} className={`flex flex-col gap-5 px-gutter pt-2 pb-6 ${bodyScroll}`}>
        {!correction && index >= 0 && (
          <StepProgress
            current={index}
            // Every step is open once Check has been seen; before, only those already passed.
            reachable={reviewed ? LISTING_STEPS.length - 1 : index}
            onPick={go}
          />
        )}

        {step === 'fix' && <FixStep onAnswer={answer} />}
        {step === 'note' && intent && isReportIntent(intent) && (
          <NoteStep
            errors={errors}
            intent={intent}
            report={report}
            today={todayIn(draft.timeZone)}
            onReport={onReport}
          />
        )}
        {step === 'where' && (
          <PlaceStep
            checks={checks}
            copyOffered={copyOffered}
            draft={draft}
            errors={errors}
            keepsLink={base?.eventType === 'online'}
            listing={listing}
            proximity={proximity}
            onChange={onChange}
            onPick={pick}
          />
        )}
        {step === 'when' && (
          <TimeStep
            correction={Boolean(correction)}
            draft={draft}
            errors={errors}
            listing={listing}
            onChange={onChange}
          />
        )}
        {step === 'details' && (
          <DetailsStep
            checks={checks}
            copyOffered={copyOffered}
            correction={Boolean(correction)}
            draft={draft}
            errors={errors}
            languageOptions={languageOptions}
            onChange={onChange}
          />
        )}
      </DrawerBody>

      {step !== 'fix' && (
        <DrawerFooter className="flex justify-between gap-2 border-t border-divider px-gutter py-3">
          {backTo ? (
            <Button variant="flat" onClick={() => go(backTo)}>
              {t('common.chrome.back')}
            </Button>
          ) : (
            <span />
          )}
          <Button color="primary" type="submit" variant="solid">
            {t('submit.chrome.continue')}
          </Button>
        </DrawerFooter>
      )}
    </form>
  )
}

const STEP_LABELS: Record<(typeof LISTING_STEPS)[number], TranslationKey> = {
  where: 'submit.chrome.step_where',
  when: 'submit.chrome.step_when',
  details: 'submit.chrome.step_details',
  review: 'submit.chrome.step_review',
}

const progress = tv({
  slots: {
    bar: 'block h-1 rounded-full bg-gray-5 transition-colors',
    label: 'mt-1.5 block truncate text-xs text-gray-11',
  },
  variants: {
    reached: { true: { bar: 'bg-primary-9' } },
    here: { true: { label: 'font-semibold text-foreground' } },
  },
})

/**
 * Where the visitor is in the four steps: a labelled bar per step, filled up to here. A step
 * already reached is a button back to it, so the bar is also the way between steps.
 */
function StepProgress({
  current,
  reachable,
  onPick,
}: {
  /** The step showing now, as its index in `LISTING_STEPS`. */
  current: number
  /** The furthest step the visitor may jump to. */
  reachable: number
  onPick: (step: ListingStep) => void
}) {
  const { t } = useTranslation()

  return (
    <nav aria-label={t('submit.a11y.progress_label')}>
      <ol className="grid grid-cols-4 gap-1.5">
        {LISTING_STEPS.map((step, index) => {
          const here = index === current
          const slots = progress({ reached: index <= current, here })
          const bar = (
            <>
              <span aria-hidden className={slots.bar()} />
              <span className={slots.label()}>{t(STEP_LABELS[step])}</span>
            </>
          )

          return (
            <li key={step} aria-current={here ? 'step' : undefined}>
              {index <= reachable && !here ? (
                <button
                  className="touch-target relative block w-full rounded-lg pb-1 text-start focus-ring"
                  type="button"
                  onClick={() => onPick(step)}
                >
                  {bar}
                </button>
              ) : (
                <div className="pb-1">{bar}</div>
              )}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}

/** The form's hold on each screen's body, to bring its top into view (`EventSubmissionForm`). */
type ScreenBody = { bodyRef: Ref<HTMLDivElement>; bodyClassName: string }

type ReviewProps = Pick<
  EventSubmissionFormProps,
  | 'correction'
  | 'draft'
  | 'listing'
  | 'sender'
  | 'onSender'
  | 'onSent'
  | 'onChange'
  | 'context'
  | 'initialRefusal'
> & {
  duplicates: PossibleDuplicate[]
  distinct: number[]
  onDistinct: (ids: number[]) => void
  report: ListingReport
  onStep: (step: ListingStep) => void
  /** A step a submit would be refused at: the form opens it, flagged. */
  onInvalid: (step: ListingSection) => void
  /** "Something else" with no words: the form opens it, flagged. */
  onInvalidReport: () => void
  onRemoveReport: (intent: ReportIntent) => void
  /** The form's checks, so Send refuses what Continue would. */
  checksReady: () => Promise<ListingChecks>
} & ScreenBody

/**
 * Check and its Send. It holds the security check, so the challenge mounts only here: each visit
 * renders a fresh one, rather than holding a token that may expire behind the other steps.
 */
function Review({
  checksReady,
  correction,
  draft,
  listing,
  report,
  sender,
  onSender,
  onSent,
  onChange,
  onStep,
  onInvalid,
  onInvalidReport,
  onRemoveReport,
  context,
  duplicates,
  distinct,
  onDistinct,
  initialRefusal,
  bodyRef,
  bodyClassName,
}: ReviewProps) {
  const { t } = useTranslation()
  const { formatLocale, locale } = useLocale()
  const [emailError, setEmailError] = useState(false)
  const base = correction?.baseDraft
  const [unanswered, ruledOut] = useMemo(
    () => [
      duplicates.filter(({ id }) => !distinct.includes(id)),
      duplicates.filter(({ id }) => distinct.includes(id)),
    ],
    [duplicates, distinct],
  )
  const compose = (written: string) =>
    submissionNote({ t, locale, formatLocale, report, ruledOut, note: written })
  // What the sender may still write. The collection bounds the whole note, and the report and the
  // ruled-out classes are composed in front of theirs — so a long note is stopped at the field
  // rather than losing the whole submission to a refusal that carries no code. The room is held
  // against every duplicate on screen, never the answered ones: `ruledOut` grows as the sender
  // answers, and a bound that shrank under an already-filled field would refuse that submission.
  const noteMax = Math.max(
    0,
    userSubmissionValueMax('note') -
      (submissionNote({ t, locale, formatLocale, report, ruledOut: duplicates, note: '.' }).length -
        1),
  )
  const {
    challengeRef,
    token,
    take: takeToken,
    status: challengeStatus,
    reset: resetChallenge,
    retry: retryChallenge,
  } = useTurnstile()

  // No retry, and no pause offline: the app's mutation defaults (`config/query-client.ts`).
  const mutation = useMutation({
    mutationFn: ({
      built,
      note,
      captcha,
    }: {
      built: BuiltEventSubmission
      note: string
      captcha: string
    }) =>
      eventSubmissionApi.sendEventSubmission({
        ...built,
        senderEmail: sender.email.trim(),
        note: note || undefined,
        turnstileToken: captcha,
        context,
      }),
    onSuccess: onSent,
    // The token in hand is spent whatever the refusal was, so the retry needs a fresh one.
    onError: resetChallenge,
  })

  const send = async () => {
    const checks = await checksReady()
    const invalid = checks.firstInvalid(draft, base)

    if (invalid) return onInvalid(invalid)
    if (correction && Object.keys(checks.report(report)).length > 0) return onInvalidReport()
    if (!checks.isEmail(sender.email)) return setEmailError(true)
    setEmailError(false)

    const built = buildEventSubmission(
      draft,
      correction && { eventId: correction.event.id, baseDraft: correction.baseDraft },
    )
    // A new place re-places the class through `location` alone, so it counts as a change.
    const unchanged =
      Object.keys(built.proposed).length === 0 && Object.keys(built.location).length === 0

    // Check already says so in place of the changes it would list.
    if (correction && unchanged && !hasReport(report)) return

    // Two submits in one tick would otherwise send one single-use token twice.
    const captcha = takeToken()

    if (captcha) {
      mutation.mutate({
        built,
        note: compose(sender.note),
        captcha,
      })
    }
  }

  // Every refusal renders a sentence: a code this build does not know reads as a send failure.
  const refusal =
    (initialRefusal !== undefined || mutation.isError) &&
    t(
      refusalCopyKey(
        initialRefusal ?? mutation.error,
        USER_SUBMISSION_REFUSAL_KEYS,
        'common.form_errors.send_failed',
      ),
    )
  const blocked = challengeStatus === 'blocked' && (
    <Alert
      className="w-full"
      color="secondary"
      description={t('common.form_errors.captcha_blocked')}
      role="alert"
    >
      <Button
        className="mt-2"
        color="secondary"
        size="sm"
        variant="bordered"
        onClick={retryChallenge}
      >
        {t('errors.page.retry')}
      </Button>
    </Alert>
  )

  return (
    <form
      noValidate
      className="contents"
      onSubmit={(event) => {
        event.preventDefault()
        void send()
      }}
    >
      <DrawerBody
        ref={bodyRef}
        className={`flex flex-col gap-5 px-gutter pt-2 pb-6 ${bodyClassName}`}
      >
        {!correction && (
          <StepProgress
            current={LISTING_STEPS.length - 1}
            reachable={LISTING_STEPS.length - 1}
            onPick={onStep}
          />
        )}
        <CheckStep
          challenge={{
            ref: challengeRef,
            waiting: !token && challengeStatus !== 'blocked',
            blocked,
          }}
          correction={correction && { ...correction, report }}
          draft={draft}
          duplicates={unanswered}
          emailError={emailError}
          listing={listing}
          noteMax={noteMax}
          problem={refusal && <Alert color="danger" description={refusal} role="alert" size="sm" />}
          sender={sender}
          onDistinct={onDistinct}
          onEdit={onStep}
          onMore={() => onStep('fix')}
          onRemoveReport={onRemoveReport}
          onSender={onSender}
          onUndo={(rowId) => base && onChange(revertRow(rowId, base))}
        />
      </DrawerBody>
      <DrawerFooter className="flex justify-between gap-2 border-t border-divider px-gutter py-3">
        {correction ? (
          <span />
        ) : (
          <Button variant="flat" onClick={() => onStep('details')}>
            {t('common.chrome.back')}
          </Button>
        )}
        <Button
          color="primary"
          disabled={!token}
          isLoading={mutation.isPending}
          type="submit"
          variant="solid"
        >
          {t('submit.review.send')}
        </Button>
      </DrawerFooter>
    </form>
  )
}

/**
 * What reaches our admins beside the patch: the report and the classes the sender ruled out, in
 * the visitor's own language, then the note they wrote on Check. A report is the one way a class
 * that has stopped, or a wasted trip, reaches anybody; the ruled-out classes stop an admin
 * checking a possible duplicate the sender already has.
 */
const submissionNote = ({
  t,
  locale,
  formatLocale,
  report,
  ruledOut,
  note,
}: {
  t: TFunction
  /** For the list of ruled-out classes, which each language joins its own way. */
  locale: string
  formatLocale: string
  report: ListingReport
  ruledOut: PossibleDuplicate[]
  note: string
}): string => {
  const day = (iso: string) => formatDate(iso, formatLocale)

  return [
    report.stopped && t('correction.note.stopped_default'),
    report.stopped &&
      (report.lastClass
        ? t('correction.changes.report_last', { date: day(report.lastClass) })
        : t('correction.changes.report_last_unknown')),
    report.stopped && report.stoppedNote.trim(),
    report.nobodyOn !== null &&
      (report.nobodyOn
        ? t('correction.note.nobody_default_on', { date: day(report.nobodyOn) })
        : t('correction.note.nobody_default')),
    report.nobodyOn !== null && report.nobodyNote.trim(),
    report.other?.trim(),
    ruledOut.length > 0 &&
      t('submit.duplicate.note', {
        classes: new Intl.ListFormat(locale, { style: 'long', type: 'conjunction' }).format(
          // The punctuation around each class is the copy's; the list is the language's own. A
          // class whose title never loaded is named by its id alone, which is what resolves it.
          ruledOut.map(({ id, title }) =>
            title ? t('submit.duplicate.note_class', { title, id }) : `#${id}`,
          ),
        ),
      }),
    note.trim(),
  ]
    .filter(Boolean)
    .join('\n\n')
}

/** The receipt: what happens next, and the way back to the map. */
function Done({
  correction,
  draft,
  reportOnly,
  onClose,
  bodyRef,
  bodyClassName,
}: {
  correction: boolean
  draft: ListingDraft
  reportOnly: boolean
  onClose: () => void
} & ScreenBody) {
  const { t } = useTranslation()
  const city = draftPlace(draft)?.city
  const [heading, body, bodyNoCity]: TranslationKey[] = !correction
    ? ['submit.done.heading', 'submit.done.body_check', 'submit.done.body_check_no_city']
    : reportOnly
      ? [
          'correction.done.heading_report',
          'correction.done.body_report',
          'correction.done.body_report_no_city',
        ]
      : [
          'submit.done.heading',
          'correction.done.body_correct',
          'correction.done.body_correct_no_city',
        ]

  return (
    <>
      <DrawerBody
        ref={bodyRef}
        className={`flex flex-col items-start gap-3 px-gutter pt-4 pb-6 ${bodyClassName}`}
      >
        <Check aria-hidden className="text-primary-11" size={32} />
        <h3 className="text-lg font-semibold">{t(heading)}</h3>
        <p className="text-sm">{city ? t(body, { city }) : t(bodyNoCity)}</p>
      </DrawerBody>
      <DrawerFooter className="flex justify-end border-t border-divider px-gutter py-3">
        <Button color="primary" variant="solid" onClick={onClose}>
          {t('submit.done.back')}
        </Button>
      </DrawerFooter>
    </>
  )
}
