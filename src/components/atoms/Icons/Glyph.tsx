import { clsx } from 'clsx'

import { type IconType } from '@/components/atoms/props'

export type GlyphProps = {
  /** The icon to draw. */
  icon: IconType
  /** The atom's own classes for it: its default font size, its colour. */
  className?: string
}

/**
 * How an atom draws the `icon` it was given: 1em square, so its size is its font size. The atom
 * sets a default (`text-[18px]`), and a call site changes one glyph through the `icon:` variant on
 * that atom's `className` (`icon:text-[16px]`, `icon:stroke-3`), which `data-icon` is the hook for.
 */
export function Glyph({ icon: Icon, className }: GlyphProps) {
  return <Icon aria-hidden className={clsx('size-[1em] shrink-0', className)} data-icon="" />
}
