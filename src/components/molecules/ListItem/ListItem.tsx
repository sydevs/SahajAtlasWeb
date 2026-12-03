import type { ReactNode } from 'react'

import { ListRow } from '@/components/molecules/List/List'
import { tv } from '@/styles/tv'

/** Where the row goes, or what it does in place: a link or a button, in the same chrome. */
type ListItemTarget = { href: string; onClick?: never } | { onClick: () => void; href?: never }

export type ListItemProps = ListItemTarget & {
  label: string
  /** A short line under the label, for a row whose label alone does not say what it leads to. */
  description?: string
  /** How many classes the row leads to; left out where the row is one class. */
  count?: number
  /**
   * Leading glyph. This is named, not `children`, because its position is
   * load-bearing. It renders in a fixed slot before the label, not as
   * body content. The slot owns the size and spacing, so every row lines
   * up whatever the glyph is, such as a country flag or the
   * online-classes figure, and callers pass the bare glyph.
   */
  icon?: ReactNode
  /** A short tag after the label, such as an online class's "Online" chip. */
  tag?: ReactNode
  /**
   * A way to do something rather than a place to go: the add-a-class row that ends a list. It
   * sets itself off from the rows above with a line, draws its glyph in a tinted circle, and
   * keeps its description at the body weight.
   */
  action?: boolean
}

const item = tv({
  slots: {
    row: 'min-h-14 py-3',
    // One 24px slot at every width, so a flag row is no taller than a plain one.
    icon: 'me-3 flex h-6 w-6 shrink-0 items-center justify-center',
    label: 'flex-grow text-lg',
    description: 'text-sm text-gray-11',
  },
  variants: {
    action: {
      true: {
        // Square, so the line runs straight to both ends rather than following the row's radius.
        row: 'rounded-none border-t border-divider',
        icon: 'size-9 rounded-full bg-primary-3 text-primary-11',
        // A size under a place row's, so a long place name rarely wraps the call to action.
        label: 'text-sm font-semibold',
        description: 'text-xs font-normal',
      },
    },
  },
})

/**
 * A row in a list: the country to region to area drill-down, the online-classes
 * entry that belongs to no region, a class in the calendar's lists (its name,
 * then its time and town), and an answer that opens its own step (`onClick`).
 * One component covers all of them. Only the glyph, the line under the label
 * and the count vary.
 */
export function ListItem({
  label,
  description,
  count,
  icon,
  tag,
  action = false,
  ...target
}: ListItemProps) {
  const slots = item({ action })

  return (
    <ListRow className={slots.row()} {...target}>
      {icon && <span className={slots.icon()}>{icon}</span>}
      <div className={slots.label()}>
        {label}
        {tag && <span className="ms-2 inline-flex align-middle">{tag}</span>}
        {description && <div className={slots.description()}>{description}</div>}
      </div>
      {/* The count steps down from the title, and ListRow's chevron one
          step further. The count is still information, so it keeps
          gray-11, the ramp's readable low-contrast TEXT step — gray-10 is
          a hover solid and measured under 4.5:1 here (#432). The title
          stays `text-foreground` (gray-12), the loudest thing in the row. */}
      {count !== undefined && <div className="me-1 text-end text-sm text-gray-11">{count}</div>}
    </ListRow>
  )
}
