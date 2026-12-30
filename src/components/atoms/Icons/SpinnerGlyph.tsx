import { clsx } from 'clsx'
import { LoaderCircle } from 'lucide-react'

import { type IconType } from '@/components/atoms/props'

/**
 * A spinning ring, as an `IconType`: drawn by `Spinner` inside its live region, and by a control
 * that already says it is busy (a `Button`'s `loading`). It stands still when the visitor prefers
 * reduced motion.
 */
export const SpinnerGlyph: IconType = ({ className, ...props }) => (
  <LoaderCircle className={clsx('motion-safe:animate-spin', className)} size="1em" {...props} />
)
