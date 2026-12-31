import type { FallbackPolicy } from './policy'

import { describe, expect, it } from 'vitest'

import { ERROR_POLICY, visibleActions } from './policy'

import { classifyError } from '@/lib/report'
import { mockErrorKinds, mockErrors } from '@/mocks/errors'
import { englishInstance } from '@/test-support/english-t'
import { placeholderNames } from '@/test-support/translation-copy'

/** A row with its sentence stripped off. This is everything two rows are allowed to share. */
const waysOut = (policy: FallbackPolicy) => ({
  color: policy.color,
  retry: policy.retry,
  onward: policy.onward,
  search: policy.search,
  filters: policy.filters,
  report: policy.report,
})

// These are the acceptance criteria of issue #89, as assertions. Each
// state offers ONLY the actions that could help. `classifyError`
// (src/lib/report.test.ts) decides which kind a *failure* is. This spec
// decides what any kind, failure or empty list, is then allowed to render.
describe('ERROR_POLICY', () => {
  it('offers a retry but never a report for offline', () => {
    // Connectivity is not ours to fix, and the report POST (#80) needs the
    // very network that just failed.
    expect(ERROR_POLICY.offline).toMatchObject({ retry: true, report: false })
  })

  it('offers none of the failure buttons for a dead link', () => {
    // Retrying a region that does not exist fails identically, every time.
    // A dead link's actual recovery is somewhere to go, not a button that
    // repeats the failure.
    expect(ERROR_POLICY['not-found']).toMatchObject({ retry: false, report: false, onward: true })
  })

  it('offers only a report where nothing a viewer can press would help', () => {
    expect(ERROR_POLICY.config).toMatchObject({ retry: false, report: true })
  })

  it('keeps a retry and a report for the ones that might be transient', () => {
    expect(ERROR_POLICY.server).toMatchObject({ retry: true, report: true })
    expect(ERROR_POLICY.unknown).toMatchObject({ retry: true, report: true })
  })

  it('gives a dead link and an empty list the same way out', () => {
    // The whole argument for one table: a URL that never existed and a region whose programs
    // have all ended leave a viewer in exactly the same position, so the rows may differ ONLY in
    // their sentence. If these ever diverge, one of the two has quietly become the worse dead end.
    expect(waysOut(ERROR_POLICY.empty)).toEqual(waysOut(ERROR_POLICY['not-found']))
    expect(waysOut(ERROR_POLICY['not-found-event'])).toEqual(waysOut(ERROR_POLICY['not-found']))
  })

  it('offers somewhere to go, and no retry or report, when a class cannot be joined', () => {
    // The class is running. It just has no room: its caller offers the organiser to call, and
    // the ladder's "somewhere else" stands in where there is none.
    expect(ERROR_POLICY.unavailable).toMatchObject({ onward: true, retry: false, report: false })
  })

  it('names no distance in the note for a search with nothing near it', async () => {
    // The row owns this whole sentence, so nothing composes one around a boundary. Rows beside it
    // state miles for a US or GB visitor, and a kilometre here would put two units on one screen.
    const { messageKey } = ERROR_POLICY['no-nearby']
    const { t } = await englishInstance()
    const note = t(messageKey)

    expect(note, 'the row names a key the declaration does not hold').not.toBe(messageKey)
    expect(placeholderNames(note), 'the note interpolates a value').toEqual([])
    expect(note, 'the note names a distance').not.toMatch(/\d/)
  })

  it('offers a list the filters emptied only the way back out of them', () => {
    expect(waysOut(ERROR_POLICY['no-match'])).toEqual({
      color: 'neutral',
      retry: false,
      onward: false,
      search: false,
      filters: true,
      report: false,
    })
  })

  it('marks a malfunction red and a dead end neutral', () => {
    // A red banner over "no events found" would tell a viewer the widget is
    // broken, when nothing is. Register drift is invisible in review, so
    // this spec pins it here.
    for (const kind of ['offline', 'server', 'config', 'unknown'] as const) {
      expect(ERROR_POLICY[kind].color).toBe('danger')
    }
    for (const kind of [
      'not-found',
      'empty',
      'no-nearby',
      'country-site',
      'unavailable',
    ] as const) {
      expect(ERROR_POLICY[kind].color).toBe('neutral')
    }
  })

  it('never offers a network-dependent way out of a network failure', () => {
    // Both the onward link and the geocoder need the connection that just
    // went away. So offering either would only reproduce the failure one
    // press later.
    expect(ERROR_POLICY.offline).toMatchObject({ onward: false, search: false })
  })
})

