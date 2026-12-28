import { useTranslation } from 'react-i18next'

import { tv, type VariantProps } from '@/styles/tv'
import { SpinnerGlyph } from '@/components/atoms/Icons'

// Radix Primitives ships no spinner, so this draws `SpinnerGlyph`, whose colour is `currentColor`.
// A CSS border-ring on a <span> would not animate: `transform` is ignored on inline elements. The
// size variants set height and width classes, which override the glyph's 1em.
const spinner = tv({
  slots: {
    base: 'flex flex-col items-center justify-center',
    icon: '',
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
  /** Extra classes for the box. */
  className?: string
}

/**
 * A loading indicator: a spinning ring with a polite live region that says "Loading" to a
 * screen reader. Use it for a wait of unknown length, such as a form submitting
 * or a view fetching. `current` takes the colour of the text around it, `sm` fits inside a
 * control and `md` stands alone in a panel. Inside a `Button`, set its `loading` instead; where
 * the control already says it is busy, draw `SpinnerGlyph` from `atoms/Icons`, which is mute.
 */
export function Spinner({ color = 'primary', size = 'md', className }: SpinnerProps) {
  const { t } = useTranslation()
  const { base, icon } = spinner({ color, size })

  return (
    <div aria-live="polite" className={base({ className })} role="status">
      <SpinnerGlyph aria-hidden className={icon()} />
      <span className="sr-only">{t('common.a11y.loading')}</span>
    </div>
  )
}
