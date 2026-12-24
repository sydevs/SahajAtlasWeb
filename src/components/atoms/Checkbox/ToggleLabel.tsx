import { type ReactNode } from 'react'
import clsx from 'clsx'

type ToggleLabelProps = {
  /** The text after the control. With none, the control renders bare and takes `className`. */
  label?: ReactNode
  disabled?: boolean
  className?: string
  children: (controlClass: string | undefined) => ReactNode
}

/** The label row `Checkbox` and `Switch` share, so the two wrap and dim their text alike. */
export function ToggleLabel({ label, disabled, className, children }: ToggleLabelProps) {
  if (!label) return children(className)

  // The label isn't a Radix part, so it has no `data-disabled` to key off and reads the prop.
  return (
    <label
      className={clsx(
        // The row is the tap target — the label activates the control it wraps — so it holds
        // the 44px floor on a touch screen, which also keeps the control's own area inside
        // the row rather than over the one above (#432).
        'inline-flex items-center gap-2 pointer-coarse:min-h-11',
        disabled ? 'cursor-not-allowed text-gray-11' : 'cursor-pointer',
        className,
      )}
    >
      {children(undefined)}
      <span className="text-sm">{label}</span>
    </label>
  )
}
