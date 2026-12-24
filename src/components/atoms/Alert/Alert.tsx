import { type ReactNode } from 'react'
import { Info, X } from 'lucide-react'

import { tv, type VariantProps } from '@/styles/tv'
import { Button } from '@/components/atoms/Button'

// It replaces NextUI's Alert and uses the Radix-semantic tokens. `danger` always keeps the
// fixed status red, never the brand tint.
const alert = tv({
  slots: {
    base: 'flex gap-3 rounded-lg p-3',
    iconWrapper: 'shrink-0',
    content: 'min-w-0 flex-1',
    title: 'text-sm font-medium',
    // No opacity step. The colour pairs below are already a step-11 text on a step-3 surface,
    // which is 4.5:1 exactly — any transparency over it lands under the floor (#432).
    description: 'text-sm',
    // Dimmed only as far as 3:1 on the Alert's tinted fill allows: the location notice's
    // glyph measures 3.2:1 at 80% in light mode, and 2.3:1 at 60%.
    close: '-me-1 shrink-0 opacity-80 hover:opacity-100',
  },
  variants: {
    color: { primary: '', secondary: '', contrast: '', neutral: '', danger: '' },
    /** `flat` is a soft tint; `bordered` adds an outline to it. */
    variant: { flat: '', bordered: 'border' },
    /**
     * Where the icon and dismiss button sit against the text. Left unset, one line of text
     * centres them and a taller alert top-aligns them. Set it to pin the icon to the first
     * line of a single wrapping field (`start`).
     */
    align: { start: { base: 'items-start' }, center: { base: 'items-center' } },
    // `sm` is a slimmer banner (tighter padding + gap) for compact inline prompts. Its X keeps its
    // drawn 32px and overhangs the padding, so a one-line banner is as tall as its text — on a fine
    // pointer. A `touch-target` area reaching past the banner's top edge is covered by whatever
    // sits above it (the location line's sticky band, z-2), so on touch the row keeps that 32px.
    size: {
      md: '',
      sm: { base: 'gap-2 p-2', close: '-my-1 pointer-coarse:my-0 pointer-coarse:size-8' },
    },
    /**
     * Where the content sits, which also picks the layout: `left` is the banner row,
     * `center` stacks. `left` emits `text-start` rather than nothing, so an alert inside a
     * container that centres its own text (the fallback panel) cannot inherit that centring.
     * Declared LAST so its classes win the merge against `align`, the row's cross-axis.
     */
    textAlign: {
      left: { base: 'text-start' },
      center: { base: 'flex-col items-center text-center' },
    },
  },
  compoundVariants: [
    { color: 'primary', variant: 'flat', class: { base: 'bg-primary-3 text-primary-11' } },
    { color: 'secondary', variant: 'flat', class: { base: 'bg-secondary-3 text-secondary-11' } },
    { color: 'contrast', variant: 'flat', class: { base: 'bg-contrast-3 text-contrast-11' } },
    { color: 'neutral', variant: 'flat', class: { base: 'bg-gray-3 text-gray-12' } },
    { color: 'danger', variant: 'flat', class: { base: 'bg-danger-3 text-danger-11' } },
    { color: 'primary', variant: 'bordered', class: { base: 'border-primary-6 text-primary-11' } },
    {
      color: 'secondary',
      variant: 'bordered',
      class: { base: 'border-secondary-6 text-secondary-11' },
    },
    {
      color: 'contrast',
      variant: 'bordered',
      class: { base: 'border-contrast-6 text-contrast-11' },
    },
    { color: 'neutral', variant: 'bordered', class: { base: 'border-gray-6 text-gray-12' } },
    { color: 'danger', variant: 'bordered', class: { base: 'border-danger-6 text-danger-11' } },
  ],
})

// A round info/alert glyph. It renders only when the caller gives no custom icon.
// It was hand-drawn until #003. It already matched the Lucide style: a 2px stroke
// on a 24-unit grid. It now uses the real Lucide icon.
const DefaultIcon = () => <Info className="h-5 w-5" />

/** See `ChipCloseProps`. The dismiss button and its label travel together. */
type AlertCloseProps =
  | {
      onClose: () => void
      /** The dismiss button's screen-reader name. Required with `onClose`. */
      closeLabel: string
    }
  | { onClose?: never; closeLabel?: never }

type AlertVariants = VariantProps<typeof alert>

export type AlertProps = AlertVariants & {
  /** The palette role that tints it. */
  color?: AlertVariants['color']
  /** Whether it is a soft tint or adds an outline. */
  variant?: AlertVariants['variant']
  /** Where the icon and dismiss button sit against the text. Shows only once the text wraps. */
  align?: AlertVariants['align']
  /** Its padding and gap. */
  size?: AlertVariants['size']
  /** Lays the content out as a row, or as a centred stack. */
  textAlign?: AlertVariants['textAlign']
  /** The bold first line. */
  title?: ReactNode
  /** The message itself. */
  description?: ReactNode
  /** Replaces the leading icon, or `false` draws none. */
  icon?: ReactNode | false
  /** How a screen reader announces it. An assertive one interrupts, so keep it for errors. */
  role?: 'alert' | 'status'
  children?: ReactNode
  className?: string
} & AlertCloseProps

/**
 * A status banner: a tinted or outlined box with an icon, a message and an optional dismiss
 * button. Use it for notices that sit in the flow of a page or a form, such as an empty
 * result, a suggestion or an error. For a floating control over the map use `Button`, and for
 * a short label use `Chip`. `align` matters only once the text wraps: unset, one line centres
 * the icon and a taller alert top-aligns it, so pass `start` for a long single message.
 */
export function Alert({
  color = 'neutral',
  variant = 'flat',
  size = 'md',
  align,
  textAlign = 'left',
  title,
  description,
  icon,
  onClose,
  closeLabel,
  role = 'status',
  children,
  className,
}: AlertProps) {
  // One line of text centres the icon and dismiss button; a taller alert top-aligns.
  // Moot under `textAlign="center"`, which centres the cross-axis already — `align` is
  // still passed on there so neither variant silently controls the other.
  const autoAlign = !children && Boolean(title) !== Boolean(description) ? 'center' : 'start'
  const slots = alert({ color, variant, size, textAlign, align: align ?? autoAlign })

  return (
    <div className={slots.base({ className })} role={role}>
      {icon !== false && <span className={slots.iconWrapper()}>{icon ?? <DefaultIcon />}</span>}
      <div className={slots.content()}>
        {title && <div className={slots.title()}>{title}</div>}
        {description && <div className={slots.description()}>{description}</div>}
        {children}
      </div>
      {onClose && (
        <Button
          isIconOnly
          aria-label={closeLabel}
          className={slots.close()}
          size="sm"
          variant="ghost"
          onClick={onClose}
        >
          <X size={14} />
        </Button>
      )}
    </div>
  )
}
