import { clsx } from 'clsx'
import { ChevronLeft, ChevronRight } from 'lucide-react'

import { type IconType } from '@/components/atoms/props'

// A glyph that points along the reading direction must mirror in a right-to-left page, which a
// Lucide icon does not do by itself. Each wrapper is a drop-in `IconType`, so `icon={ChevronBack}`
// works where a plain Lucide glyph does. The flip is `rtl:-scale-x-100`, keyed to the nearest
// `dir`, so it follows a host page's or a `dir="rtl"` subtree's direction alike.

/** A chevron pointing toward where the reader came from: left in English, right in Arabic. */
export const ChevronBack: IconType = ({ className, ...props }) => (
  <ChevronLeft className={clsx('rtl:-scale-x-100', className)} size="1em" {...props} />
)

/** A chevron pointing toward what comes next: right in English, left in Arabic. */
export const ChevronForward: IconType = ({ className, ...props }) => (
  <ChevronRight className={clsx('rtl:-scale-x-100', className)} size="1em" {...props} />
)
