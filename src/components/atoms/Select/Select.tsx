import type {
  ChoiceOption,
  FieldAriaProps,
  FieldStateProps,
  ValueProps,
} from '@/components/atoms/props'

import { type ReactNode, type Ref } from 'react'
import * as RadixSelect from '@radix-ui/react-select'
import { ChevronDown } from 'lucide-react'

import { ChoiceOptionContent } from '@/components/atoms/choice-option'
import { useFieldControl } from '@/components/atoms/field-context'
import { popoverPanel } from '@/components/atoms/Popover/panel'
import { tv } from '@/styles/tv'
import { frameCollision, overlayContainer } from '@/lib/overlay'

// Shared chrome for every field-like control: this Select's trigger, the Input/Textarea atoms and
// the date bounds. `invalid` is a variant here, so no caller re-implements the border ternary;
// `highlight` tints the field primary to flag an active filter, and comes from the filter's field.
//
// **`field-size` is a floor, not a type choice (#322)**, with its sizes in `globals.css`: a caller
// must not pass a `text-*` through `className`, which emits after it and silently outranks it
// (`src/styles/mobile-zoom.test.ts` refuses one).
//
// ⚠ **`field-height` is the 44px tap floor on touch (#432)**, drawn rather than `touch-target`
// because an `<input>` renders no `::after`, and a height so `multiline`'s `h-auto` replaces it.
export const fieldChrome = tv({
  base: 'field-height w-full rounded-lg border bg-background px-3 field-size text-foreground focus-ring transition-colors disabled:opacity-disabled',
  variants: {
    invalid: { true: 'border-danger-7', false: 'border-gray-7' },
    /** A trigger lays its value out against the chevron. A plain input does not. */
    trigger: { true: 'inline-flex items-center justify-between gap-2' },
    /** Textareas grow with their content instead of holding the field height. */
    multiline: { true: 'field-sizing-content h-auto max-h-60 field-rows py-2' },
    /** Active-filter tint: a primary background makes an in-use field stand out. */
    highlight: { true: 'border-primary-7 bg-primary-2' },
  },
})

const LISTBOX = popoverPanel({
  surface: 'background',
  fitHeight: true,
  className: 'max-h-72 w-[var(--radix-select-trigger-width)] overflow-hidden',
})

/**
 * The inside both field triggers render — separate because the trigger ELEMENTS are not ours to
 * share: Radix owns the `Select`'s, the `Popover` atom the filters'. `min-w-0` on a wrapper is
 * what lets `truncate` engage (a flex item refuses to shrink below its text), since
 * `RadixSelect.Value` drops a `className`; no `RadixSelect.Icon`, so the chevron is a flex child.
 */
function TriggerInside({ children }: { children: ReactNode }) {
  return (
    <>
      <span className="min-w-0 truncate">{children}</span>
      <ChevronDown className="h-4 w-4 shrink-0 opacity-70" />
    </>
  )
}

export type FieldTriggerProps = {
  /** What the trigger says: the chosen value, or what choosing would mean. */
  children: ReactNode
}

/**
 * A field-shaped trigger for a control that is not a `Select` — the filters' language dropdown,
 * which hands its trigger to the `Popover` atom and so owns no Radix trigger of its own.
 *
 * It renders the span the `Popover` atom expects. A Radix `Select` keeps its own trigger element
 * and shares only the inside, since Radix needs the trigger to be its own node.
 */
export function FieldTrigger({ children }: FieldTriggerProps) {
  const { invalid, highlight } = useFieldControl({})

  return (
    <span className={fieldChrome({ highlight, invalid, trigger: true })}>
      <TriggerInside>{children}</TriggerInside>
    </span>
  )
}

export type SelectProps = {
  /** The choices, in order. The trigger shows the chosen label alone. */
  options: ChoiceOption[]
  /** What the trigger says while nothing is chosen. */
  placeholder?: string
} & ValueProps<string> &
  FieldStateProps &
  FieldAriaProps & {
    className?: string
    /** The ref lands on the trigger, so react-hook-form can focus an invalid field (#102). */
    ref?: Ref<HTMLButtonElement>
  }

/**
 * A dropdown for choosing one value from a list of fixed options, on @radix-ui/react-select.
 * It is controlled through `value` and `onChange` (pair it with react-hook-form's
 * `Controller`), and its listbox portals inside the theme root so it stays brand and light/dark
 * themed. For two or three options all visible at once use `RadioGroup`, and for free text
 * use `Input`.
 */
export function Select({
  options,
  placeholder,
  value,
  defaultValue,
  disabled,
  invalid: ownInvalid,
  onChange,
  onBlur,
  id: ownId,
  name,
  'aria-label': ariaLabel,
  'aria-describedby': ownDescribedBy,
  'aria-labelledby': labelledBy,
  'aria-required': ownRequired,
  className,
  ref,
}: SelectProps) {
  const {
    id,
    invalid,
    highlight,
    'aria-describedby': describedBy,
    'aria-required': ariaRequired,
  } = useFieldControl({
    id: ownId,
    invalid: ownInvalid,
    'aria-describedby': ownDescribedBy,
    'aria-required': ownRequired,
  })

  return (
    <RadixSelect.Root
      defaultValue={defaultValue}
      disabled={disabled}
      name={name}
      value={value}
      onValueChange={onChange}
    >
      <RadixSelect.Trigger
        ref={ref}
        aria-describedby={describedBy}
        aria-invalid={invalid || undefined}
        aria-label={ariaLabel}
        aria-labelledby={labelledBy}
        aria-required={ariaRequired}
        className={fieldChrome({ invalid, highlight, trigger: true, className })}
        id={id}
        onBlur={onBlur}
      >
        <TriggerInside>
          <RadixSelect.Value placeholder={placeholder} />
        </TriggerInside>
      </RadixSelect.Trigger>

      <RadixSelect.Portal container={overlayContainer()}>
        {/* `position="popper"` exposes `--radix-select-trigger-width`. So the
            listbox matches the trigger's width, instead of sizing to its longest option. */}
        <RadixSelect.Content
          className={LISTBOX}
          {...frameCollision()}
          position="popper"
          sideOffset={4}
        >
          <RadixSelect.Viewport className="min-h-0 flex-1 overflow-y-auto p-1">
            {options.map((option) => (
              <RadixSelect.Item
                key={option.value}
                className="relative flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-sm text-foreground outline-none select-none data-[disabled]:cursor-not-allowed data-[disabled]:opacity-disabled data-[highlighted]:bg-primary-4 data-[state=checked]:font-semibold pointer-coarse:py-3.5"
                disabled={option.disabled}
                title={option.title}
                value={option.value}
              >
                <ChoiceOptionContent end stacked label={RadixSelect.ItemText} option={option} />
              </RadixSelect.Item>
            ))}
          </RadixSelect.Viewport>
        </RadixSelect.Content>
      </RadixSelect.Portal>
    </RadixSelect.Root>
  )
}
