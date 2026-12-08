import type { ListingDraft } from '@/lib/event-submission'
import type { ListingChecks, ListingIssue, TextField } from '@/lib/listing-checks'
import type { TranslationKey } from '@/types/i18next'

import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useLocale } from '@/hooks/use-locale'
import { loadListingChecks } from '@/lib/listing-checks'
import { parseFreeWords } from '@/lib/listing-checks/free-words'

/**
 * The flow's one way into `@/lib/listing-checks`: the checks for the visitor's language, and what
 * they say about a field in the words FormField shows. The steps never read the box's rules.
 */

const FIELD_KEYS = {
  link: 'submit.misplaced.link',
  email: 'submit.misplaced.email',
  time: 'submit.misplaced.time',
  day: 'submit.misplaced.day',
  phone: 'submit.misplaced.phone',
  free: 'submit.misplaced.free',
  address: 'submit.misplaced.address',
} as const satisfies Record<ListingIssue, TranslationKey>

const REPEAT_KEYS: Partial<Record<ListingIssue, TranslationKey>> = {
  time: 'submit.misplaced.issue_time',
  address: 'submit.misplaced.issue_address',
  link: 'submit.misplaced.issue_link',
  phone: 'submit.misplaced.issue_phone',
}

/** The options the checks are loaded with: the visitor's language and its words for "free". */
const useCheckOptions = () => {
  const { t } = useTranslation()
  const { locale } = useLocale()

  return { locale, freeWords: parseFreeWords(t('submit.misplaced.free_words')) }
}

/**
 * The checks, or null while their chunk loads the first time the flow opens. A step shows no
 * check until then; Continue and Send wait for them (`useChecksReady`).
 */
export function useListingChecks(): ListingChecks | null {
  const options = useCheckOptions()
  const key = `${options.locale}|${options.freeWords.join(',')}`
  const [checks, setChecks] = useState<{ key: string; checks: ListingChecks } | null>(null)

  useEffect(() => {
    let live = true

    loadListingChecks(options).then(
      (loaded) => live && setChecks({ key, checks: loaded }),
      () => {},
    )

    return () => {
      live = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed on the options' values: the object is new every render
  }, [key])

  return checks?.key === key ? checks.checks : null
}

/** The same checks as a promise, for an action that cannot go on without them. */
export function useChecksReady(): () => Promise<ListingChecks> {
  const options = useCheckOptions()

  return () => loadListingChecks(options)
}

/**
 * What a free-text field holds that belongs elsewhere, as FormField's `error` and `warning`.
 * Errors show at once, as the visitor types: what stops Continue never waits for it to be pressed.
 * The description names its exact repeats in one sentence, and every other field one sentence per
 * misplaced detail.
 */
export function useTextChecks(
  checks: ListingChecks | null,
  field: TextField,
  draft: ListingDraft,
): { error?: string; warning?: string } {
  const { t } = useTranslation()
  const verdict = checks?.text(field, draft)

  if (!verdict) return {}

  const sentences = (issues: ListingIssue[]) =>
    issues.length > 0 ? issues.map((issue) => t(FIELD_KEYS[issue])).join(' ') : undefined
  const error =
    field === 'description' && verdict.errors.length > 0
      ? t('submit.misplaced.repeats', {
          parts: verdict.errors
            .flatMap((issue) => REPEAT_KEYS[issue] ?? [])
            .map((key) => t(key))
            .join(', '),
        })
      : sentences(verdict.errors)

  return { error, warning: sentences(verdict.warnings) }
}
