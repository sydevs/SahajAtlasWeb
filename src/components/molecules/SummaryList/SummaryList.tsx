import type { ReactNode } from 'react'

import { tv } from '@/styles/tv'

export type SummaryListRow = {
  /** Stable across renders: a row's own key. */
  id: string
  label: ReactNode
  /** What the row says now. A muted row reads as nothing given ("Not added"). */
  value: ReactNode
  /** What it said before, for a row that shows a change. Its presence makes the row a Was/Now pair. */
  previous?: ReactNode
  /** Greys the value, for a row whose value stands in for nothing given. */
  muted?: boolean
  /** At the row's end: Edit, Add, Undo. */
  action?: ReactNode
}

export type SummaryListProps = {
  rows: SummaryListRow[]
  /** Names the before and after lines of a changed row ("Was", "Now"). Copy stays a prop. */
  changeLabels?: { previous: string; current: string }
  className?: string
}

const list = tv({
  slots: {
    base: 'flex flex-col divide-y divide-divider rounded-lg border border-divider',
    row: 'flex flex-col gap-0.5 px-4 py-3',
    term: 'flex min-h-6 items-center justify-between gap-3',
    label: 'text-xs font-medium text-gray-11',
    value: 'text-sm leading-snug break-words',
    change: 'grid grid-cols-[auto_1fr] gap-x-2 text-sm leading-snug',
    changeLabel: 'text-xs leading-5 text-gray-11',
    action: '-my-2 shrink-0',
  },
  variants: {
    muted: { true: { value: 'text-gray-11' } },
  },
})

/**
 * Labelled lines, each with an optional action at its end: a listing read back before it is
 * sent, with Edit on each line, or the lines a correction changes, each as Was and Now with Undo.
 * A description list, so a screen reader hears each label with its value.
 */
export function SummaryList({ rows, changeLabels, className }: SummaryListProps) {
  const slots = list()

  return (
    <dl className={slots.base({ className })}>
      {rows.map(({ id, label, value, previous, muted, action }) => (
        // A row is a `<div>` holding one term and its description, the one wrapper a `<dl>`
        // allows. The action sits in the term's line, so it lines up with the label it names.
        <div key={id} className={slots.row()}>
          <dt className={slots.term()}>
            <span className={slots.label()}>{label}</span>
            {action && <span className={slots.action()}>{action}</span>}
          </dt>
          {previous !== undefined && changeLabels ? (
            <dd className={slots.change()}>
              <span className={slots.changeLabel()}>{changeLabels.previous}</span>
              <span className="text-gray-11">{previous}</span>
              <span className={slots.changeLabel()}>{changeLabels.current}</span>
              <span className="font-medium">{value}</span>
            </dd>
          ) : (
            <dd className={list({ muted }).value()}>{value}</dd>
          )}
        </div>
      ))}
    </dl>
  )
}
