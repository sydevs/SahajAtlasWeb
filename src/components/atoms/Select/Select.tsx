import { type ReactNode, type Ref } from 'react'
import * as RadixSelect from '@radix-ui/react-select'
import { ChevronDown } from 'lucide-react'

import { popoverPanel } from '@/components/atoms/Popover/panel'
import { tv } from '@/styles/tv'
import { frameCollision, overlayContainer } from '@/lib/overlay'

// Shared chrome for every field-like control: this Select's trigger, the Input/Textarea atoms and
// the date bounds. `isInvalid` is a variant here, so no caller re-implements the border ternary;
// `highlight` tints the field primary to flag an active filter (see FilterView).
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
    isInvalid: { true: 'border-danger-7', false: 'border-gray-7' },
    /** A trigger lays its value out against the chevron. A plain input does not. */
    trigger: { true: 'inline-flex items-center justify-between gap-2' },
    /** Textareas grow with their content instead of holding the field height. */
    multiline: { true: 'field-sizing-content h-auto max-h-60 field-rows py-2' },
    /** Active-filter tint: a primary background makes an in-use field stand out. */
    highlight: { true: 'border-primary-7 bg-primary-2' },
  },
  defaultVariants: { isInvalid: false, trigger: false },
})

// The listbox is a floating surface like the Popover atom's panel, so it reads that skin and
// adds only its own layout: the trigger-width token `position="popper"` exposes, and a capped
// height its viewport scrolls inside.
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
  /** The field's current value, or the copy standing in for "any". */
  children: ReactNode
  /** Primary-tint the trigger to flag an active field. */
  highlight?: boolean
  /** Danger-border the trigger to flag a validation error, as `Select`'s own does. */
  isInvalid?: boolean
}

/**
 * A field-shaped trigger for a control that is not a `Select` — the filters' language dropdown,
 * which hands its trigger to the `Popover` atom and so owns no Radix trigger of its own.
 *
 * It renders the span the `Popover` atom expects. A Radix `Select` keeps its own trigger element
 * and shares only the inside, since Radix needs the trigger to be its own node.
 */
export function FieldTrigger({ children, highlight, isInvalid }: FieldTriggerProps) {
  return (
    <span className={fieldChrome({ highlight, isInvalid, trigger: true })}>
      <TriggerInside>{children}</TriggerInside>
    </span>
  )
}

// A select built on @radix-ui/react-select. It is controlled through
// `value` and `onValueChange` (pair it with react-hook-form's Controller
// for forms). The listbox portals into the theme root, so it stays brand
// and light-dark themed.
export type SelectProps = {
  /** The trigger's id, for a `<label htmlFor>` (FormField) to name it. */
  id?: string
  value?: string
  defaultValue?: string
  onValueChange?: (value: string) => void
  onBlur?: () => void
  name?: string
  disabled?: boolean
  placeholder?: string
  'aria-label'?: string
  /** Id of the field's error or description text. It is forwarded to the trigger for screen readers. */
  'aria-describedby'?: string
  'aria-labelledby'?: string
  'aria-required'?: boolean
  /** Danger-border the trigger and set `aria-invalid` to flag a validation error. */
  isInvalid?: boolean
  /** Primary-tint the trigger to flag an active field. */
  highlight?: boolean
  children: ReactNode
  className?: string
  /**
   * The ref lands on the trigger, the one focusable part: react-hook-form can only move focus to
   * an invalid field it holds a ref for, and skips one without it silently (#102).
   */
  ref?: Ref<HTMLButtonElement>
}

export function Select({
  id,
  value,
  defaultValue,
  onValueChange,
  onBlur,
  name,
  disabled,
  placeholder,
  'aria-label': ariaLabel,
  'aria-describedby': describedBy,
  'aria-labelledby': labelledBy,
  'aria-required': ariaRequired,
  isInvalid,
  highlight,
  children,
  className,
  ref,
}: SelectProps) {
  return (
    <RadixSelect.Root
      defaultValue={defaultValue}
      disabled={disabled}
      name={name}
      value={value}
      onValueChange={onValueChange}
    >
      <RadixSelect.Trigger
        ref={ref}
        aria-describedby={describedBy}
        aria-invalid={isInvalid || undefined}
        aria-label={ariaLabel}
        aria-labelledby={labelledBy}
        aria-required={ariaRequired}
        className={fieldChrome({ isInvalid, highlight, trigger: true, className })}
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
            {children}
          </RadixSelect.Viewport>
        </RadixSelect.Content>
      </RadixSelect.Portal>
    </RadixSelect.Root>
  )
}

export type SelectItemProps = {
  value: string
  textValue?: string
  children: ReactNode
  className?: string
}

export function SelectItem({ value, textValue, children, className }: SelectItemProps) {
  return (
    <RadixSelect.Item
      className={`relative flex cursor-pointer items-center rounded-lg px-3 py-2 text-sm text-foreground outline-none select-none data-[highlighted]:bg-primary-4 data-[state=checked]:font-semibold ${
        className ?? ''
      }`}
      textValue={textValue}
      value={value}
    >
      <RadixSelect.ItemText>{children}</RadixSelect.ItemText>
    </RadixSelect.Item>
  )
}
