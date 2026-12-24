import { type ReactNode } from 'react'
import * as RadixCheckbox from '@radix-ui/react-checkbox'
import { Check } from 'lucide-react'

import { ToggleLabel } from './ToggleLabel'

import { tv, type VariantProps } from '@/styles/tv'

// Disabled is always GREY, never a faded brand colour: a faded fill read as "a lighter shade
// of on". So a disabled box repaints on the neutral ramp at FULL opacity, keyed off Radix's own
// `data-disabled` so it beats the `color` and `isInvalid` fills by SPECIFICITY, not class order.
// The unchecked box also FILLS — gray-4 over the enabled `bg-background`, border weight kept — so
// "off and disabled" reads as a solid inert box, not a fainter copy of the unchecked one.
const box = tv({
  slots: {
    // 4px, the one exception to the corner rule (globals.css): at 8px a 16px box reads as a radio.
    root: 'touch-target relative flex shrink-0 items-center justify-center rounded-[4px] border border-gray-7 bg-background focus-ring transition-colors data-[disabled]:cursor-not-allowed data-[disabled]:border-gray-7 data-[disabled]:bg-gray-4 data-[disabled]:data-[state=checked]:border-gray-9 data-[disabled]:data-[state=checked]:bg-gray-9 data-[disabled]:data-[state=checked]:text-gray-1 dark:data-[disabled]:data-[state=checked]:border-gray-9 dark:data-[disabled]:data-[state=checked]:bg-gray-9 dark:data-[disabled]:data-[state=checked]:text-gray-1',
    indicator: 'flex items-center justify-center',
  },
  variants: {
    // The checked box darkens (step 12) and shows a WHITE check in light mode,
    // so even a pale brand gets a legible check. Dark mode keeps the ramp's
    // light solid (step 9) and its adaptive on-color (`--{role}-on`).
    color: {
      primary: {
        root: 'data-[state=checked]:border-primary-12 data-[state=checked]:bg-primary-12 data-[state=checked]:text-white dark:data-[state=checked]:border-primary-9 dark:data-[state=checked]:bg-primary-9 dark:data-[state=checked]:text-primary-foreground',
      },
      secondary: {
        root: 'data-[state=checked]:border-secondary-12 data-[state=checked]:bg-secondary-12 data-[state=checked]:text-white dark:data-[state=checked]:border-secondary-9 dark:data-[state=checked]:bg-secondary-9 dark:data-[state=checked]:text-secondary-foreground',
      },
      contrast: {
        root: 'data-[state=checked]:border-contrast-12 data-[state=checked]:bg-contrast-12 data-[state=checked]:text-white dark:data-[state=checked]:border-contrast-9 dark:data-[state=checked]:bg-contrast-9 dark:data-[state=checked]:text-contrast-foreground',
      },
    },
    size: {
      sm: { root: 'h-4 w-4' },
      md: { root: 'h-5 w-5' },
    },
    // Active-filter tint. This colours the UNCHECKED box primary. The checked
    // box keeps its solid fill above. This makes an in-use field stand out. It
    // changes colour only, with no wrapper.
    highlight: { true: { root: 'border-primary-7 bg-primary-2' } },
    // Validation error: recolour to danger. The unchecked box border, and the
    // CHECKED box's primary fill, border, and check, all swap for the danger
    // solid. This is a colour change only. The control also sets `aria-invalid`.
    isInvalid: {
      true: {
        root: 'border-danger-7 data-[state=checked]:border-danger-9 data-[state=checked]:bg-danger-9 data-[state=checked]:text-danger-foreground dark:data-[state=checked]:border-danger-9 dark:data-[state=checked]:bg-danger-9 dark:data-[state=checked]:text-danger-foreground',
      },
    },
  },
})

type CheckboxVariants = VariantProps<typeof box>

export type CheckboxProps = CheckboxVariants & {
  /** The palette role the box fills with when ticked. */
  color?: CheckboxVariants['color']
  /** Its height and width. */
  size?: CheckboxVariants['size']
  /** The parent-owned state. Pair it with `onCheckedChange`. */
  checked?: boolean
  /** The starting state of an uncontrolled box. */
  defaultChecked?: boolean
  onCheckedChange?: (checked: boolean) => void
  disabled?: boolean
  id?: string
  /** Tints the unticked box, to flag an active field. */
  highlight?: boolean
  /** Danger-tints the box and sets `aria-invalid`, to flag a validation error. */
  isInvalid?: boolean
  'aria-describedby'?: string
  'aria-labelledby'?: string
  'aria-required'?: boolean
  /** The box's name where it has no `children`; without either a screen reader hears it unnamed. */
  'aria-label'?: string
  /** The label drawn after the box. */
  children?: ReactNode
  className?: string
}

/**
 * A check box with an optional label, for an option in a form. `md` suits a form field and `sm`
 * a dense list. For a setting that applies at once use `Switch`, for one choice among several
 * `RadioGroup`, and for a set of related options the `CheckboxGroup` molecule.
 */
export function Checkbox({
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
}: CheckboxProps) {
  const { root, indicator } = box({ color, size, highlight, isInvalid })

  return (
    <ToggleLabel className={className} disabled={disabled} label={children}>
      {(controlClass) => (
        <RadixCheckbox.Root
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
          onCheckedChange={(value) => onCheckedChange?.(value === true)}
        >
          <RadixCheckbox.Indicator className={indicator()}>
            <Check size={size === 'sm' ? 12 : 14} />
          </RadixCheckbox.Indicator>
        </RadixCheckbox.Root>
      )}
    </ToggleLabel>
  )
}
