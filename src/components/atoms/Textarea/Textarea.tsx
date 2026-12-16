import { type ComponentProps, type CSSProperties } from 'react'

import { fieldChrome } from '@/components/atoms/Select'

// A native textarea on the shared field chrome (`fieldChrome`, `multiline` variant), the sibling
// of the Input atom so a form's inputs and textareas share one recipe. It takes a ref for
// react-hook-form, and grows with its text from `rows` lines (the `field-rows` utility).
//
// Grammarly is off: its injected styling, out of our reach, broke a field's layout as a visitor
// typed.
export type TextareaProps = ComponentProps<'textarea'> & {
  isInvalid?: boolean
  highlight?: boolean
}

export function Textarea({
  isInvalid,
  highlight,
  className,
  rows,
  style,
  ref,
  ...props
}: TextareaProps) {
  return (
    <textarea
      ref={ref}
      aria-invalid={isInvalid || undefined}
      className={fieldChrome({ isInvalid, highlight, multiline: true, className })}
      data-enable-grammarly="false"
      data-gramm="false"
      data-gramm_editor="false"
      rows={rows}
      style={{ '--sy-field-rows': rows, ...style } as CSSProperties}
      {...props}
    />
  )
}
