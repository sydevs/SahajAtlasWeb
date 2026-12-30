import type { CheckedProps, FieldAriaProps, FieldStateProps } from '@/components/atoms/props'

import { type ReactNode } from 'react'
import * as RadixSwitch from '@radix-ui/react-switch'

import { tv } from '@/styles/tv'
import { useFieldControl } from '@/components/atoms/field-context'
import { ToggleLabel } from '@/components/atoms/Checkbox/ToggleLabel'

// Disabled is always GREY, never a faded brand colour: a faded fill read as "a lighter shade
// of on", and against a pale brand it was hard to tell from the enabled-unchecked track. So a
// disabled switch repaints on the neutral ramp at FULL opacity — gray-9 on, gray-5 off — and
// the inert cue moves to the knob or box. It keys off Radix's own `data-disabled` rather than
// a tv variant, so it beats the checked and `invalid` fills by SPECIFICITY, not by class
// order; `invalid`'s ring is a different property, so an errored control keeps its ring.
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
      md: {
        root: 'h-6 w-11',
        thumb:
          'h-5 w-5 data-[state=checked]:translate-x-[22px] rtl:data-[state=checked]:-translate-x-[22px]',
      },
    },
    // Validation error: recolour to danger. The CHECKED track swaps its primary
    // fill for the danger solid. A danger ring makes an unchecked switch still
    // read as errored, with no layout shift. The control also sets `aria-invalid`.
    invalid: {
      true: {
        root: 'ring-2 ring-danger-7 data-[state=checked]:bg-danger-9 dark:data-[state=checked]:bg-danger-9',
      },
    },
  },
  // eslint-disable-next-line no-restricted-syntax -- a recipe several components share has no signature of its own to hold a default
  defaultVariants: { color: 'primary', size: 'md' },
})

export type SwitchProps = {
  /** The label drawn after the switch. */
  children?: ReactNode
} & CheckedProps &
  FieldStateProps &
  FieldAriaProps & {
    className?: string
  }

/**
 * An on/off switch with an optional label, for a setting that takes effect at once. For an
 * option a form sends later use `Checkbox`, and for one choice among several `RadioGroup`.
 * Without `children` it needs an `aria-label`.
 */
export function Switch({
  children,
  checked,
  defaultChecked,
  disabled,
  invalid: ownInvalid,
  onChange,
  id: ownId,
  name,
  'aria-describedby': ownDescribedBy,
  'aria-labelledby': labelledBy,
  'aria-required': ownRequired,
  'aria-label': ariaLabel,
  className,
}: SwitchProps) {
  const {
    id,
    invalid,
    'aria-describedby': describedBy,
    'aria-required': ariaRequired,
  } = useFieldControl({
    id: ownId,
    invalid: ownInvalid,
    'aria-describedby': ownDescribedBy,
    'aria-required': ownRequired,
  })
  const { root, thumb } = switchSurface({ invalid })

  return (
    <ToggleLabel className={className} content={children} disabled={disabled}>
      {(controlClass) => (
        <RadixSwitch.Root
          aria-describedby={describedBy}
          aria-invalid={invalid || undefined}
          aria-label={ariaLabel}
          aria-labelledby={labelledBy}
          aria-required={ariaRequired}
          checked={checked}
          className={root({ className: controlClass })}
          defaultChecked={defaultChecked}
          disabled={disabled}
          id={id}
          name={name}
          onCheckedChange={onChange}
        >
          <RadixSwitch.Thumb className={thumb()} />
        </RadixSwitch.Root>
      )}
    </ToggleLabel>
  )
}
