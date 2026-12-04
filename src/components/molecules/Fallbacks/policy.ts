import type { ErrorKind } from '@/lib/report'
import type { TranslationKey } from '@/types/i18next'

import { useTranslation } from 'react-i18next'

import { classifyError, errorMessage } from '@/lib/report'

/**
 * This covers every state that leaves a viewer looking at no content. That is the
 * classified failures (`ErrorKind`), plus the other states this union names, among
 * them the ways a list can legitimately end up empty.
 *
 * The empty states are NOT errors. Nothing throws to produce them. They share this table
 * because they share the screen. A region whose programs have all ended, and a URL that
 * never existed, leave a viewer in the same position. The only honest difference is the
 * sentence shown. So these states differ by one row, not by one component (issue #89).
 */
export type FallbackKind =
  | ErrorKind
  | 'not-found-event'
  | 'not-found-region'
  | 'empty'
  | 'unavailable'
  | 'country-site'
  | 'no-nearby'

/** The copy, the register, and the actions one state is allowed to render. */
export type FallbackPolicy = {
  /** The key for the sentence shown in place of the thrown string. */
  messageKey: TranslationKey
  /**
   * The visual register, and the announcement style that comes with it. `danger` marks
   * a malfunction. It shows red, and interrupts a screen reader. `neutral` marks a dead
   * end or an empty list — a wrong turn or an empty place. Neither is broken. Red chrome
   * and an interruption would overstate a situation the viewer can simply leave.
   */
  color: 'danger' | 'neutral'
  /** Reset the boundary and re-run the failed query. */
  retry: boolean
  /** Somewhere real to go, chosen by `useRecoveryOffer`. */
  onward: boolean
  /** A geocoder. It lets the viewer name a place the offer's rungs cannot guess. */
  search: boolean
  /**
   * Put the viewer in touch with a person. Only the registration-blocked row uses this.
   * When a class is full, or registration has closed, only the organiser can still let
   * someone in. No button here can do that. `onward` stands in when nobody is there to
   * call.
   */
  contact: boolean
  /** Open the report modal, carrying the thrown message as context (issue #79). */
  report: boolean
}

/**
 * Four rows leave a viewer somewhere real but empty-handed: three kinds of dead link,
 * and one barren list. They differ ONLY in their sentence. That is the whole reason for
 * one shared table. A URL that never existed, and a region whose programs have all
 * ended, put the viewer in the same position. So they get the same way out: somewhere to
 * go, then a field to name somewhere else. They get none of the actions that cannot
 * help. Retrying a URL that does not exist always fails the same way. Neither case is
 * worth a report.
 */
const DEAD_END = {
  color: 'neutral',
  retry: false,
  onward: true,
  search: true,
  contact: false,
  report: false,
} as const

/**
 * This is the action table (issue #89). It is kept as data, so no fallback hard-codes a
 * button list. Every surface renders the same policy in its own chrome. Adding a state
 * means adding a row, not a branch.
 *
 * It lives here, not beside `classifyError` in `src/lib/report.ts`, because it is UI
 * policy, not domain logic. `messageKey` is an i18next key, and the flags name specific
 * controls. `src/lib/` stays free of React and i18n. The pure half — which KIND of
 * failure this is — stays in lib, where it is testable alone.
 *
 * `report` is always the lowest-weight action. So the spec's "secondary" needs no axis
 * of its own. On `server`, it sits under a retry that is more likely to help. On
 * `config`, it is the only thing offered, so it is the only thing to look at.
 */
