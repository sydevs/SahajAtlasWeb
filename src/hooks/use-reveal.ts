import { useTransition } from 'react'
import { useShallow } from 'zustand/react/shallow'

import { useResultsReveal } from '@/config/store'
import { DEFAULT_REVEAL } from '@/lib/shape'

export type RevealControls = {
  /** This is the rows revealed so far, at least one page. */
  shown: number
  /** This is whether the distant segment, beyond the boundary, has been reached. */
  showAll: boolean
  /** This is whether a reveal is currently rendering. It drives the control's loading state. */
  pending: boolean
  /** This reveals the next page. Hand it `revealRows`'s `next` value, which computes both fields. */
  revealMore: (next: { shown: number; showAll: boolean }) => void
}

/**
 * `key` identifies the result set the reveal belongs to, through `revealKey`.
 * Reading under a different key than the stored one yields the first page.
 * So a new search, a filter edit, or a re-sort resets the reveal by construction.
 * There is no reset call for a call site to forget.
 */
export const useReveal = (key: string): RevealControls => {
  const { storedKey, shown, showAll, revealMore } = useResultsReveal(
    useShallow((state) => ({
      storedKey: state.key,
      shown: state.shown,
      showAll: state.showAll,
      revealMore: state.revealMore,
    })),
  )
  // The reveal renders another page of unvirtualized cards, each formatting dates — enough to be
  // felt on a mid-range phone, and #98 profiled it as THE cost of the list rather than second to
  // the mounted rows, so the transition is load-bearing. As one, React keeps the current rows
  // interactive, and `pending` an honest loading state. The numbers: `lib/shape/reveal.ts`.
  const [pending, startTransition] = useTransition()
  const current = storedKey === key

  return {
    shown: current ? shown : DEFAULT_REVEAL,
    showAll: current ? showAll : false,
    pending,
    revealMore: (next) => startTransition(() => revealMore(key, next)),
  }
}
