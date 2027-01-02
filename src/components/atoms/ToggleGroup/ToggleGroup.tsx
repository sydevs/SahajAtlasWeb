import type {
  ChoiceOption,
  FieldAriaProps,
  FieldStateProps,
  ValueProps,
} from '@/components/atoms/props'

import { type CSSProperties, type FocusEvent } from 'react'
import * as RadixToggleGroup from '@radix-ui/react-toggle-group'

import { ChoiceOptionContent } from '@/components/atoms/choice-option'
import { useFieldGroup } from '@/components/atoms/field-context'
import { type VariantProps, tv } from '@/styles/tv'

// Wraps @radix-ui/react-toggle-group.
const toggleGroup = tv({
  slots: {
    root: 'inline-flex items-center',
    // ⚠ Hover is scoped to `state=off`: a bare `enabled:hover:` outranks the chosen item's fill.
    // ⚠ The `pointer-coarse` pair is the 44px tap floor (#432), and it is a drawn size rather
    // than the `touch-target` utility on purpose: the items are flush, so an invisible area
    // wider than an item would sit over its neighbour and take the neighbour's taps instead.
    item: 'relative inline-flex items-center justify-center gap-1.5 border border-gray-6 bg-background px-2 text-sm font-medium text-foreground focus-ring transition-colors select-none focus-visible:z-[1] disabled:opacity-disabled data-[state=off]:enabled:hover:bg-gray-3 data-[state=on]:z-[1] data-[state=on]:border-primary-12 data-[state=on]:bg-primary-12 data-[state=on]:text-white dark:data-[state=on]:border-primary-9 dark:data-[state=on]:bg-primary-9 dark:data-[state=on]:text-primary-foreground',
  },
  variants: {
    /** `sm` for the dense filter rows; `md` for a form, as tall as its fields (`field-height`). */
    size: {
      sm: { item: 'h-8 min-w-8 pointer-coarse:h-11 pointer-coarse:min-w-11' },
      // No minimum width: the caller's grid or `proportional` sizes the items, and a floor would
      // push a row of narrow cells off a phone-width form.
      md: { item: 'field-height' },
    },
    /** One segmented control, flush with shared borders, rather than separate pills. */
    joined: {
      false: { root: 'flex-wrap gap-1', item: 'rounded-lg' },
      // Segmented: natural-width items in a single row, flush with overlapping
      // (collapsed) borders, only the outer corners rounded.
      true: {
        // ⚠ One pixel over the 44px floor on a touch screen: the later sibling owns the collapsed
        // border's column, so a 44px item answers to 43 (#432). ⚠ The collapse runs on the END
        // edge so every item loses the same pixel — on the START edge the first item alone was
        // never pulled back over a neighbour, and in a grid no `min-w` returns it (#599).
        item: '-me-px rounded-none first:rounded-s-lg last:me-0 last:rounded-e-lg pointer-coarse:min-w-[45px]',
      },
    },
    /** Fills its row, each item as wide as its label plus an equal share of what is left. */
    proportional: {
      // ⚠ `shrink-0` keeps the shortened text whole in a row short of room: centred, it runs into
      // the item's own padding, where text that shrank by 0.01px would draw its "…" in Safari. It
      // names `.truncate` rather than every span, so an option's count keeps its own sizing.
      // ⚠ The touch floor is `--sy-item-min`, set on the root below, not `joined`'s flat 45px:
      // items sized by their labels need a floor the row can give every one of them.
      true: {
        root: 'flex',
        item: 'min-w-0 flex-auto pointer-coarse:min-w-[var(--sy-item-min,45px)] [&>.truncate]:shrink-0',
      },
    },
    // An answered filter: tints the UNSELECTED items primary, and the chosen one keeps its solid
    // fill. Colour only, so nothing moves. It comes from the filter's field, never a prop.
    highlight: {
      true: {
        item: 'border-primary-6 bg-primary-2 text-primary-12 data-[state=off]:enabled:hover:bg-primary-3',
      },
    },
    // Validation error: this recolours to danger. The unselected items get
    // a danger border. The SELECTED item swaps its primary fill for the
    // danger solid. This changes colour only, with no layout shift. The
    // root also sets `aria-invalid`.
    invalid: {
      true: {
        item: 'border-danger-7 data-[state=on]:border-danger-9 data-[state=on]:bg-danger-9 data-[state=on]:text-danger-foreground dark:data-[state=on]:border-danger-9 dark:data-[state=on]:bg-danger-9 dark:data-[state=on]:text-danger-foreground',
      },
    },
  },
})

