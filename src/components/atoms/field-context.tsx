import type { FieldAriaProps, FieldStateProps } from '@/components/atoms/props'

import { type ReactNode, createContext, useContext } from 'react'

/**
 * What a field hands the input inside it, so no caller spreads wiring onto a control. It lives
 * with the atoms, which read it, so none imports the molecule that provides it.
 */
export type FieldContextValue = {
  /** The control's id, which the field's label points at. */
  id?: string
  /** The id of the field's label, which names a group of controls. */
  labelId?: string
  /** The ids of the help or warning and the error that show. */
  describedBy?: string
  /** Whether the field shows an error. */
  invalid?: boolean
  /** Whether the answer is needed. A filter's question is neither needed nor optional. */
  required?: boolean
  /** Tints the resting control, to flag a filter that is in use. */
  highlight?: boolean
}

export const FieldContext = createContext<FieldContextValue | null>(null)

const NONE: FieldContextValue = {}

/** The enclosing field's wiring, or nothing outside one. */
export const useField = (): FieldContextValue => useContext(FieldContext) ?? NONE

type Explicit = Pick<FieldAriaProps, 'aria-describedby'> &
  Pick<FieldStateProps, 'invalid'> & {
    /** A native element's own type, which also takes the strings. */
    'aria-required'?: boolean | 'true' | 'false'
  }

/**
 * A single control's wiring: its own props where it has them, else the field's. Spread the
 * result's `id`, `aria-describedby`, `aria-required` and `invalid` on the control.
 */
export function useFieldControl(props: Explicit & Pick<FieldAriaProps, 'id'>) {
  const field = useField()

  return {
    id: props.id ?? field.id,
    'aria-describedby': props['aria-describedby'] ?? field.describedBy,
    'aria-required': props['aria-required'] ?? (field.required ? true : undefined),
    invalid: props.invalid ?? field.invalid,
    highlight: field.highlight,
  }
}

/**
 * A group's wiring. The field's label names it (`aria-labelledby`) unless the group has a name of
 * its own, and the label's `for` stays unmatched: nothing in a group is the label's control.
 */
export function useFieldGroup(
  props: Explicit & Pick<FieldAriaProps, 'aria-label' | 'aria-labelledby'>,
) {
  const field = useField()
  const own = props['aria-labelledby'] ?? (props['aria-label'] ? undefined : field.labelId)

  return {
    'aria-labelledby': own,
    'aria-describedby': props['aria-describedby'] ?? field.describedBy,
    'aria-required': props['aria-required'] ?? (field.required ? true : undefined),
    invalid: props.invalid ?? field.invalid,
    highlight: field.highlight,
  }
}

/** Ends the field for what is drawn inside: a panel or a list of options is not its control. */
export function FieldEnd({ children }: { children: ReactNode }) {
  return <FieldContext value={null}>{children}</FieldContext>
}

/**
 * A hand-rolled control that is one group of parts — a place search, a dropdown of options —
 * named by the field's label and drawn in `className`.
 */
export function FieldGroup({ className, children }: { className?: string; children: ReactNode }) {
  const { labelId } = useField()

  return (
    <div aria-labelledby={labelId} className={className} role="group">
      {children}
    </div>
  )
}
