import type { ListingDraft } from '@/lib/event-submission'
import type { ListingErrors } from '@/lib/listing-checks'
import type { ReactNode } from 'react'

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

/** A heading for a group of fields inside a step. */
export function GroupHeading({ title, help }: { title: string; help?: string }) {
  return (
    <div className="flex flex-col gap-0.5">
      <h4 className="text-base font-semibold">{title}</h4>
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
 * Scrolls the flow's own panel body — never the host's page, which `scrollIntoView` would move
 * too — so `element` shows: from its top (`start`), or down to its last line (`end`), as far as
 * the panel's height allows.
 */
export function scrollPanelTo(
  element: HTMLElement,
  edge: 'start' | 'end',
  { smooth }: { smooth: boolean },
) {
  const body = element.closest<HTMLElement>('[data-band="body"]')

  if (!body) return

  const box = element.getBoundingClientRect()
  const frame = body.getBoundingClientRect()
  // The body's own padding keeps the edge off the panel's border.
  const by =
    edge === 'start'
      ? box.top - frame.top - 8
      : Math.min(box.bottom - frame.bottom + 24, box.top - frame.top - 8)

  if (edge === 'end' && by <= 0) return
  body.scrollTo({ top: body.scrollTop + by, behavior: smooth ? 'smooth' : 'auto' })
}
