import { LoaderCircle } from 'lucide-react'

import { tv, type VariantProps } from '@/styles/tv'

// Radix Primitives ships no spinner — only Radix Themes does — so this is Lucide's
// `LoaderCircle`, with `animate-spin` and the colour driven by `currentColor`. A CSS border-ring
// on a <span> would not animate: `transform` is ignored on inline elements. The size variants
// set height and width classes, which override Lucide's own attributes.
const spinner = tv({
  slots: {
    base: 'flex flex-col items-center justify-center gap-2',
    icon: 'motion-safe:animate-spin',
    label: 'text-sm text-gray-11',
  },
  variants: {
    color: {
      primary: { icon: 'text-primary-9' },
      secondary: { icon: 'text-secondary-9' },
      contrast: { icon: 'text-contrast-9' },
      neutral: { icon: 'text-gray-9' },
      // This inherits the surrounding text colour. Button uses it, so the
      // spinner matches the label across every colour and variant.
      current: { icon: 'text-current' },
    },
    size: {
      sm: { icon: 'h-5 w-5' },
      md: { icon: 'h-8 w-8' },
      lg: { icon: 'h-10 w-10' },
    },
  },
  defaultVariants: {
    color: 'primary',
    size: 'md',
  },
})

export type SpinnerProps = VariantProps<typeof spinner> & {
  label?: string
  className?: string
  /**
   * Render as pure decoration: no live region, no "Loading" text. Set this
   * when the spinner sits inside a control that already announces its busy
   * state (Button carries `aria-busy`). This stops a screen reader from
   * hearing "Loading" layered over the control's own label.
   */
  decorative?: boolean
  /**
   * The screen-reader-only name for the busy state, used where there is no visible `label`. It
   * arrives as a prop, like every other atom's copy, rather than the atom calling `t()`: that
   * would pull react-i18next's provider into the render path of every atom composing it, Button
   * among them (issue #102). The default is English, the app's own `fallbackLng`.
   */
  srLabel?: string
}

export function Spinner({
  color,
  size,
  label,
  className,
  decorative = false,
  srLabel = 'Loading',
}: SpinnerProps) {
  const { base, icon, label: labelClass } = spinner({ color, size })

  return (
    <div
      aria-live={decorative ? undefined : 'polite'}
      className={base({ className })}
      role={decorative ? undefined : 'status'}
    >
      <LoaderCircle className={icon()} />
      {label && <span className={labelClass()}>{label}</span>}
      {!label && !decorative && <span className="sr-only">{srLabel}</span>}
    </div>
  )
}
