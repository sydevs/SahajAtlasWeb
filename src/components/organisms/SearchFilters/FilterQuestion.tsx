import { type ReactNode, useId } from 'react'
import clsx from 'clsx'
import { useTranslation } from 'react-i18next'

import { FieldContext, useField } from '@/components/atoms/field-context'

type FilterQuestionProps = {
  /** The question the filter asks. */
  label: string
  /** The input that answers it. */
  children: ReactNode
  /** The question has an answer, so its Clear shows. */
  active: boolean
  /** Resets just this question. */
  onClear: () => void
}

/**
 * One filter question: a label with a Clear for its answer, over the input that answers it. It is
 * the filters' own field, which `InputField` is not: a filter is neither needed nor optional, has
 * no help or error, and its Clear stays in its place, hidden, while the answer is empty.
 */
export function FilterQuestion({ label, active, onClear, children }: FilterQuestionProps) {
  const { t } = useTranslation()
  const labelId = `${useId()}-label`

  return (
    <FieldContext value={{ labelId, required: false, highlight: active }}>
      <div className="flex min-w-0 flex-col gap-1">
        {/* ⚠ The extra space under the row on a touch screen is not spacing taste: the Clear's
            invisible 44px tap area (#432) reaches down toward the control, which would take those
            taps. Hidden, never unmounted: `visibility: hidden` also takes it out of the tab order. */}
        <div className="flex items-baseline justify-between gap-2 pointer-coarse:mb-2">
          <span className="text-sm font-medium" id={labelId}>
            {label}
          </span>
          <button
            data-vaul-no-drag
            className={clsx(
              'touch-target relative shrink-0 text-xs font-medium text-primary-11 focus-ring hover:underline',
              !active && 'invisible',
            )}
            type="button"
            onClick={onClear}
          >
            {t('filters.chrome.clear_question')}
          </button>
        </div>
        {children}
      </div>
    </FieldContext>
  )
}

/**
 * One part of a question saying for itself whether its answer is in use, where the question holds
 * two: a date range tints only the bound that is set.
 */
export function Highlight({ active, children }: { active: boolean; children: ReactNode }) {
  const field = useField()

  return <FieldContext value={{ ...field, highlight: active }}>{children}</FieldContext>
}
