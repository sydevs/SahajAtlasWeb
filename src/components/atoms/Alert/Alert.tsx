import type { IconType } from '@/components/atoms/props'

import { type ReactNode } from 'react'
import { Info, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { tv, type VariantProps } from '@/styles/tv'
import { Button } from '@/components/atoms/Button'
import { Glyph } from '@/components/atoms/Icons'
import { Link } from '@/components/atoms/Link'

// It replaces NextUI's Alert and uses the Radix-semantic tokens. `danger` always keeps the
// fixed status red, never the brand tint.
const alert = tv({
  slots: {
    base: 'flex items-center gap-3 rounded-lg p-3 text-start',
    iconWrapper: 'shrink-0',
    content: 'min-w-0 flex-1',
    title: 'text-sm font-medium',
    // No opacity step. The colour pairs below are already a step-11 text on a step-3 surface,
    // which is 4.5:1 exactly — any transparency over it lands under the floor (#432).
    description: 'text-sm',
  },
  variants: {
    color: { primary: '', secondary: '', contrast: '', neutral: '', danger: '' },
    /** `flat` is a soft tint; `bordered` adds an outline to it. */
    variant: { flat: '', bordered: 'border' },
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

type AlertVariants = VariantProps<typeof alert>

// ⚠ Step 12, over the atoms' own step 11, because of the surface under it: the step-3 tint takes
// step 11 under 4.5:1 — the ramp guarantees it against steps 1 and 2 only (#432).
const ACTION_LOOK = {
  primary: { color: 'primary', className: 'text-primary-12' },
  secondary: { color: 'secondary', className: 'text-secondary-12' },
  contrast: { color: 'contrast', className: 'text-contrast-12' },
  neutral: { color: 'primary', className: 'text-primary-12' },
  danger: { color: 'neutral', className: 'text-danger-12' },
} as const

/** One way on from an alert: somewhere to go (`href`) or something to do (`onClick`). */
export type AlertAction = {
  /** What it says. */
  label: string
  /** A glyph drawn before the label. */
  icon?: IconType
} & (
  | {
      /** Where it leads: a site path, or a full URL. */
      href: string
      /** Opens a new tab, with the arrow that says so. */
      external?: boolean
    }
  | { onClick: () => void }
)

export type AlertProps = AlertVariants & {
  /** The bold first line. */
  title?: string
  /** The message itself. */
  description?: string
  /** Replaces the leading icon, or `false` draws none. It draws at 20px, and `icon:text-[Npx]` on `className` changes that. */
  icon?: IconType | false
  /** Content under the description that is not an action, such as a list of what it names. */
  children?: ReactNode
  /** The ways on, drawn under the content as links with an icon, most likely to help first. */
  actions?: AlertAction[]
  /** The palette role that tints it. */
  color?: AlertVariants['color']
  /** Whether it is a soft tint or adds an outline. */
  variant?: AlertVariants['variant']
  /** Called when the visitor dismisses it. Given, the alert draws a dismiss button. */
  onClose?: () => void
  /** How a screen reader announces it. An assertive one interrupts, so keep it for errors. */
  role?: 'alert' | 'status'
  /** Extra classes for the box. */
  className?: string
}

/**
 * A status banner: a tinted or outlined box with an icon, a message and an optional dismiss
 * button (`onClose`). Use it for notices that sit in the flow of a page or a form, such as an
 * empty result, a suggestion or an error. What the reader can do next goes in `actions`, never in
 * `children`, so every alert offers it the same way. For a floating control over the map use
 * `Button`, and for a short label use `Chip`.
 */
export function Alert({
  children,
  actions,
  title,
  description,
  icon: Icon = Info,
  color = 'neutral',
  variant = 'flat',
  onClose,
  role = 'status',
  className,
}: AlertProps) {
  const { t } = useTranslation()
  const slots = alert({ color, variant })
  const look = { ...ACTION_LOOK[color ?? 'neutral'], variant: 'link' } as const

  return (
    <div className={slots.base({ className })} role={role}>
      {Icon !== false && (
        <span className={slots.iconWrapper()}>
          <Glyph className="text-[20px]" icon={Icon} />
        </span>
      )}
      <div className={slots.content()}>
        {title && <div className={slots.title()}>{title}</div>}
        {description && <div className={slots.description()}>{description}</div>}
        {children}
        {actions && actions.length > 0 && (
          // The touch gap keeps one link's 44px tap area off the next (#432).
          <div className="mt-2 flex flex-col items-start gap-1.5 pointer-coarse:mt-4 pointer-coarse:gap-7">
            {actions.map((action) =>
              'href' in action ? (
                <Link
                  key={action.label}
                  {...look}
                  external={action.external}
                  href={action.href}
                  icon={action.icon}
                >
                  {action.label}
                </Link>
              ) : (
                <Button key={action.label} {...look} icon={action.icon} onClick={action.onClick}>
                  {action.label}
                </Button>
              ),
            )}
          </div>
        )}
      </div>
      {/* `me-[5px]` keeps the glyph where a 32px square around it put it, flush with the padding.
          `!` keeps a call site's `icon:` class, meant for the leading glyph, off the ×. */}
      {onClose && (
        <Button
          iconOnly
          className="me-[5px] icon:text-[14px]!"
          color="current"
          icon={X}
          radius="full"
          size="xs"
          onClick={onClose}
        >
          {t('common.chrome.close')}
        </Button>
      )}
    </div>
  )
}
