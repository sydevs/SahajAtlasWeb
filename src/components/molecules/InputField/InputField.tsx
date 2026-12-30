import { type ReactNode, useId } from 'react'
import clsx from 'clsx'
import { useTranslation } from 'react-i18next'
import { TriangleAlert } from 'lucide-react'

import { FieldContext, type FieldContextValue } from '@/components/atoms/field-context'

export type InputFieldProps = {
  /**
   * The question the field asks. Leave it out where the control draws its own text, as a
   * `Checkbox` with children does.
   */
  label?: string
  /** Supporting copy under the control, which an error replaces while it shows. */
  help?: string
  /** A caution that never blocks, in the warning colour. It takes the help's place. */
  warning?: string
  /** What is wrong with the answer. */
  error?: string
  /** The input the field wires: an atom, or a custom control that reads `useField`. */
  children: ReactNode
  /** A control in the label's row, such as a filter question's Clear. */
  action?: ReactNode
  /**
   * Marks the answer as needed. A field without it says "(optional)".
   * ⚠ The form's own validation must agree — a field that may be sent empty but says nothing, or
   * one marked optional that refuses empty, tells the viewer something false.
   */
  required?: boolean
  /**
   * Stops the error announcing itself when it appears (`role="alert"`).
   * ⚠ Set it for a form that validates as the viewer types, or a reader is interrupted
   * to report a half-typed field.
   */
  silent?: boolean
  /**
   * Leaves the "(optional)" suffix off a label the form does not require, for a question that is
   * neither needed nor optional — a search filter.
   */
  unmarked?: boolean
  /** Tints the resting control, which the search filters set for a question holding an answer. */
  highlight?: boolean
  /** The control's `name`: keys the ids of its label, help and error, which are then stable. */
  name?: string
}

/**
 * Label, input, and help or error: the shell every form shares, so the optional marker, the
 * help-or-error precedence and the `aria-describedby` wiring are defined once. Wrap every input in
 * one and pass the input no `id`, `htmlFor`, `invalid` or `aria-*`: it reads them from the field.
 *
 * ```tsx
 * <InputField error={error} help={help} label="Email" name="email">
 *   <Input type="email" />
 * </InputField>
 * ```
 */
export function InputField({
  label,
  required = false,
  help,
  warning,
  error,
  silent = false,
  name,
  unmarked = false,
  action,
  highlight,
  children,
}: InputFieldProps) {
  const { t } = useTranslation()
  const generated = useId()
  const id = name ?? generated
  const labelId = label ? `${id}-label` : undefined
  const helpId = `${id}-help`
  const errorId = `${id}-error`
  // A warning stands beside an error, which only replaces the help: each says something the other
  // does not.
  const note = warning ?? (error ? null : help)
  const wiring: FieldContextValue = {
    id,
    labelId,
    describedBy: [note && helpId, error && errorId].filter(Boolean).join(' ') || undefined,
    invalid: Boolean(error),
    required,
    highlight,
  }

  const heading = label && (
    <label className="text-sm font-medium" htmlFor={id} id={labelId}>
      {label}
      {!unmarked && !required && (
        <span className="font-normal text-gray-11"> ({t('common.chrome.optional')})</span>
      )}
    </label>
  )

  return (
    <FieldContext value={wiring}>
      <div className="flex min-w-0 flex-col gap-1">
        {/* ⚠ The extra space under an action's row on a touch screen is not spacing taste: its
            invisible 44px tap area (#432) reaches down toward the control, which would take
            those taps. */}
        {action ? (
          <div className="flex items-baseline justify-between gap-2 pointer-coarse:mb-2">
            {heading}
            {action}
          </div>
        ) : (
          heading
        )}
        {children}
        {/* Two jobs, and not the same one (issue #102). `id` is the aria-describedby target, so
            the error announces WITH the field a reader is standing on; `role="alert"` covers the
            rest, the fields further down that also failed (WCAG 4.1.3). It is no chatterbox
            because it mounts only while `error` is set, and a live region speaks on MUTATION. */}
        {error && (
          <span className="text-xs text-danger-11" id={errorId} role={silent ? undefined : 'alert'}>
            {error}
          </span>
        )}
        {/* Polite, so a warning that appears as the visitor types is heard once they pause. A
            warning takes the contrast colour and a mark, never the error's red: it never stops the
            form. */}
        {note && (
          <span
            aria-live="polite"
            className={clsx('text-xs', warning ? 'flex gap-1 text-contrast-11' : 'text-gray-11')}
            id={helpId}
          >
            {warning && <TriangleAlert aria-hidden className="mt-px shrink-0" size={13} />}
            {note}
          </span>
        )}
      </div>
    </FieldContext>
  )
}
