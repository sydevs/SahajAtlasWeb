import type { ReactNode } from 'react'

import { useTranslation } from 'react-i18next'

import { Button } from '@/components/atoms/Button'
import { tv } from '@/styles/tv'

export type SummaryListRow = {
  /** The row's own key, stable across renders. */
  id: string
  /** Names the line, small above its value, such as "When". */
  label: string
  /** What the row says now. */
  value: ReactNode
  /** What it said before; its presence makes the row a Was/Now pair. */
  previous?: string
  /** Greys a value that stands in for nothing given ("Not added"). */
  muted?: boolean
  /** The quiet button at the row's end: its word (Edit, Add, Undo) and what it does. */
  action?: { word: string; onClick: () => void }
}

export type SummaryListProps = {
  /** The lines, top to bottom. */
  rows: SummaryListRow[]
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
export function SummaryList({ rows }: SummaryListProps) {
  const { t } = useTranslation()
  const slots = list()

  return (
    <dl className={slots.base()}>
      {rows.map(({ id, label, value, previous, muted, action }) => (
        // A row is a `<div>` holding one term and its description, the one wrapper a `<dl>`
        // allows. The action sits in the term's line, so it lines up with the label it names.
        <div key={id} className={slots.row()}>
          <dt className={slots.term()}>
            <span className={slots.label()}>{label}</span>
            {action && (
              <span className={slots.action()}>
                {/* The name leads with the word shown, then the row, so speech input can say
                    what it sees (WCAG 2.5.3) and a screen reader hears which row it ends. */}
                <Button
                  aria-label={`${action.word}: ${label}`}
                  color="primary"
                  size="sm"
                  variant="ghost"
                  onClick={action.onClick}
                >
                  {action.word}
                </Button>
              </span>
            )}
          </dt>
          {previous !== undefined ? (
            <dd className={slots.change()}>
              <span className={slots.changeLabel()}>{t('correction.changes.was')}</span>
              <span className="text-gray-11">{previous}</span>
              <span className={slots.changeLabel()}>{t('correction.changes.now')}</span>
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
