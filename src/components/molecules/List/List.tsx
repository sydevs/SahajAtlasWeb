import type { ReactNode } from 'react'

import { ChevronRight } from 'lucide-react'

import { Link, type LinkProps } from '@/components/atoms/Link'
import { tv } from '@/styles/tv'

// One recipe, one constant for the row's chrome and gutter — hand-kept copies drifted and region
// rows lost their `active:` press state; change the gutter here and the divider follows. The inset
// is that gutter but never under 12px: inline the gutter is 0, and a row whose hover reached its
// text would look cut off. `max()` in an arbitrary value — a theme token resolves at 24px instead.

const listRow = tv({
  slots: {
    row: 'flex items-center px-[max(var(--spacing-gutter),12px)] text-inherit transition-colors hover:bg-primary-2 active:bg-primary-3 dark:hover:bg-gray-3 dark:active:bg-gray-4',
    // The chevron only restates what tapping the row already does, so it
    // sits a step below the quietest text in any row (gray-11, #432).
    chevron: 'text-gray-9 rtl:-scale-x-100',
  },
})

const { row, chevron } = listRow()

/** A row that answers a question in place rather than going somewhere: a button, not a link. */
type ButtonRowProps = {
  href?: never
  children?: ReactNode
  onClick: () => void
  className?: string
}

export type ListRowProps = LinkProps | ButtonRowProps

/**
 * The linked or pressable row of a `List`, with its chevron, which flips in RTL. It is the shell
 * every card renders its content into: an `<li>` wrapping the Link, so each row is a valid direct
 * child of the `<ul>` (#65), and the hover and press feedback, gutter and chevron stay identical
 * across row types. Anchor props (handlers, `data-*`) pass through to the Link. Given `onClick`
 * instead of `href`, the row is a button in the same chrome. Radix has no list primitive. For a
 * row's content, use `ListItem`.
 */
export function ListRow(props: ListRowProps) {
  if (props.href === undefined) {
    const { className, children, onClick } = props

    return (
      <li>
        <button
          data-vaul-no-drag
          className={row({
            className: ['w-full gap-1 rounded-lg text-start focus-ring', className],
          })}
          type="button"
          onClick={onClick}
        >
          {children}
          <ChevronRight aria-hidden className={chevron()} size={20} />
        </button>
      </li>
    )
  }

  const { className, children, ...link } = props

  return (
    <li>
      <Link className={row({ className })} {...link}>
        {children}
        <ChevronRight className={chevron()} size={20} />
      </Link>
    </li>
  )
}

// The divider draws here, so cards carry no border of their own and mixed region and event lists
// stay uniform: a ::before on every child `<li>` EXCEPT the first separates cards without trailing
// after the last. Its inset matches the row's, so the line stops short of the edges while each
// card's hover background still bleeds the full width.
const DIVIDER =
  "[&>*+*]:relative [&>*+*]:before:absolute [&>*+*]:before:inset-x-[max(var(--spacing-gutter),12px)] [&>*+*]:before:top-0 [&>*+*]:before:border-t [&>*+*]:before:border-divider [&>*+*]:before:content-['']"

export type ListProps = {
  children: ReactNode
}

/**
 * The `<ul>` with dividers: a full-width list a drawer body holds, taking `ListItem` or `EventCard`
 * rows and drawing the divider between them. The drawer body is the scroll container, so this adds no
 * scroll of its own. For a row of your own, build it on `ListRow`.
 */
// The `list-none`, `m-0` and `p-0` resets deliberately duplicate preflight. The host-typography
// hazard they were defence against is unreachable — a host selector cannot match inside the
// embed's shadow root (#236), and the boundary-less builds have no host page. What they still buy
// is independence from preflight, which resets `ol, ul, menu` and not `li`: stated at class level
// they out-specify any element rule a third-party sheet we `@import` carries, and
// `[&>li]:list-none` states it on the `<li>` rather than inheriting it.
export function List({ children }: ListProps) {
  return (
    <ul
      className={`m-0 scroll-m-0 scroll-p-0 list-none overflow-y-auto p-0 [&>li]:list-none ${DIVIDER}`}
    >
      {children}
    </ul>
  )
}
