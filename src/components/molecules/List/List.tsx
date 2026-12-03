import type { ReactNode } from 'react'

import { ChevronRight } from 'lucide-react'

import { Link, type LinkProps } from '@/components/atoms/Link'
import { tv } from '@/styles/tv'

// The list row's chrome and its horizontal gutter live here, not in each
// card. EventListItem and ListItem used to hand-maintain the same class
// string, and had already drifted apart: region rows lost their
// `active:` press state. List's divider inset was a third copy of the
// gutter, held in sync by a comment. One recipe, one constant. Change the
// gutter here, and the divider follows.
//
// The row's inset is the gutter, but never under 12px: inline, the gutter is 0 so the widget's
// text lines up with the host's, and a row whose hover reached its text would look cut off. Read
// where the row is, as `max()` in an arbitrary value: a theme token built on the gutter would
// resolve where `@theme` declares it, at 24px, whatever the inline box sets.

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
  onClick: () => void
  href?: never
  className?: string
  children?: ReactNode
}

export type ListRowProps = LinkProps | ButtonRowProps

/**
 * A row inside a `List`: the shell every card renders its content into. It
 * is an `<li>` wrapping the Link, so each row is a valid direct child of the
 * `<ul>` (#65), and it ends in the chevron. So the hover and press feedback,
 * the gutter and the chevron stay identical across row types. Anchor props
 * (handlers, `data-*`) pass through to the Link. Given `onClick` instead of
 * `href`, the row is a button in the same chrome.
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

// The divider draws here. Cards carry no border of their own, so mixed
// region and event lists stay uniform. It is a ::before rule on every
// child `<li>` EXCEPT the first, so it separates cards without trailing
// after the last. Its inset matches the row's, so
// the line stops short of the edges, exactly as the per-card border it
// replaced did, while each card's hover background still bleeds the full
// width.
const DIVIDER =
  "[&>*+*]:relative [&>*+*]:before:absolute [&>*+*]:before:inset-x-[max(var(--spacing-gutter),12px)] [&>*+*]:before:top-0 [&>*+*]:before:border-t [&>*+*]:before:border-divider [&>*+*]:before:content-['']"

export type ListProps = {
  children: ReactNode
}

// A scrollable list wrapper. The surrounding drawer body is the actual
// scroll container, so this is a plain styled `<ul>`.
//
// The list-none, m-0, and p-0 resets deliberately duplicate preflight.
// They were defence against a host typography rule on bare `ul` or `li`,
// such as `li { list-style: disc }`; a host selector cannot match inside
// the embed's shadow root (#236), and the two boundary-less builds have
// no host page, so that hazard is unreachable. What they still buy is
// independence from preflight, which resets `ol, ul, menu` and not `li`:
// the suppression is stated at class level, where it out-specifies any
// element rule a third-party sheet we `@import` carries, and
// `[&>li]:list-none` states it on the `<li>` instead of inheriting it.
export function List({ children }: ListProps) {
  return (
    <ul
      className={`m-0 scroll-m-0 scroll-p-0 list-none overflow-y-auto p-0 [&>li]:list-none ${DIVIDER}`}
    >
      {children}
    </ul>
  )
}
