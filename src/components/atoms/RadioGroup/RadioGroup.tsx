import type {
  ChoiceOption,
  FieldAriaProps,
  FieldStateProps,
  ValueProps,
} from '@/components/atoms/props'

import { type Ref, useId, useState } from 'react'

import { ChoiceOptionContent } from '@/components/atoms/choice-option'
import { useFieldGroup } from '@/components/atoms/field-context'
import { tv } from '@/styles/tv'

// A native `<input type="radio">` rather than a Radix primitive, so every option is visible at a
// glance. On a choice card the icon's circle stands in for the radio mark, which is visually
// hidden but still the native input, so arrow keys and focus behave as a radio group's do; the
// card draws the focus ring.
// A stacked list by default. A caller's layout (`grid grid-cols-2` for two cards side by side)
// replaces it, merged rather than appended so the two displays cannot fight.
const radioGroup = tv({ base: 'flex flex-col gap-2' })

// The selected option fills with the primary solid rather than a faint tint. The mark is a slot
// of the same recipe because it follows the card: the browser paints the native mark in
// `accent-color`, so an accent matching the card's own fill leaves an empty ring and the option
// reads as unchosen (#323).
const radioOption = tv({
  slots: {
    // The card IS the radio's tap target — a native mark is 16px, and the label activates the
    // input it wraps — so the 44px floor sits here on a touch screen (#432).
    // `relative` holds a choice card's visually hidden radio inside the card, so it scrolls with
    // it inside a scrolling drawer body.
    card: 'relative flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2.5 text-sm transition-colors pointer-coarse:min-h-11',
    mark: 'h-4 w-4 shrink-0',
    icon: 'flex-center size-9 shrink-0 rounded-full transition-colors',
  },
  variants: {
    checked: {
      true: {
        // As the solid Button and the checked Checkbox: the dark step 12 under white in
        // light mode, the ramp's solid and its on-colour in dark.
        card: 'border-primary-12 bg-primary-12 font-medium text-white dark:border-primary-9 dark:bg-primary-9 dark:text-primary-foreground',
        mark: 'accent-white dark:accent-primary-foreground',
        // Translucent white over whichever solid the card takes, so the danger fill keeps it too.
        icon: 'bg-white/20',
      },
      false: {
        card: 'border-gray-7 text-foreground hover:bg-gray-2',
        mark: 'accent-primary',
        icon: 'bg-gray-3 text-gray-11',
      },
    },
    // The radio mark is hidden behind the icon, so the card shows where focus is.
    withIcon: {
      true: {
        card: 'min-h-14 has-[:focus-visible]:focus-outline',
        mark: 'sr-only',
      },
    },
    // Inert: a card no one can press, on the neutral ramp at full opacity, as a disabled Checkbox.
    disabled: { true: { card: 'cursor-not-allowed' } },
    // Recolours to danger, colour only, with no layout shift; the group also sets `aria-invalid`.
    invalid: { true: {} },
  },
  compoundVariants: [
    {
      checked: false,
      invalid: true,
      class: { card: 'border-danger-7' },
    },
    {
      checked: true,
      invalid: true,
      class: {
        card: 'border-danger-9 bg-danger-9 text-danger-foreground dark:border-danger-9 dark:bg-danger-9 dark:text-danger-foreground',
        mark: 'accent-danger-foreground dark:accent-danger-foreground',
      },
    },
    {
      checked: false,
      disabled: true,
      class: { card: 'border-gray-7 bg-gray-4 text-gray-11 hover:bg-gray-4' },
    },
    {
      checked: true,
      disabled: true,
      class: {
        card: 'border-gray-9 bg-gray-9 text-gray-1 dark:border-gray-9 dark:bg-gray-9 dark:text-gray-1',
        mark: 'accent-gray-1',
      },
    },
  ],
})

export type RadioGroupProps = {
  /** The choices, in order. A choice with an `icon` draws as a choice card. */
  options: ChoiceOption[]
} & ValueProps<string> &
  FieldStateProps &
  FieldAriaProps & {
    className?: string
    /** The ref lands on the first radio, so react-hook-form can focus an invalid group (#102). */
    ref?: Ref<HTMLInputElement>
  }

/**
 * A vertical list of radio options drawn as selectable cards, for one choice among a few that
 * should all be visible at a glance, such as which week a class starts. An option with an `icon`
 * and a `hint` draws as a choice card. It is controlled through `value` and `onChange`; pair it
 * with react-hook-form's `Controller`. For many options use `Select`, and for an on/off setting
 * use `Checkbox`.
 */
export function RadioGroup({
  options,
  value,
  defaultValue,
  disabled,
  invalid: ownInvalid,
  onChange,
  onBlur,
  id,
  name,
  'aria-label': ariaLabel,
  'aria-labelledby': ownLabelledBy,
  'aria-describedby': ownDescribedBy,
  'aria-required': ownRequired,
  className,
  ref,
}: RadioGroupProps) {
  const {
    invalid,
    'aria-labelledby': labelledBy,
    'aria-describedby': describedBy,
    'aria-required': ariaRequired,
  } = useFieldGroup({
    invalid: ownInvalid,
    'aria-label': ariaLabel,
    'aria-labelledby': ownLabelledBy,
    'aria-describedby': ownDescribedBy,
    'aria-required': ownRequired,
  })
  const fallbackName = useId()
  // An uncontrolled group draws its own choice, so the cards recolour as it changes.
  const [chosen, setChosen] = useState(defaultValue)
  const current = value ?? chosen

  return (
    <div
      aria-describedby={describedBy}
      aria-disabled={disabled || undefined}
      aria-invalid={invalid || undefined}
      aria-label={ariaLabel}
      aria-labelledby={labelledBy}
      aria-required={ariaRequired}
      className={radioGroup({ className })}
      id={id}
      role="radiogroup"
    >
      {options.map((option, index) => {
        const checked = current === option.value
        const off = disabled || option.disabled
        const slots = radioOption({
          checked,
          invalid,
          disabled: off,
          withIcon: Boolean(option.icon),
        })

        return (
          <label key={option.value} className={slots.card()} title={option.title}>
            <input
              ref={index === 0 ? ref : undefined}
              checked={checked}
              className={slots.mark()}
              disabled={off}
              name={name ?? fallbackName}
              type="radio"
              value={option.value}
              onBlur={onBlur}
              onChange={() => {
                setChosen(option.value)
                onChange?.(option.value)
              }}
            />
            <ChoiceOptionContent
              end
              stacked
              iconFrameClassName={slots.icon()}
              mutedClassName={checked ? '' : 'text-gray-11'}
              option={option}
            />
          </label>
        )
      })}
    </div>
  )
}
