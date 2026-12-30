import type { ComponentType } from 'react'

// The interfaces every atom shares, declared once so a name means one thing everywhere
// (DESIGN_SYSTEM.md § Props). An atom spreads the ones it has into its own props type.

/**
 * A glyph passed as a component (`icon={Check}`): any Lucide icon, or one from `atoms/Icons`.
 * The atom draws it through `Glyph`, at 1em of the glyph's own font size.
 */
export type IconType = ComponentType<{ className?: string; 'aria-hidden'?: boolean }>

/** The palette roles a control or a link can take. */
export type ColorRole = 'primary' | 'secondary' | 'contrast' | 'neutral'

/** An input that reports its value, never an event. Native `Input` and `Textarea` are the DOM's. */
export type ValueProps<T> = {
  /** The parent-owned value. Pair it with `onChange`. */
  value?: T
  /** The starting value of an uncontrolled input. */
  defaultValue?: T
  /** Called with the new value. */
  onChange?: (value: T) => void
  onBlur?: () => void
}

/** An on/off input. */
export type CheckedProps = {
  /** The parent-owned state. Pair it with `onChange`. */
  checked?: boolean
  /** The starting state of an uncontrolled input. */
  defaultChecked?: boolean
  /** Called with the new state. */
  onChange?: (checked: boolean) => void
}

/** The two states every input draws the same way. */
export type FieldStateProps = {
  disabled?: boolean
  /** Draws the danger colours and sets `aria-invalid`, to flag a validation error. */
  invalid?: boolean
}

/** How an input is named and described; inside an `InputField` it takes them from the field. */
export type FieldAriaProps = {
  id?: string
  name?: string
  'aria-label'?: string
  'aria-labelledby'?: string
  'aria-describedby'?: string
  'aria-required'?: boolean
}

/** Anything that opens: controlled through `open`, or left to itself from `defaultOpen`. */
export type OpenProps = {
  /** The parent-owned open state. Pair it with `onOpenChange`. */
  open?: boolean
  /** Whether it starts open, when nothing controls it. */
  defaultOpen?: boolean
  /** Called with the new state, from every way it opens or closes. */
  onOpenChange?: (open: boolean) => void
}

/** One choice in a `Select`, `RadioGroup` or `ToggleGroup`. */
export type ChoiceOption<T extends string = string> = {
  value: T
  /** What the choice says. */
  label: string
  /** A line under the label that says what the choice means. */
  hint?: string
  /** A glyph drawn before the label. */
  icon?: IconType
  /** A tooltip for a label that is an abbreviation. Never a substitute for the visible name. */
  title?: string
  /** A live count, shown quietly at the choice's end. */
  count?: number
  disabled?: boolean
}
