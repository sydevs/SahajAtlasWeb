import type { FieldStateProps } from '@/components/atoms/props'

import { type ComponentProps } from 'react'

import { useFieldControl } from '@/components/atoms/field-context'
import { fieldChrome } from '@/components/atoms/Select'

// It replaces hand-rolled `<input>` and `fieldChrome(...)` call sites, and takes a ref so
// react-hook-form's `register` works.
export type InputProps = Omit<ComponentProps<'input'>, 'size'> & FieldStateProps

/**
 * A native text input on the shared field chrome, for the registration form and the filter date
 * bounds. It renders a bare `<input>` and takes its name from the caller, so give it an
 * `aria-label` or a `<label>`. For a choice among fixed options use `Select`, and for several
 * lines of text `Textarea`.
 */
export function Input({ invalid: ownInvalid, className, ref, ...props }: InputProps) {
  const { invalid, highlight, ...wiring } = useFieldControl({ ...props, invalid: ownInvalid })

  return (
    <input
      ref={ref}
      aria-invalid={invalid || undefined}
      className={fieldChrome({ invalid, highlight, className })}
      {...props}
      {...wiring}
    />
  )
}
