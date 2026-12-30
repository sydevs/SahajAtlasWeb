import type { IconType } from '@/components/atoms/props'

import { CircleFlag } from 'react-circle-flags'

import { Chip } from '@/components/atoms/Chip'
import { Glyph } from '@/components/atoms/Icons'
import { FLAG_CDN_URL } from '@/lib/flag-cdn'
import { ListRow } from '@/components/molecules/List/List'
import { tv } from '@/styles/tv'

/** Where the row goes, or what it does in place: a link or a button, in the same chrome. */
type ListItemTarget =
  | {
      /** Where the row goes. */
      href: string
      onClick?: never
    }
  | { onClick: () => void; href?: never }

export type ListItemProps = ListItemTarget & {
  /** The place, class or answer the row leads to. */
  label: string
  /** A short line under the label. */
  description?: string
  /** The glyph before the label, drawn in a fixed slot that owns its spacing and default size. */
  icon?: IconType
  /** The country whose round flag leads the row, in place of an `icon`. */
  flag?: string
  /** A short word after the label, drawn as a chip: "Online". */
  tag?: string
  /** How many classes the row leads to. */
  count?: number
  /** Styles the row as a way to do something, set off by a line, not a place to go. */
  action?: boolean
  /** Extra classes for the row; `icon:text-[24px]` changes the glyph. */
  className?: string
}

const item = tv({
  slots: {
    row: 'min-h-14 py-3',
    // One 24px slot at every width, so a flag row is no taller than a plain one.
    icon: 'me-3 flex h-6 w-6 shrink-0 items-center justify-center text-[20px]',
    label: 'flex-grow text-lg',
    description: 'text-sm text-gray-11',
  },
  variants: {
    action: {
      true: {
        // Square, so the line runs straight to both ends rather than following the row's radius.
        row: 'rounded-none border-t border-divider',
        icon: 'size-9 rounded-full bg-primary-3 text-[18px] text-primary-11',
        // A size under a place row's, so a long place name rarely wraps the call to action.
        label: 'text-sm font-semibold',
        description: 'text-xs font-normal',
      },
    },
  },
})

/**
 * The content of one `ListRow`: label, optional glyph or flag, description, tag and count. Radix
 * has no list primitive, so this is ours. It covers the country to region to area drill-down, the online-classes
 * entry that belongs to no region, a class in the calendar's lists (its name,
 * then its time and town), and an answer that opens its own step (`onClick`).
 * One component covers all of them. Only the glyph, the line under the label
 * and the count vary. For one class's own card, use `EventCard`.
 */
export function ListItem({
  label,
  description,
  icon,
  flag,
  tag,
  count,
  action = false,
  className,
  ...target
}: ListItemProps) {
  const slots = item({ action })

  return (
    <ListRow className={slots.row({ className })} {...target}>
      {(icon || flag) && (
        <span className={slots.icon()}>
          {flag ? (
            <CircleFlag
              cdnUrl={FLAG_CDN_URL}
              className="h-full w-full rounded-full border border-divider bg-divider"
              countryCode={flag}
              // Our own origin serves the SVG, but it still gets no host-page referrer.
              referrerPolicy="no-referrer"
            />
          ) : (
            icon && <Glyph icon={icon} />
          )}
        </span>
      )}
      <div className={slots.label()}>
        {label}
        {tag && (
          <span className="ms-2 inline-flex align-middle">
            <Chip>{tag}</Chip>
          </span>
        )}
        {description && <div className={slots.description()}>{description}</div>}
      </div>
      {/* The count steps down from the title, and ListRow's chevron one step further. The count
          is still information, so it keeps gray-11, the ramp's readable low-contrast TEXT step —
          gray-10 is a hover solid and measured under 4.5:1 here (#432). The title stays gray-12. */}
      {count !== undefined && <div className="me-1 text-end text-sm text-gray-11">{count}</div>}
    </ListRow>
  )
}
