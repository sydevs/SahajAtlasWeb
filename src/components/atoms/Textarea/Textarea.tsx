import { type TextareaHTMLAttributes, forwardRef } from 'react'

import { fieldChrome } from '@/components/atoms/Select'

// A native textarea on the shared field chrome (`fieldChrome`, `multiline`
// variant). It is the textarea sibling of the Input atom, so a form's
// inputs and textareas share one recipe. It forwards its ref for
// react-hook-form. `isInvalid` swaps to danger and sets `aria-invalid`
// (pair it with an `aria-describedby` to the field's error text).
// `highlight` tints the field.
//
// The recipe's `field-sizing: content` ignores `rows`, so `rows` returns as
// a min-height: that many lines plus the recipe's 8px padding and 1px
// border on each side, in px because a host's root font size rescales `rem`.
//
// Grammarly stays off: with Safari's Grammarly failing to load its own
// stylesheets, the registration form's question field broke its layout as
// a visitor typed, and an extension's styling is out of our reach.
export type TextareaProps = TextareaHTMLAttributes<HTMLTextAreaElement> & {
  isInvalid?: boolean
  highlight?: boolean
}

/** The textarea element's own default, for a caller that gives no `rows`. */
const DEFAULT_ROWS = 2

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  { isInvalid, highlight, className, rows = DEFAULT_ROWS, style, ...props },
  ref,
) {
  return (
    <textarea
      ref={ref}
      aria-invalid={isInvalid || undefined}
      className={fieldChrome({ isInvalid, highlight, multiline: true, className })}
      data-enable-grammarly="false"
      data-gramm="false"
      data-gramm_editor="false"
      rows={rows}
      style={{ minHeight: `calc(${rows}lh + 18px)`, ...style }}
      {...props}
    />
  )
})
