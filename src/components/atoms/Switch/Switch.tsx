import { type ReactNode } from 'react'
import * as RadixSwitch from '@radix-ui/react-switch'

import { tv, type VariantProps } from '@/styles/tv'
import { ToggleLabel } from '@/components/atoms/Checkbox/ToggleLabel'

// Disabled is always GREY, never a faded brand colour: a faded fill read as "a lighter shade
// of on", and against a pale brand it was hard to tell from the enabled-unchecked track. So a
// disabled switch repaints on the neutral ramp at FULL opacity — gray-9 on, gray-5 off — and
// the inert cue moves to the knob or box. It keys off Radix's own `data-disabled` rather than
// a tv variant, so it beats the `color` and `isInvalid` fills by SPECIFICITY, not by class
// order; `isInvalid`'s ring is a different property, so an errored control keeps its ring.
// Exported for a switch drawn as a picture inside a control that is already the toggle, where
// Radix's own `<button>` cannot nest (`FilterMenus`' Online). It sets `data-state` itself.
export const switchSurface = tv({
  slots: {
    root: 'touch-target relative shrink-0 rounded-full bg-gray-6 focus-ring transition-colors data-[disabled]:cursor-not-allowed data-[disabled]:bg-gray-5 data-[disabled]:data-[state=checked]:bg-gray-9 dark:data-[disabled]:data-[state=checked]:bg-gray-9',
    thumb:
      'block translate-x-[2px] rounded-full bg-gray-1 shadow transition-transform will-change-transform data-[disabled]:bg-gray-2 data-[disabled]:shadow-none rtl:-translate-x-[2px]',
  },
  variants: {
    // The checked track darkens (step 12) in light mode, so a pale brand still
    // reads against the near-white thumb. Dark mode keeps the ramp's light
    // solid (step 9).
    color: {
      primary: {
        root: 'data-[state=checked]:bg-primary-12 dark:data-[state=checked]:bg-primary-9',
      },
      secondary: {
        root: 'data-[state=checked]:bg-secondary-12 dark:data-[state=checked]:bg-secondary-9',
      },
      contrast: {
        root: 'data-[state=checked]:bg-contrast-12 dark:data-[state=checked]:bg-contrast-9',
      },
      // On a control that fills itself when on, a brand track would vanish into the fill, so the
      // track takes the control's own text colour instead.
      current: { root: 'data-[state=checked]:bg-current/40' },
    },
    size: {
      xs: {
        root: 'h-4 w-7',
        thumb:
          'h-3 w-3 data-[state=checked]:translate-x-[14px] rtl:data-[state=checked]:-translate-x-[14px]',
      },
      sm: {
        root: 'h-5 w-9',
        thumb:
          'h-4 w-4 data-[state=checked]:translate-x-[18px] rtl:data-[state=checked]:-translate-x-[18px]',
      },
      md: {
        root: 'h-6 w-11',
        thumb:
          'h-5 w-5 data-[state=checked]:translate-x-[22px] rtl:data-[state=checked]:-translate-x-[22px]',
      },
    },
    // Active-filter tint. This colours the UNCHECKED track primary. The checked
    // track keeps its solid fill above. This makes an in-use field stand out.
    // It changes colour only, with no wrapper.
    highlight: { true: { root: 'bg-primary-5' } },
    // Validation error: recolour to danger. The CHECKED track swaps its primary
    // fill for the danger solid. A danger ring makes an unchecked switch still
    // read as errored, with no layout shift. The control also sets `aria-invalid`.
    isInvalid: {
      true: {
        root: 'ring-2 ring-danger-7 data-[state=checked]:bg-danger-9 dark:data-[state=checked]:bg-danger-9',
      },
    },
  },
  defaultVariants: { color: 'primary', size: 'md' },
})

type SwitchVariants = VariantProps<typeof switchSurface>

export type SwitchProps = {
  /** The palette role the track fills with when on. */
  color?: Exclude<SwitchVariants['color'], 'current'>
  /** Its height and width. */
  size?: Exclude<SwitchVariants['size'], 'xs'>
  /** The parent-owned state. Pair it with `onCheckedChange`. */
  checked?: boolean
  /** The starting state of an uncontrolled switch. */
  defaultChecked?: boolean
  onCheckedChange?: (checked: boolean) => void
  disabled?: boolean
  id?: string
  /** Tints the track while off, to flag an active field. */
  highlight?: boolean
  /** Danger-tints the switch and sets `aria-invalid`, to flag a validation error. */
  isInvalid?: boolean
  'aria-describedby'?: string
  'aria-labelledby'?: string
  'aria-required'?: boolean
  /** The switch's name where it has no `children`; without either a screen reader hears it unnamed. */
  'aria-label'?: string
  /** The label drawn after the switch. */
  children?: ReactNode
  className?: string
}

// ⚠ The defaults are written here, where the Docs page reads them, and repeat
// `switchSurface`'s own `defaultVariants`, which its other caller still relies on.
/**
 * An on/off switch with an optional label, for a setting that takes effect at once. For an
 * option a form sends later use `Checkbox`, and for one choice among several `RadioGroup`.
 */
export function Switch({
  color = 'primary',
  size = 'md',
  checked,
  defaultChecked,
  onCheckedChange,
  disabled,
  id,
  highlight,
  isInvalid,
  'aria-describedby': describedBy,
  'aria-labelledby': labelledBy,
  'aria-required': ariaRequired,
  'aria-label': ariaLabel,
  children,
  className,
}: SwitchProps) {
  const { root, thumb } = switchSurface({ color, size, highlight, isInvalid })

  return (
    <ToggleLabel className={className} disabled={disabled} label={children}>
      {(controlClass) => (
        <RadixSwitch.Root
          aria-describedby={describedBy}
          aria-invalid={isInvalid || undefined}
          aria-label={ariaLabel}
          aria-labelledby={labelledBy}
          aria-required={ariaRequired}
          checked={checked}
          className={root({ className: controlClass })}
          defaultChecked={defaultChecked}
          disabled={disabled}
          id={id}
          onCheckedChange={onCheckedChange}
        >
          <RadixSwitch.Thumb className={thumb()} />
        </RadixSwitch.Root>
      )}
    </ToggleLabel>
  )
}
