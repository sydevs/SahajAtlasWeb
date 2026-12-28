import type { ChoiceOption } from '@/components/atoms/props'

import { type ComponentType, type ReactNode } from 'react'
import clsx from 'clsx'

import { Glyph } from '@/components/atoms/Icons'

type TextSlot = ComponentType<{ className?: string; children?: ReactNode }>

const Text: TextSlot = ({ className, children }) => <span className={className}>{children}</span>

type ChoiceOptionContentProps = {
  /** The choice to draw. */
  option: ChoiceOption
  /** The element that holds the label, for a part (Radix `ItemText`) that must own it. */
  label?: TextSlot
  /** Puts the hint under the label and lets both wrap, rather than truncating them in a row. */
  stacked?: boolean
  /** Pushes the count to the end of the row. */
  end?: boolean
  /** Draws the icon inside a frame with these classes, for an icon that sits in a circle. */
  iconFrameClassName?: string
  /** The colour of the hint and the count, where the control's state changes it. */
  mutedClassName?: string
}

/**
 * How `Select`, `RadioGroup`, `ToggleGroup` and `LanguagePicker` all draw a `ChoiceOption`: its
 * icon, label, hint and count, in that order. Each control adds its own box and state around it,
 * so a part of an option shown in one is shown in the others.
 */
export function ChoiceOptionContent({
  option,
  stacked = false,
  end = false,
  iconFrameClassName,
  mutedClassName = 'text-gray-11',
  label: Label = Text,
}: ChoiceOptionContentProps) {
  const { icon, label, hint, count } = option
  const glyph = icon && <Glyph className="text-[18px]" icon={icon} />

  return (
    <>
      {icon && (iconFrameClassName ? <span className={iconFrameClassName}>{glyph}</span> : glyph)}
      {stacked ? (
        hint ? (
          <span className="flex min-w-0 flex-col gap-0.5">
            <Label className="leading-tight font-semibold">{label}</Label>
            <span className={clsx('text-xs leading-snug font-normal', mutedClassName)}>{hint}</span>
          </span>
        ) : (
          <Label className="min-w-0">{label}</Label>
        )
      ) : (
        <>
          <Label className="truncate">{label}</Label>
          {hint && (
            <span className={clsx('truncate text-xs font-normal', mutedClassName)}>{hint}</span>
          )}
        </>
      )}
      {count !== undefined && (
        <span
          className={clsx('text-xs font-normal tabular-nums', mutedClassName, end && 'ms-auto')}
        >
          {count}
        </span>
      )}
    </>
  )
}
