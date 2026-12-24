import { type ReactNode } from 'react'
import clsx from 'clsx'
import { useTranslation } from 'react-i18next'
import { TriangleAlert } from 'lucide-react'

/**
 * The `aria-describedby` target for a field's error text. The id
 * convention lives here alone, so a field and the control pointing at it
 * cannot drift apart. Pass the same `htmlFor` or control name to both.
 */
export const fieldErrorId = (name?: string) => (name ? `${name}-error` : undefined)

/**
 * The `aria-describedby` target for a field's help text. Help is a hint
 * the control must carry too. "Optional, we can only reply if you fill
 * this in" is exactly the sort of thing a screen-reader user needs, and a
 * sighted one gets for free. So it is addressable on the same convention
 * as the error.
 */
export const fieldHelpId = (name?: string) => (name ? `${name}-help` : undefined)

/**
 * The id of a group's legend, which its control names itself by (`aria-labelledby`). A radio
 * group inside a fieldset is otherwise a nameless group within a named one.
 */
export const fieldLabelId = (name?: string) => (name ? `${name}-label` : undefined)

/**
 * What a field hands its control, so the control is wired to the label, the help and the error
 * by the field itself rather than by each caller: spread it onto any form atom.
 */
export type FieldControlProps = {
  /** The control's id, matching the label's `htmlFor`. Absent for a group. */
  id?: string
  /** A group's legend, which names it. Absent for a single control, which its label names. */
  'aria-labelledby'?: string
  /** The help or the error, whichever shows. */
  'aria-describedby'?: string
  'aria-required'?: true
  isInvalid: boolean
}

/**
 * A single control is named by its `<label>` and keyed by its id (`htmlFor`). A control that
 * labels itself — a checkbox — passes `name` instead, which keys the help and error ids only.
 * A group of controls with no single id — a choice of cards, a row of days — is a `fieldset`
 * named by its legend, and must pass `name`: it keys the legend, help and error ids.
 */
type FieldTarget =
  | {
      as?: undefined
      /** The id of the single control, which the label points at. */
      htmlFor?: string
      /** Keys the help and error ids of a control that labels itself, so has no `htmlFor`. */
      name?: string
    }
  | {
      /** Makes the field a group of choices, named by its legend. */
      as: 'fieldset'
      /** Keys the legend, help and error ids of the group, which has no single id. */
      name: string
      htmlFor?: never
    }

/**
 * Every form field is needed unless it says otherwise: a needed field carries no marker and its
 * control is `aria-required`, one that may be left empty says "(optional)". ⚠ The form's own
 * validation must agree — a field without `optional` that may be sent empty, or one with it that
 * refuses empty, tells the viewer something false. A filter's question is `filter`: never either.
 */
type FieldNeed =
  | {
      /** Marks a field that may be left empty. */
      optional?: boolean
      filter?: never
    }
  | {
      /** Marks a filter's question, which is neither needed nor optional. */
      filter: true
      optional?: never
    }

export type FormFieldProps = FieldTarget &
  FieldNeed & {
    /** The question the field asks. */
    label: ReactNode
    /** Supporting copy under the control, which an error replaces while it shows. */
    help?: ReactNode
    /** A caution that never blocks, in the warning colour. It takes the help's place. */
    warning?: ReactNode
    /** What is wrong with the answer. */
    error?: ReactNode
    /**
     * Whether the error announces itself when it appears (`role="alert"`).
     * ⚠ Turn it off for a form that validates as the viewer types, or a reader is interrupted
     * to report a half-typed field.
     */
    announceError?: boolean
    /** A small link at the end of the label row that resets just this field. */
    clear?: { label: string; active: boolean; onClear: () => void }
    /** The control, or a function that receives its wiring ({@link FieldControlProps}). */
    children: ReactNode | ((control: FieldControlProps) => ReactNode)
  }

/**
 * Label, control, and help or error: the shared shell for every form, a molecule rather than a copy
 * per form so the optional marker, the help-or-error precedence and above all the
 * `aria-describedby` id convention are defined once. `as="fieldset"` names a group by its legend.
 * A `clear` link stays in its place, hidden, while its field is empty, so it never moves the row.
 *
 * ```tsx
 * <FormField error={error} help={help} htmlFor="email" label="Email">
 *   {(control) => <Input {...control} type="email" />}
 * </FormField>
 * ```
 */
