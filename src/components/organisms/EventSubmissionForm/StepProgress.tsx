import type { TranslationKey } from '@/types/i18next'

import { useTranslation } from 'react-i18next'

import { type ListingStep, LISTING_STEPS } from '@/lib/event-submission'
import { tv } from '@/styles/tv'

const LABELS: Record<(typeof LISTING_STEPS)[number], TranslationKey> = {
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
export function StepProgress({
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
    <nav aria-label={t('submit.chrome.progress_label')}>
      <ol className="grid grid-cols-4 gap-1.5">
        {LISTING_STEPS.map((step, index) => {
          const here = index === current
          const slots = progress({ reached: index <= current, here })
          const bar = (
            <>
              <span aria-hidden className={slots.bar()} />
              <span className={slots.label()}>{t(LABELS[step])}</span>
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