type ToggleGroupSize = NonNullable<VariantProps<typeof toggleGroup>['size']>

// This discriminates on `type`, so `value` and `onChange` are a string for single-select, or a
// string array for multi-select, matching Radix's own overloads.
type SelectionProps =
  | ({
      /** Whether one item or any number can be on. It sets the type of `value`. */
      type: 'single'
    } & ValueProps<string>)
  | ({ type: 'multiple' } & ValueProps<string[]>)

export type ToggleGroupProps = {
  /** The items, in order. Each draws its icon, label, hint and count. */
  options: ChoiceOption[]
  /** The items' height. */
  size?: ToggleGroupSize
  /** Whether the items draw as one segmented control or as separate pills. */
  joined?: boolean
  /** Fills the row with items sized by their labels, so a long one is not crowded. */
  proportional?: boolean
  /** Classes for every item, where the group's layout needs them spaced or aligned. */
  itemClassName?: string
} & SelectionProps &
  FieldStateProps &
  Omit<FieldAriaProps, 'name'> & {
    className?: string
  }

/**
 * A row of toggle buttons for picking one item or several: the filters' format and day-of-week
 * rows, and the choice rows of a form. `sm` fits dense filter rows and `md` a form, as tall as
 * its fields. For one choice among a few options that each need a sentence, use `RadioGroup`;
 * for a long list use `Select`.
 */
export function ToggleGroup({
  options,
  joined = false,
  proportional = false,
  size = 'sm',
  itemClassName,
  disabled,
  invalid: ownInvalid,
  id,
  'aria-label': ariaLabel,
  'aria-labelledby': ownLabelledBy,
  'aria-describedby': ownDescribedBy,
  'aria-required': ownRequired,
  className,
  ...selection
}: ToggleGroupProps) {
  const {
    invalid,
    highlight,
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
  // The error border lives on the items (see the `invalid` variant), so the root itself stays
  // unstyled by it.
  const { root, item } = toggleGroup({ joined, proportional, size, highlight, invalid })
  // Blur belongs to the group: it fires when focus leaves every item, not between two of them.
  const onBlur = (event: FocusEvent<HTMLDivElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget)) selection.onBlur?.()
  }
  const items = options.map((option) => (
    <RadixToggleGroup.Item
      key={option.value}
      className={item({ className: itemClassName })}
      disabled={option.disabled}
      title={option.title}
      value={option.value}
    >
      <ChoiceOptionContent
        mutedClassName="text-gray-11 in-data-[state=on]:text-inherit"
        option={option}
      />
    </RadixToggleGroup.Item>
  ))
  const rootProps = {
    'aria-describedby': describedBy,
    'aria-invalid': invalid || undefined,
    'aria-label': ariaLabel,
    'aria-labelledby': labelledBy,
    className: root({ className }),
    disabled,
    id,
    onBlur,
    // The `proportional` touch floor, until the row is too narrow to give every item one: held
    // there, the items would overrun it. ⚠ 47px answers to 44: a chosen item on each side owns
    // both shared borders, and an item of uneven width starts part-way into a pixel.
    style: proportional
      ? ({ '--sy-item-min': `min(47px, 100% - ${46 * (options.length - 1)}px)` } as CSSProperties)
      : undefined,
  }

  // Radix types the two kinds apart, so each gets its own root; `aria-required` is valid on the
  // single choice's `radiogroup`, not on a plain `group`.
  return selection.type === 'single' ? (
    <RadixToggleGroup.Root
      {...rootProps}
      aria-required={ariaRequired || undefined}
      defaultValue={selection.defaultValue}
      type="single"
      value={selection.value}
      onValueChange={selection.onChange}
    >
      {items}
    </RadixToggleGroup.Root>
  ) : (
    <RadixToggleGroup.Root
      {...rootProps}
      defaultValue={selection.defaultValue}
      type="multiple"
      value={selection.value}
      onValueChange={selection.onChange}
    >
      {items}
    </RadixToggleGroup.Root>
  )
}