export function FormField({
  label,
  optional,
  filter,
  help,
  warning,
  error,
  htmlFor,
  as,
  name,
  children,
  announceError = true,
  clear,
}: FormFieldProps) {
  const { t } = useTranslation()
  const group = as === 'fieldset'
  const key = htmlFor ?? name
  // A warning stands beside an error, which only replaces the help: each says something the other
  // does not.
  const note = warning ?? (error ? null : help)
  const showHelp = Boolean(note)
  const control: FieldControlProps = {
    id: group ? undefined : htmlFor,
    'aria-labelledby': group ? fieldLabelId(key) : undefined,
    'aria-describedby':
      [showHelp && fieldHelpId(key), Boolean(error) && fieldErrorId(key)]
        .filter(Boolean)
        .join(' ') || undefined,
    'aria-required': optional || filter ? undefined : true,
    isInvalid: Boolean(error),
  }
  const caption = (
    <>
      {label}
      {optional && (
        <span className="font-normal text-gray-11"> ({t('common.chrome.optional')})</span>
      )}
    </>
  )
  const Root = group ? 'fieldset' : 'div'

  // Outside the legend, so the group's name stays the question alone. It is HIDDEN, never
  // unmounted, while the field is empty: `visibility: hidden` also takes it out of the tab order
  // and the accessibility tree, and the row keeps its height.
  const clearButton = clear && (
    <button
      data-vaul-no-drag
      className={clsx(
        'touch-target relative shrink-0 text-xs font-medium text-primary-11 focus-ring hover:underline',
        !clear.active && 'invisible',
      )}
      type="button"
      onClick={clear.onClear}
    >
      {clear.label}
    </button>
  )
  // ⚠ The extra space under a row with a Clear on a touch screen is not spacing taste: the Clear's
  // invisible 44px tap area (#432) reaches down toward the control, which would take those taps.
  const labelRow = 'flex items-baseline justify-between gap-2 pointer-coarse:mb-2'

  return (
    <Root className="flex min-w-0 flex-col gap-1">
      {group &&
        (clear ? (
          // A legend cannot hold the Clear, so it names the group off screen and the row beside
          // the Clear shows the same words.
          <>
            <legend className="sr-only" id={fieldLabelId(key)}>
              {caption}
            </legend>
            <div className={labelRow}>
              <span aria-hidden className="text-sm font-medium">
                {caption}
              </span>
              {clearButton}
            </div>
          </>
        ) : (
          // A legend sits outside the fieldset's flex flow, so it spaces itself.
          <legend className="mb-1 text-sm font-medium" id={fieldLabelId(key)}>
            {caption}
          </legend>
        ))}
      {/* A control that labels itself (no `htmlFor`) already shows the label beside it. */}
      {!group &&
        (htmlFor || clear) &&
        (clear ? (
          <div className={labelRow}>
            {htmlFor ? (
              <label className="text-sm font-medium" htmlFor={htmlFor}>
                {caption}
              </label>
            ) : (
              <span />
            )}
            {clearButton}
          </div>
        ) : (
          <label className="text-sm font-medium" htmlFor={htmlFor}>
            {caption}
          </label>
        ))}
      {typeof children === 'function' ? children(control) : children}
      {/* Two jobs, and not the same one (issue #102). `id` is the aria-describedby target, so
          the error announces WITH the field a reader is standing on; `role="alert"` covers the
          rest, the fields further down that also failed (WCAG 4.1.3). It is no chatterbox
          because it mounts only while `error` is set, and a live region speaks on MUTATION. */}
      {error && (
        <span
          className="text-xs text-danger-11"
          id={fieldErrorId(key)}
          role={announceError ? 'alert' : undefined}
        >
          {error}
        </span>
      )}
      {/* Polite, so a warning that appears as the visitor types is heard once they pause. A
          warning takes the contrast colour and a mark, never the error's red: it never stops the
          form. */}
      {showHelp && (
        <span
          aria-live="polite"
          className={clsx('text-xs', warning ? 'flex gap-1 text-contrast-11' : 'text-gray-11')}
          id={fieldHelpId(key)}
        >
          {warning && <TriangleAlert aria-hidden className="mt-px shrink-0" size={13} />}
          {note}
        </span>
      )}
    </Root>
  )
}
