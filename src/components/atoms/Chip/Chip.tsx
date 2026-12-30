import { X } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { tv, type VariantProps } from '@/styles/tv'
import { Button } from '@/components/atoms/Button'

// The design system's reference `tailwind-variants` component (DESIGN_SYSTEM.md), built
// directly on the Radix-semantic 12-step tokens.
const chip = tv({
  slots: {
    base: 'inline-flex max-w-full items-center gap-1 rounded-lg px-2 py-1 text-xs',
    content: 'min-w-0 truncate leading-none',
  },
  variants: {
    color: { primary: '', secondary: '', contrast: '', neutral: '' },
    // Both share the soft tint (compoundVariants below). `flat` is a label: bold, in capitals
    // with a little letter spacing to stay legible. `subtle` carries a name or a place, so it
    // is medium weight and keeps its own case.
    variant: {
      flat: { content: 'font-bold tracking-[0.3px] uppercase' },
      subtle: { content: 'font-medium' },
    },
  },
  compoundVariants: [
    { color: 'primary', class: { base: 'bg-primary-3 text-primary-11' } },
    { color: 'secondary', class: { base: 'bg-secondary-3 text-secondary-11' } },
    { color: 'contrast', class: { base: 'bg-contrast-3 text-contrast-11' } },
    { color: 'neutral', class: { base: 'bg-gray-3 text-gray-12' } },
  ],
})

type ChipVariants = VariantProps<typeof chip>

// Its own component, so a chip with nothing to remove reads no translations: a list draws hundreds.
function ChipRemove({ label, onClose }: { label: string; onClose: () => void }) {
  const { t } = useTranslation()

  return (
    <Button
      iconOnly
      className="icon:text-[12px]"
      color="current"
      icon={X}
      radius="full"
      size="xs"
      onClick={onClose}
    >
      {t('filters.chrome.remove', { label })}
    </Button>
  )
}

export type ChipProps = {
  /** The label. */
  children: string
  /** The palette role that tints it. */
  color?: ChipVariants['color']
  /** Whether it reads as a bold uppercase tag or a medium-weight label in its own case. */
  variant?: ChipVariants['variant']
  /** Called when the visitor removes it. Given, the chip draws a remove button. */
  onClose?: () => void
  /** Extra classes for the chip. */
  className?: string
}

/**
 * A compact label: a class's kind or language, a "Today" or "online" tag, or an active filter
 * with a remove button (`onClose`). Use it for a word or two that sits beside other content:
 * `flat` for a tag among event details, `subtle` for a name or place that keeps its own case.
 * For a message in a sentence use `Alert`, and for an action use `Button`.
 */
export function Chip({
  children,
  color = 'primary',
  variant = 'flat',
  onClose,
  className,
}: ChipProps) {
  const slots = chip({ color, variant })

  return (
    // ⚠ A closable chip is 44px tall on a touch screen, which CONTAINS its close button's own
    // invisible 44px area (#432): on a 24px pill that area reached ~9px past the chip on both
    // sides, and the wrapped row below took it, so every row but the last measured short. A chip
    // with nothing to press is a label and keeps its drawn height.
    <span className={slots.base({ className: [onClose && 'pointer-coarse:min-h-11', className] })}>
      <span className={slots.content()}>{children}</span>
      {onClose && <ChipRemove label={children} onClose={onClose} />}
    </span>
  )
}
