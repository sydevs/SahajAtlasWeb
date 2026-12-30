import type { ReactNode } from 'react'
import type { IconType } from '@/components/atoms/props'

import { tv } from '@/styles/tv'

// The layout of one when/where/cost fact. The class page's is a size larger than a card's, which
// reads as inline text with a small leading glyph. Its time and address keep the foreground colour,
// what a visitor came for, and only the faded line under them steps back.
export const fact = tv({
  slots: {
    item: 'flex',
    icon: 'shrink-0',
    text: 'min-w-0 text-base leading-snug',
    subtext: 'text-gray-11',
    label: 'mb-0.5 text-sm font-normal text-gray-11',
  },
  variants: {
    compact: {
      false: {
        item: 'gap-3',
        icon: 'text-[20px] text-primary',
        text: 'font-medium',
        subtext: 'font-normal',
      },
      // Every fact takes at least 22px, so one-line facts never sit line on line.
      true: { item: 'min-h-5.5 gap-2', icon: 'text-[16px] text-gray-11', text: 'text-sm' },
    },
    // A page's width to read across (the inline embed beside its map): larger icons drawn finer,
    // and larger values, each fact roomier.
    wide: {
      true: { item: 'gap-3.5', icon: 'text-[32px]', text: 'text-lg', subtext: 'text-sm' },
    },
    // A two-line fact hangs its icon beside the FIRST line. A lone line centres it.
    stacked: {
      true: { item: 'items-start' },
      false: { item: 'items-center' },
    },
  },
  compoundVariants: [
    { compact: false, stacked: true, class: { icon: 'mt-0.5' } },
    { compact: true, stacked: true, class: { icon: 'mt-px' } },
  ],
})

export type FactProps = {
  /** The fact's text: the value, over the faded line when there is one. */
  children: ReactNode
  /** The glyph before the fact. */
  icon: IconType
  /** A small grey label above the value, drawn wide only. */
  label?: string
  /** A faded second line under the value. */
  subtext?: ReactNode
  /** Look: the list card's size, a line of text with a small glyph. */
  compact?: boolean
  /** Look: the roomier treatment for a page-wide column. */
  wide?: boolean
  /** The value itself spans two lines, so the icon hangs from the first even with no subtext. */
  stacked?: boolean
}

/** One fact row, shared by the page's block, the list card and the add-a-class read-backs. */
export function Fact({
  children,
  icon: Icon,
  label,
  subtext,
  compact = false,
  wide = false,
  stacked = false,
}: FactProps) {
  // Alignment is per fact. Wide, the label makes every fact a block, which its icon centres on.
  const slots = fact({ compact, wide, stacked: !wide && (Boolean(subtext) || stacked) })

  return (
    <div className={slots.item()}>
      <span className={slots.icon()}>
        <Icon aria-hidden className={wide ? 'size-[1em] [stroke-width:1.5]' : 'size-[1em]'} />
      </span>
      <div className={slots.text()}>
        {wide && label && <div className={slots.label()}>{label}</div>}
        <div>{children}</div>
        {subtext && <div className={slots.subtext()}>{subtext}</div>}
      </div>
    </div>
  )
}
