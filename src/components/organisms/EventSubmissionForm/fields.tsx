import type { ListingDraft } from '@/lib/event-submission'
import type { ListingErrors } from '@/lib/listing-checks'
import type { ReactNode } from 'react'

import { Button } from '@/components/atoms/Button'

/** The Events title's own bound. */
export const TITLE_MAX = 100
/** The contact and room fields' bound on an Event. */
export const CONTACT_MAX = 100

export type StepProps = {
  draft: ListingDraft
  errors?: ListingErrors
  onChange: (patch: Partial<ListingDraft>) => void
}

/** A step's own heading, with the one line under it that says what the step is for. */
export function StepHeading({ title, intro }: { title: string; intro?: string }) {
  return (
    <div className="flex flex-col gap-1">
      <h3 className="text-lg leading-snug font-semibold">{title}</h3>
      {intro && <p className="text-sm text-gray-11">{intro}</p>}
    </div>
  )
}

/**
 * A heading for a group of fields inside a step. `level` 4 sits under a `StepHeading`; 3 is for a
 * step that opens on its first question and so carries no heading of its own, where a group at 4
 * would be the step's first heading and skip a level (WCAG 1.3.1).
 */
export function GroupHeading({
  title,
  help,
  level = 3,
}: {
  title: string
  help?: string
  level?: 3 | 4
}) {
  const Heading = level === 3 ? 'h3' : 'h4'

  return (
    <div className="flex flex-col gap-0.5">
      <Heading className="text-base font-semibold">{title}</Heading>
      {help && <p className="text-sm text-gray-11">{help}</p>}
    </div>
  )
}

/**
 * A step's part of the listing, read back as the class page will show it, once the fields above
 * hold enough to read back. Polite, so a screen reader hears the line change as the fields do; the
 * region stays mounted while it is empty, so the first line is announced too.
 */
export function ListingPreview({ children }: { children?: ReactNode }) {
  return (
    <div aria-live="polite">
      {children && (
        <div className="flex flex-col gap-2 rounded-lg bg-gray-2 px-3 py-3">{children}</div>
      )}
    </div>
  )
}

/**
 * A quiet action at the end of a row — Edit, Add, Undo, Remove, Change. Its accessible name is the
 * word it shows, then what it acts on ("Edit: Where"), so a speech-input visitor can say the word
 * they see (WCAG 2.5.3) and a screen reader hears which row it belongs to.
 */
export function RowAction({
  word,
  name,
  className,
  onClick,
}: {
  word: string
  name: string
  className?: string
  onClick: () => void
}) {
  return (
    <Button
      aria-label={`${word}: ${name}`}
      className={className}
      color="primary"
      size="sm"
      variant="ghost"
      onClick={onClick}
    >
      {word}
    </Button>
  )
}
