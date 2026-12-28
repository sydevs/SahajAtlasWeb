import type { CheckedProps, FieldAriaProps, FieldStateProps } from '@/components/atoms/props'

import { type ReactNode } from 'react'
import * as RadixCheckbox from '@radix-ui/react-checkbox'
import { Check } from 'lucide-react'

import { ToggleLabel } from './ToggleLabel'

import { tv } from '@/styles/tv'
import { useFieldControl } from '@/components/atoms/field-context'

// Disabled is always GREY, never a faded brand colour: a faded fill read as "a lighter shade
// of on". So a disabled box repaints on the neutral ramp at FULL opacity, keyed off Radix's own
// `data-disabled` so it beats the checked and `invalid` fills by SPECIFICITY, not class order.
// The unchecked box also FILLS — gray-4 over the enabled `bg-background`, border weight kept — so
// "off and disabled" reads as a solid inert box, not a fainter copy of the unchecked one.
const box = tv({
  slots: {
    // 4px, the one exception to the corner rule (globals.css): at 8px a 20px box reads as a radio.
    // The checked box darkens (step 12) and shows a WHITE check in light mode, so even a pale
    // brand gets a legible check. Dark mode keeps the ramp's light solid (step 9) and its
    // adaptive on-color (`--primary-foreground`).
    root: 'touch-target relative flex h-5 w-5 shrink-0 items-center justify-center rounded-[4px] border border-gray-7 bg-background focus-ring transition-colors data-[disabled]:cursor-not-allowed data-[disabled]:border-gray-7 data-[disabled]:bg-gray-4 data-[state=checked]:border-primary-12 data-[state=checked]:bg-primary-12 data-[state=checked]:text-white data-[disabled]:data-[state=checked]:border-gray-9 data-[disabled]:data-[state=checked]:bg-gray-9 data-[disabled]:data-[state=checked]:text-gray-1 dark:data-[state=checked]:border-primary-9 dark:data-[state=checked]:bg-primary-9 dark:data-[state=checked]:text-primary-foreground dark:data-[disabled]:data-[state=checked]:border-gray-9 dark:data-[disabled]:data-[state=checked]:bg-gray-9 dark:data-[disabled]:data-[state=checked]:text-gray-1',
    indicator: 'flex items-center justify-center',
  },
  variants: {
    // Validation error: recolour to danger. The unchecked box border, and the
    // CHECKED box's primary fill, border, and check, all swap for the danger
    // solid. This is a colour change only. The control also sets `aria-invalid`.
    invalid: {
      true: {
        root: 'border-danger-7 data-[state=checked]:border-danger-9 data-[state=checked]:bg-danger-9 data-[state=checked]:text-danger-foreground dark:data-[state=checked]:border-danger-9 dark:data-[state=checked]:bg-danger-9 dark:data-[state=checked]:text-danger-foreground',
      },
    },
  },
})

export type CheckboxProps = {
  /** The label drawn after the box. */
  children?: ReactNode
} & CheckedProps &
  FieldStateProps &
  FieldAriaProps & {
    className?: string
  }

/**
 * A check box with an optional label, for an option in a form. For a setting that applies at
 * once use `Switch`, for one choice among several `RadioGroup`, and for a set of related options
 * a list of `Checkbox` rows. Without `children` it needs an `aria-label`.
 */
export function Checkbox({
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
}: CheckboxProps) {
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
  const { root, indicator } = box({ invalid })

  return (
    <ToggleLabel className={className} content={children} disabled={disabled}>
      {(controlClass) => (
        <RadixCheckbox.Root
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
          onCheckedChange={(value) => onChange?.(value === true)}
        >
          <RadixCheckbox.Indicator className={indicator()}>
            <Check size={14} />
          </RadixCheckbox.Indicator>
        </RadixCheckbox.Root>
      )}
    </ToggleLabel>
  )
}
