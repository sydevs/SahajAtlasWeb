import type { RevealMore } from '@/lib/shape'

import { useEffect, useRef } from 'react'
import clsx from 'clsx'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/atoms/Button'
import { SpinnerGlyph } from '@/components/atoms/Icons'

export interface LoadMoreProps {
  /** What the control offers next. Left out once everything is revealed. */
  more?: RevealMore
  /** Rows on screen, for the polite announcement. */
  shown: number
  /** Rows reachable, for the same announcement. */
  total: number
  /**
   * Whether a reveal has happened yet. The live region is always mounted. A
   * region added to the DOM alongside its text is not announced on its own.
   * So this region stays empty until the first press. This way, arriving at
   * the list announces nothing.
   */
  announce: boolean
  /**
   * Reveal the next page as soon as the control scrolls into view, without a
   * press. The parent decides when that is appropriate — see the note on the
   * observer below.
   */
  auto?: boolean
  /**
   * Whether the last reveal is still rendering. Nothing is fetched — every
   * match is already in memory. But a page of cards is real work. So the
   * control shows that, and stops taking presses until it finishes.
   */
  loading?: boolean
  /**
   * Reveal the next page. This forwards the trigger, because the two differ
   * in one important way. A `'press'` may need focus moved, since the last
   * press unmounts the button. An `'auto'` reveal must never touch focus,
   * because the reader only scrolled.
   */
  onReveal: (trigger: 'press' | 'auto') => void
}

/**
 * The foot of the search results list: the reveal control plus the polite live region that
 * reports the new total.
 *
 * It stays mounted even with no `more`, because the LAST press unmounts the button — a
 * live region inside it would vanish in the same commit as the change it exists to announce.
 *
 * `more` carries WHICH reveal is on offer. `'farther'` reaches past the distance boundary and is
 * the list's only distance affordance, so it says plainly that nearby events have run out.
 *
 * No ref is exposed for focus: the button is the same DOM node across a press, and `more` tells
 * the parent when a press unmounted it.
 */
export function LoadMore({
  more,
  shown,
  total,
  announce,
  auto = false,
  loading = false,
  onReveal,
}: LoadMoreProps) {
  const { t } = useTranslation()
  const buttonRef = useRef<HTMLButtonElement>(null)

  // `onReveal` is a fresh closure every render, so a ref holds it and the observer's dependency
  // list stays `auto` alone. Otherwise a fresh IntersectionObserver each render fires at once for
  // an already-visible target, turning every re-render into another reveal. `EventCard` uses
  // the same mount-once-with-a-live-ref shape for the pin highlight.
  const revealRef = useRef(onReveal)

  revealRef.current = onReveal

  // Auto-reveal as the reader reaches the foot, so scrolling through nearby results needs no
  // press. The button stays: it is the observed element, and the keyboard and screen-reader path,
  // which never depends on a scroll event. Self-limiting, since each reveal inserts a page ABOVE
  // it; the parent withholds `auto` at the segment boundary, so distant events stay a choice.
  useEffect(() => {
    const button = buttonRef.current

    if (!auto || !button || typeof IntersectionObserver === 'undefined') return

    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) revealRef.current('auto')
    })

    observer.observe(button)

    return () => observer.disconnect()
  }, [auto])

  return (
    // This has no vertical padding once the button is gone: the only child
    // left is the `sr-only` region, which is absolutely positioned and
    // contributes no height. Otherwise the padding would be a blank strip
    // under every fully-revealed list.
    <div className={clsx('flex flex-col items-center gap-2 px-gutter', more && 'py-4')}>
      {more && (
        // Busy, never `disabled`, and not through the Button's own `loading`, which also sets
        // `disabled`: a browser unfocuses a disabled element, so a keyboard user pressing this
        // would be dropped to <body> and never brought back. `aria-busy` says the same without
        // leaving the tab order, and the parent's `pending` guard makes a second press a no-op.
        <Button
          ref={buttonRef}
          aria-busy={loading || undefined}
          color="neutral"
          size="sm"
          variant="flat"
          onClick={() => onReveal('press')}
        >
          {loading && <SpinnerGlyph aria-hidden className="size-5" />}
          {more === 'farther' ? t('search.results.farther') : t('common.chrome.show_more')}
        </Button>
      )}
      <span aria-live="polite" className="sr-only" role="status">
        {announce ? t('search.a11y.results_showing', { shown, total }) : ''}
      </span>
    </div>
  )
}
