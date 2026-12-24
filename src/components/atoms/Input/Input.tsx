import { type ComponentProps } from 'react'

import { fieldChrome } from '@/components/atoms/Select'

// It replaces hand-rolled `<input>` and `fieldChrome(...)` call sites, and takes a ref so
// react-hook-form's `register` works.
export type InputProps = Omit<ComponentProps<'input'>, 'size'> & {
  /** Draws the danger border and sets `aria-invalid`. Pair it with an `aria-describedby`. */
  isInvalid?: boolean
  /** Primary-tints the field, to flag an active filter. */
  highlight?: boolean
}

/**
 * A native text input on the shared field chrome, for the registration form and the filter date
 * bounds. It renders a bare `<input>` and takes its name from the caller, so give it an
 * `aria-label` or a `<label>`. For a choice among fixed options use `Select`, and for several
 * lines of text `Textarea`.
 */
export function Input({ isInvalid, highlight, className, ref, ...props }: InputProps) {
  return (
    <input
      ref={ref}
      aria-invalid={isInvalid || undefined}
      className={fieldChrome({ isInvalid, highlight, className })}
      {...props}
    />
  )
}
