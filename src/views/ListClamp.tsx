import {
  type FocusEvent,
  type MouseEvent,
  type ReactNode,
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
} from 'react'
import { useTranslation } from 'react-i18next'
import clsx from 'clsx'

import { Button } from '@/components/atoms/Button'
import { List } from '@/components/molecules'
import { useFocusOnHide } from '@/hooks/use-focus-on-hide'
import { useInlineAside } from '@/hooks/use-inline-aside'
import { useElementHeight } from '@/hooks/use-measured'

const ListsCapContext = createContext({ capped: false, openAll: () => {} })

/**
 * Whether the inline embed's lists start short (`collapse=true`, outside a host's own scrolling
 * box) until the visitor opens them. Held above the views, so one "Show more" opens every list
 * for the rest of the visit.
 */
export function ListsCapProvider({ capped, children }: { capped: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const openAll = useCallback(() => setOpen(true), [])
  const value = useMemo(() => ({ capped: capped && !open, openAll }), [capped, open, openAll])

  return <ListsCapContext.Provider value={value}>{children}</ListsCapContext.Provider>
}

/**
 * A `List` that, while the lists start short, is cut to half the screen under a fade with "Show
 * more", or to 80% beside the map, so the atlas starts short enough to scroll past to the host's
 * page. Tab reaching a row under the cut opens the lists too.
 */
export function ListClamp({ children }: { children: ReactNode }) {
  const { t } = useTranslation()
  const { capped, openAll } = useContext(ListsCapContext)
  const cap = useInlineAside() === null ? '50svh' : '80svh'
  const [probe, setProbe] = useState<HTMLDivElement | null>(null)
  const [content, setContent] = useState<HTMLDivElement | null>(null)
  // The first row the cut hides: the press takes the button away, so focus moves on to it.
  const next = useRef<HTMLElement | undefined>(undefined)
  const capHeight = useElementHeight(probe)
  const height = useElementHeight(capped ? content : null)
  // Rows that would hide under 96px are shown instead: a button for one row is a tap for nothing.
  const clamped = capped && capHeight > 0 && height > capHeight + 96
  const arm = useFocusOnHide(clamped, () => next.current)

  // The probe starts where the box does and is as tall as the cut, so its bottom is the cut's.
  const hidden = (element: Element) =>
    element.getBoundingClientRect().bottom > (probe?.getBoundingClientRect().bottom ?? Infinity)

  return (
    <>
      <div
        data-sy-list-clamp
        className={clsx('relative', clamped && 'overflow-clip')}
        style={clamped ? { maxHeight: cap } : undefined}
        onFocus={(event: FocusEvent) => {
          if (clamped && hidden(event.target)) openAll()
        }}
      >
        {/* The cap in pixels, clipped to nothing so a list shorter than it adds no room below. */}
        {capped && (
          <div className="invisible absolute h-0 overflow-clip">
            <div ref={setProbe} data-sy-list-cap style={{ height: cap }} />
          </div>
        )}
        <div ref={setContent}>
          <List>{children}</List>
        </div>
        {clamped && (
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-linear-to-t from-(--sy-surface,var(--color-background)) to-transparent"
          />
        )}
      </div>
      {clamped && (
        <div className="flex justify-center px-gutter pt-2 pb-4">
          <Button
            color="neutral"
            size="sm"
            variant="flat"
            onClick={(event: MouseEvent<HTMLElement>) => {
              const rows = content?.querySelectorAll<HTMLElement>('a[href], button') ?? []

              next.current = [...rows].find(hidden)
              arm(event.currentTarget)
              openAll()
            }}
          >
            {t('common.chrome.show_more')}
          </Button>
        </div>
      )}
    </>
  )
}