describe('visibleActions', () => {
  it('never leaves a viewer with no way out, with or without a reset', () => {
    // This is the case this guards. `not-found` grants none of the
    // failure buttons, because its real recovery is somewhere to go. On
    // the app-level surface, the drawer stack never mounted. So
    // navigating leads nowhere, and the screen would have zero controls.
    for (const kind of mockErrorKinds) {
      for (const resettable of [true, false]) {
        for (const navigable of [true, false]) {
          const actions = visibleActions(ERROR_POLICY[kind], { resettable, navigable })

          expect(Object.values(actions).some(Boolean)).toBe(true)
        }
      }
    }
  })

  it('restores the report CTA for a dead link where nothing else is offered', () => {
    expect(
      visibleActions(ERROR_POLICY['not-found'], { resettable: true, navigable: false }),
    ).toMatchObject({ retry: false, onward: false, search: false, report: true })
  })

  it('withholds the report CTA, last resort included, when the atlas names no form', () => {
    // An atlas with no authored report form has nowhere for a report to go (#216) — so this is
    // the one limit that can empty a row the rule above would have filled. Both arms matter: the policy's own report, and the
    // last-resort one.
    expect(
      visibleActions(ERROR_POLICY['not-found'], {
        resettable: true,
        navigable: false,
        reportable: false,
      }),
    ).toMatchObject({ report: false })

    expect(
      visibleActions(ERROR_POLICY.config, { resettable: false, reportable: false }),
    ).toMatchObject({ report: false })
  })

  it('leaves a dead link alone while it has somewhere to send you', () => {
    expect(
      visibleActions(ERROR_POLICY['not-found'], { resettable: true, searchable: true }),
    ).toMatchObject({
      onward: true,
      search: true,
      report: false,
    })
  })

  it('keeps offline free of the report CTA while the retry is on offer', () => {
    // The report POST needs the very network that just failed.
    expect(visibleActions(ERROR_POLICY.offline, { resettable: true })).toMatchObject({
      retry: true,
      report: false,
    })
  })

  it('restores it when there is no reset to offer', () => {
    expect(visibleActions(ERROR_POLICY.offline, { resettable: false })).toMatchObject({
      retry: false,
      report: true,
    })
  })

  it('leaves a state that promised nothing with nothing', () => {
    // The never-strand rule keys on a broken promise. Keying on emptiness instead would bolt a
    // report CTA onto a note whose list holds its own way out, inviting reports of a feature
    // working exactly as designed.
    const silent = { ...ERROR_POLICY['no-nearby'], onward: false }
    const actions = visibleActions(silent, { resettable: true })

    expect(Object.values(actions).some(Boolean)).toBe(false)
  })

  it('offers a geocoder only where one was handed in', () => {
    // SearchView's header IS a geocoder, so its callers hand in none, and a second one under the
    // sentence would be the odd thing on the screen. The onward rung survives, so this cannot
    // strand anyone.
    expect(visibleActions(ERROR_POLICY.empty, { resettable: false })).toMatchObject({
      search: false,
      onward: true,
      report: false,
    })
    expect(
      visibleActions(ERROR_POLICY.empty, { resettable: false, searchable: true }),
    ).toMatchObject({ search: true })
  })

  it('has a policy for whatever any fixture classifies as', () => {
    // This backs up the Record's exhaustiveness. A kind reachable at
    // runtime with no policy entry would render a fallback with no
    // buttons and an undefined key.
    for (const kind of mockErrorKinds) {
      expect(ERROR_POLICY[classifyError(mockErrors[kind])]).toBeDefined()
    }
  })
})
