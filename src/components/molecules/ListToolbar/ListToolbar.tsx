import { type ReactNode } from 'react'

export type ListToolbarProps = {
  /** The Filters button and what follows it. */
  children?: ReactNode
}

/**
 * The controls row above a results list: a left-aligned Filters button, above the
 * ActiveFilterChips row. It only lays its children out. The views supply the controls, since the
 * Filters button drives the drawer stack, so the toolbar never imports them.
 */
// It has no vertical padding of its own. Its padding is the panel gutter less the ghost buttons'
// own `px-3`, so their content starts on the gutter, aligned with the `px-gutter` (`ListRow`) of
// the list rows below.
export function ListToolbar({ children }: ListToolbarProps) {
  return (
    <div className="flex items-center gap-2 px-[calc(var(--spacing-gutter)_-_12px)] py-1">
      {children}
    </div>
  )
}