export const ERROR_POLICY: Record<FallbackKind, FallbackPolicy> = {
  // The team cannot act on a connectivity problem. The report POST (#80) needs
  // the same network that just failed. So this row has no report action. Code reaches
  // this row only when the BROWSER itself reports offline. An ambiguous network failure
  // uses `server` instead, which keeps its report action.
  //
  // This row also has no onward link and no geocoder. Both need the network that just
  // failed. Offering them would only produce the same failure one press later.
  offline: {
    messageKey: 'common.errors.offline',
    color: 'danger',
    retry: true,
    onward: false,
    search: false,
    contact: false,
    report: false,
  },
  server: {
    messageKey: 'common.errors.server',
    color: 'danger',
    retry: true,
    onward: false,
    search: false,
    contact: false,
    report: true,
  },
  // A dead link is a wrong turn, not a malfunction. So it uses the empty
  // state's wording and its way out. `not-found` is the honest generic case. The
  // drawer usually knows more: the URL shows whether the viewer opened an event or
  // a place. `<event>/register` still counts as the event.
  'not-found': { ...DEAD_END, messageKey: 'common.errors.not_found' },
  'not-found-event': { ...DEAD_END, messageKey: 'common.errors.not_found_event' },
  'not-found-region': { ...DEAD_END, messageKey: 'common.errors.not_found_region' },
  // The embed is misconfigured, or SahajCloud's data shape drifted. Both need a
  // human to fix them. No button here fixes either one.
  config: {
    messageKey: 'common.errors.config',
    color: 'danger',
    retry: false,
    onward: false,
    search: false,
    contact: false,
    report: true,
  },
  // The catch-all row. A zod parse failure lands here too. SahajCloud's data shape
  // drifting from ours used to have its own `contract` row, which only withheld the
  // retry. That row named a CAUSE, not a recovery. The cause belongs in the report,
  // which carries the thrown message. It does not belong on a screen where the
  // viewer can do nothing about it.
  unknown: {
    messageKey: 'common.errors.generic',
    color: 'danger',
    retry: true,
    onward: false,
    search: false,
    contact: false,
    report: true,
  },
  // This row used to offer no action, on the idea that an empty region is
  // nobody's mistake. That is true, but it still left one sentence and nothing to
  // press. That is the same dead end whether the URL was wrong or just empty.
  empty: { ...DEAD_END, messageKey: 'common.errors.no_classes' },
  // A class that exists and runs, but cannot be joined: full, ended, or
  // registration closed. Not an error, and not empty. This is the one row whose
  // best next step is a PERSON. It leads with the organiser's number, and falls
  // back to "somewhere else nearby" only when the event has no contact.
  // `visibleActions` enforces this either/or. Offering both would put a weaker
  // option beside the one that can actually get you in.
  //
  // The caller supplies this row's sentence, not the row itself. `useEventDisplay`
  // already owns the status-to-copy table (full / ended / closed / hidden), and
  // `event.test.ts` checks it. The text here shows only if that lookup ever comes
  // back empty.
  unavailable: {
    messageKey: 'common.errors.unavailable',
    color: 'neutral',
    retry: false,
    onward: true,
    search: false,
    contact: true,
    report: false,
  },
  // A searched country that lists no programs at all (issue #82). This is
  // structurally a dead end, like the other rows. The only difference: the caller
  // knows a better next step than the recovery ladder does, and passes it in.
  'country-site': { ...DEAD_END, messageKey: 'search.country_site.title' },
  // This is the only row that offers nothing, and the only one that should.
  // Every match is simply farther away than the boundary, and the list's own
  // "Show distant events" control sits right below it saying so. `visibleActions`
  // leaves this row alone, since it promised nothing for a surface to remove.
  'no-nearby': {
    messageKey: 'search.results.no_nearby_classes',
    color: 'neutral',
    retry: false,
    onward: false,
    search: false,
    contact: false,
    report: false,
  },
}

/**
 * Ruby-style `%{name}` interpolation, for a row whose sentence names something the
 * table cannot know: how far "nearby" reached, or which country lists nothing.
 *
 * This holds values only. A caller cannot swap the KEY. One key means one sentence, so a
 * state that needs different words gets a different row instead (`not-found-event`,
 * `not-found-region`).
 */
export type FallbackValues = Record<string, string | number>

/**
 * The copy and policy for one state. Split out of `useErrorDisplay` so the empty
 * states, which have nothing to classify, can reach the same table by naming their kind
 * directly.
 *
 * The read cannot suspend: the English boot resource is bundled and i18next initialises
 * synchronously (`config/i18n.ts`). That has to hold, because this can render before
 * SahajCloud's copy arrives. An embed with no API key throws on the very first render.
 * Suspending HERE would push the tree back to the parent's loading fallback, and show
 * nothing at all. An untranslated label beats a blank widget, when the whole point is to
 * show the failure.
 */
