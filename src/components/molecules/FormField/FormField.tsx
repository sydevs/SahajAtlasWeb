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
  | { as?: undefined; htmlFor?: string; name?: string }
  | { as: 'fieldset'; name: string; htmlFor?: never }

/**
 * Every form field is needed unless it says otherwise, so a needed field carries no marker and
 * its control is `aria-required`, while one that may be left empty says "(optional)" after its
 * label. ⚠ Whichever it says, the form's own validation must agree: a field without `optional`
 * that may be sent empty, or one with it that refuses empty, tells the viewer something false.
 *
 * A filter's question narrows a search rather than asking for an answer, so it is `filter`:
 * never marked and never required.
 */
type FieldNeed = { optional?: boolean; filter?: never } | { filter: true; optional?: never }

export type FormFieldProps = FieldTarget &
  FieldNeed & {
    label: ReactNode
    /** Supporting copy under the control. The error replaces it while one is showing. */
    help?: ReactNode
    /**
     * A caution that never blocks — a detail that looks misplaced, a date that looks unlikely. It
     * takes the help's place, in the warning colour, and an error takes its place in turn.
     */
    warning?: ReactNode
    error?: ReactNode
    /**
     * Whether the error announces itself when it appears (`role="alert"`).
     * This is on by default, because the failure this exists to prevent is
     * silence.
     *
     * Turn it OFF for a form that validates as the viewer types. A live
     * region speaks on mutation. So under `mode: 'onChange'`, the first
     * character of an email address summons an assertive "Enter a valid
     * email address" over whatever the reader was doing, an interruption
     * that reports nothing but a half-typed field. Such a form needs no
     * announcement anyway, if it gates its submit on validity, because it
     * has no failed submit to announce (`ReportIssueForm` is exactly that
     * shape).
     */
    announceError?: boolean
    /**
     * A small "Clear" link at the end of the label row, which resets just this field. Absent by
     * default. While `active` is false it is hidden but keeps its place, so it cannot move the row.
     */
    clear?: { label: string; active: boolean; onClear: () => void }
    /**
     * The control, or a function that receives its wiring ({@link FieldControlProps}) — the id,
     * `aria-labelledby`, `aria-describedby`, `aria-required` and `isInvalid` — so no caller
     * assembles them by hand.
     */
    children: ReactNode | ((control: FieldControlProps) => ReactNode)
  }

/**
 * Label, control, and help or error: the shared shell for every form in the app — the
 * registration form, the report-issue form and adding or correcting a class. It exists as a
 * molecule, instead of a copy per form, so the optional marker, the help-or-error precedence,
 * and above all the `aria-describedby` id convention are defined once.
 *
 * A single control is labelled by a `<label>`; a group (`as="fieldset"`) by a `<legend>`. Pass
 * the control as a function to receive its wiring:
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
      {/* Two jobs sit here, and they are not the same one (issue #102).

          `id` is the aria-describedby target. So the error announces WITH the
          field, instead of being a red border and a floating sentence a screen
          reader never connects to it. That only ever covers the field a reader
          is standing on.

          `role="alert"` covers the rest: the fields further down that also
          failed, that nobody is focused on, and that a viewer therefore has no
          way of learning about. Without it, a failed submit is silent for
          everything except wherever focus happens to land. That is WCAG 4.1.3,
          and the reason the default is on.

          What keeps it from becoming a per-keystroke chatterbox is WHEN this
          element exists, not a debounce. It mounts only while `error` is set.
          Under react-hook-form's default `mode: 'onSubmit'`, the first time that
          happens is a submit. Re-validation afterwards runs per-change, but a
          live region speaks on MUTATION. The same sentence in the same node is
          not a mutation, so typing stays silent until the message genuinely
          becomes a different sentence, which is worth hearing. Fixing the field
          unmounts it, which is silent too. A form that validates from the first
          keystroke breaks that property, and opts out above. */}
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
