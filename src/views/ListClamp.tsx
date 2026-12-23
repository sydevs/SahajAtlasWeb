import { type FocusEvent, type ReactNode, createContext, useContext, useState } from 'react'
import { flushSync } from 'react-dom'
import { useTranslation } from 'react-i18next'
import clsx from 'clsx'

import { Button } from '@/components/atoms/Button'
import { useElementHeight } from '@/hooks/use-measured'

// Rows that would hide under this much are shown instead: a button for one row is a tap for nothing.
const SLACK_PX = 96

/**
 * Whether the visitor has opened the lists, and how they do. Held by `InlineLayout`, which outlives
 * every view, so one "Show more" opens every list for the rest of the visit.
 */
export const ListsOpenContext = createContext<{ open: boolean; openAll: () => void }>({
  open: false,
  openAll: () => {},
})

/**
 * A long list in the inline embed, cut to `--sy-list-cap` under a fade with "Show more", so the
 * atlas starts short enough to scroll past to the host's page. `InlineLayout` sets the cap where
 * the script asks for it (`collapse=true`); where it is unset (a drawer, a host's own scrolling
 * box, the default) the list renders whole. One press, or Tab reaching a hidden row, opens them all.
 */
export function ListClamp({ children }: { children: ReactNode }) {
  const { t } = useTranslation()
  const { open, openAll } = useContext(ListsOpenContext)
  const [box, setBox] = useState<HTMLDivElement | null>(null)
  const [probe, setProbe] = useState<HTMLDivElement | null>(null)
  const [content, setContent] = useState<HTMLDivElement | null>(null)
  // The cap is CSS (it follows the layout's container query), so a probe that tall reads it.
  const cap = useElementHeight(probe)
  const height = useElementHeight(content)
  const clamped = !open && cap > 0 && height > cap + SLACK_PX

  // Keyboard focus never lands out of sight under the cut.
  const onFocus = (event: FocusEvent<HTMLDivElement>) => {
    if (!clamped || !box) return
    if (event.target.getBoundingClientRect().bottom > box.getBoundingClientRect().bottom) {
      openAll()
    }
  }

  // The button goes with the press, so focus moves on to the first row it was hiding.
  const reveal = () => {
    const fold = box?.getBoundingClientRect().bottom ?? Infinity
    const next = [...(content?.querySelectorAll<HTMLElement>('a[href], button') ?? [])].find(
      (row) => row.getBoundingClientRect().bottom > fold,
    )

    flushSync(openAll)
    next?.focus()
  }

  return (
    <>
      <div
        ref={setBox}
        data-sy-list-clamp
        className={clsx('relative', clamped && 'max-h-(--sy-list-cap) overflow-clip')}
        onFocus={onFocus}
      >
        <div
          ref={setProbe}
          aria-hidden
          className="pointer-events-none invisible absolute inset-x-0 top-0 h-[var(--sy-list-cap,0px)]"
        />
        <div ref={setContent}>{children}</div>
        {clamped && (
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-linear-to-t from-(--sy-surface,var(--color-background)) to-transparent"
          />
        )}
      </div>
      {clamped && (
        <div className="flex justify-center px-gutter pt-2 pb-4">
          <Button color="neutral" size="sm" variant="flat" onClick={reveal}>
            {t('common.chrome.show_more')}
          </Button>
        </div>
      )}
    </>
  )
}
