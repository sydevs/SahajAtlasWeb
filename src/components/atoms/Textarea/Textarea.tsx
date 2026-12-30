import type { FieldStateProps } from '@/components/atoms/props'

import { type ComponentProps, type CSSProperties } from 'react'

import { useFieldControl } from '@/components/atoms/field-context'
import { fieldChrome } from '@/components/atoms/Select'

// The sibling of the Input atom, so a form's inputs and textareas share one recipe
// (`fieldChrome`, `multiline`). It takes a ref for react-hook-form, and grows with its text from
// `rows` lines (the `field-rows` utility).
//
// Grammarly is off: its injected styling, out of our reach, broke a field's layout as a visitor
// typed.
export type TextareaProps = ComponentProps<'textarea'> & FieldStateProps

/**
 * A multiline text field on the shared field chrome, growing with its text from `rows` lines.
 * Use it for free text such as a note or a description, and give it an `aria-label` or a
 * `<label>`. For one line use `Input`.
 */
export function Textarea({
  invalid: ownInvalid,
  className,
  rows,
  style,
  ref,
  ...props
}: TextareaProps) {
  const { invalid, highlight, ...wiring } = useFieldControl({ ...props, invalid: ownInvalid })

  return (
    <textarea
      ref={ref}
      aria-invalid={invalid || undefined}
      className={fieldChrome({ invalid, highlight, multiline: true, className })}
      data-enable-grammarly="false"
      data-gramm="false"
      data-gramm_editor="false"
      rows={rows}
      style={{ '--sy-field-rows': rows, ...style } as CSSProperties}
      {...props}
      {...wiring}
    />
  )
}
