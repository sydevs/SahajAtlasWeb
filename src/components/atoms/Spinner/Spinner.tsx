import { LoaderCircle } from 'lucide-react'

import { tv, type VariantProps } from '@/styles/tv'

// Radix Primitives ships no spinner — only Radix Themes does — so this is Lucide's
// `LoaderCircle`, with `animate-spin` and the colour driven by `currentColor`. A CSS border-ring
// on a <span> would not animate: `transform` is ignored on inline elements. The size variants
// set height and width classes, which override Lucide's own attributes.
const spinner = tv({
  slots: {
    base: 'flex flex-col items-center justify-center',
    icon: 'motion-safe:animate-spin',
  },
  variants: {
    color: {
      primary: { icon: 'text-primary-9' },
      secondary: { icon: 'text-secondary-9' },
      current: { icon: 'text-current' },
    },
    size: {
      sm: { icon: 'h-5 w-5' },
      md: { icon: 'h-8 w-8' },
    },
  },
})

type SpinnerVariants = VariantProps<typeof spinner>

export type SpinnerProps = SpinnerVariants & {
  /** The colour of the glyph. */
  color?: SpinnerVariants['color']
  /** The glyph's width and height. */
  size?: SpinnerVariants['size']
  className?: string
  /** Draws it as decoration only, with no live region, for a control that already says it is busy. */
  decorative?: boolean
  /** The screen-reader name for the busy state. */
  srLabel?: string
}

/**
 * A loading indicator: Lucide's `LoaderCircle`, spinning, with a polite live region that says
 * "Loading" to a screen reader. Use it for a wait of unknown length, such as a form submitting
 * or a view fetching. `current` takes the colour of the text around it, `sm` fits inside a
 * control and `md` stands alone in a panel. Inside a `Button`, set its `isLoading` instead.
 */
export function Spinner({
  color = 'primary',
  size = 'md',
  className,
  decorative = false,
  srLabel = 'Loading',
}: SpinnerProps) {
  const { base, icon } = spinner({ color, size })

  return (
    <div
      aria-live={decorative ? undefined : 'polite'}
      className={base({ className })}
      role={decorative ? undefined : 'status'}
    >
      <LoaderCircle className={icon()} />
      {!decorative && <span className="sr-only">{srLabel}</span>}
    </div>
  )
}