export function useFallbackDisplay(kind: FallbackKind, values?: FallbackValues) {
  const { t } = useTranslation()
  // `?? unknown` stops the lookup from returning undefined and breaking the
  // next line. Callers name the kind from a union type. But `classifyError`'s
  // own-property check resolves `hasOwnProperty` at call time, and this widget
  // runs inside host pages that are free to patch `Object.prototype`. This is the
  // one lookup that could break the promise every fallback relies on. A throw
  // HERE escapes the only boundary in the tree, and unmounts the whole widget.
  const policy = ERROR_POLICY[kind] ?? ERROR_POLICY.unknown

  return {
    policy,
    message: t(policy.messageKey, { ...values }),
  }
}

/**
 * Everything a fallback needs to render one *thrown* failure: which kind, which
 * buttons, what sentence, and what to attach to a report.
 */
export function useErrorDisplay(error: unknown, values?: FallbackValues) {
  const kind = classifyError(error)
  const { policy, message: text } = useFallbackDisplay(kind, values)

  // The thrown developer string is not the headline. It is untranslated text
  // written for developers, and rendered to a viewer inside someone else's page.
  // It survives only as report context (issue #89).
  return { kind, policy, message: text, reportContext: errorMessage(error) ?? text }
}

/** What survived both the policy and the surface. */
export type VisibleActions = ReturnType<typeof visibleActions>

/** What the surface rendering a policy can and can't support. */
export type SurfaceLimits = {
  /** There is a boundary to reset. */
  canRetry: boolean
  /**
   * In-widget navigation reaches somewhere else. False on the app-level fallback. There
   * the drawer stack never mounted, so a route change would move the URL and nothing
   * else.
   */
  canNavigate?: boolean
  /** The surface's chrome already holds a geocoder. A second would be a duplicate. */
  hasSearchChrome?: boolean
  /** There is an organiser's number on the event, so the viewer can be put in touch
   *  with someone. Without one, `contact` gives way to `onward`. */
  canContact?: boolean
  /**
   * The atlas names an authored report form, so there is somewhere for a report to go
   * (#216). Without one the CMS hides the report path entirely, and a `contact` row
   * naming no form is refused — so this is the one limit that can empty a row the
   * last-resort rule below would otherwise have filled.
   */
  canReport?: boolean
}

/**
 * Which controls survive, once the SURFACE narrows what the policy permits. The
 * surface may remove the boundary to reset, remove all navigation, or already show a
 * geocoder on screen.
 *
 * This function never strands a viewer. If the policy promised a way out, and the
 * surface removed every one, the report action still appears regardless. A screen with no
 * controls at all is worse than a screen with the wrong control. That is exactly what
 * `not-found` would produce at the app level, where its onward offer and its field
 * cannot render.
 *
 * A policy that promises NOTHING is left alone. `no-nearby` is a note about the list
 * right below it. That list's own "Show distant events" control is the way out. Adding
 * a report action there would invite reports of a working feature. This function is
 * pure, so both rules above are testable without a DOM.
 */
export const visibleActions = (
  policy: FallbackPolicy,
  {
    canRetry,
    canNavigate = true,
    hasSearchChrome = false,
    canContact = false,
    canReport = true,
  }: SurfaceLimits,
) => {
  const retry = policy.retry && canRetry
  const contact = policy.contact && canContact
  // `contact` wins over `onward` where a row grants both. For a full class,
  // only the organiser can still let somebody in. "See events nearby" beside that
  // would offer a consolation prize as an equal choice. `onward` is what remains
  // when nobody is there to call.
  const onward = policy.onward && canNavigate && !contact
  const search = policy.search && canNavigate && !hasSearchChrome

  const promised = policy.retry || policy.onward || policy.search || policy.contact
  const offered = retry || onward || search || contact

  return {
    retry,
    onward,
    search,
    contact,
    report: (policy.report || (promised && !offered)) && canReport,
  }
}
