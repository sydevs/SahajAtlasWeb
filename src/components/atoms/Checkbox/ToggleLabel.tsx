import { type ReactNode } from 'react'
import clsx from 'clsx'

type ToggleLabelProps = {
  /** The text after the control. With none, the control renders bare and takes `className`. */
  content?: ReactNode
  children: (controlClass: string | undefined) => ReactNode
  disabled?: boolean
  className?: string
}

/** The label row `Checkbox` and `Switch` share, so the two wrap and dim their text alike. */
export function ToggleLabel({ content, disabled, className, children }: ToggleLabelProps) {
  if (!content) return children(className)

  // The label isn't a Radix part, so it has no `data-disabled` to key off and reads the prop.
  return (
    <label
      className={clsx(
        // The row is the tap target — the label activates the control it wraps — so it holds
        // the 44px floor on a touch screen, which also keeps the control's own area inside
        // the row rather than over the one above (#432).
        // ⚠ `align-middle`: an `inline-flex` row sits on its first item's baseline, and the
        // box's baseline moves when the check glyph appears, so a tick shifted the row ~2px.
        'inline-flex items-center gap-2 align-middle pointer-coarse:min-h-11',
        disabled ? 'cursor-not-allowed text-gray-11' : 'cursor-pointer',
        className,
      )}
    >
      {children(undefined)}
      <span className="text-sm">{content}</span>
    </label>
  )
}
