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
  const [box, setBox] = useState<HTMLDivElement | null>(null)
  const [content, setContent] = useState<HTMLDivElement | null>(null)
  // The first row the cut hides: the press takes the button away, so focus moves on to it.
  const next = useRef<HTMLElement | undefined>(undefined)
  const boxHeight = useElementHeight(capped ? box : null)
  const height = useElementHeight(capped ? content : null)
  // Rows that would hide under 96px are shown instead: a button for one row is a tap for nothing.
  // The box carries that slack as its own max-height until the content passes it, so the box IS
  // the threshold and shrinks to the cut once it is passed.
  const clamped = capped && boxHeight > 0 && height > boxHeight
  const arm = useFocusOnHide(clamped, () => next.current)

  const hidden = (element: Element) =>
    element.getBoundingClientRect().bottom > (box?.getBoundingClientRect().bottom ?? Infinity)

  return (
    <>
      <div
        ref={setBox}
        data-sy-list-clamp
        className={clsx('relative', clamped && 'overflow-clip')}
        style={capped ? { maxHeight: clamped ? cap : `calc(${cap} + 96px)` } : undefined}
        onFocus={(event: FocusEvent) => {
          if (clamped && hidden(event.target)) openAll()
        }}
      >
        <div ref={setContent}>
          <List>{children}</List>
        </div>
        {clamped && (
          // A press on the fade opens the lists too. A row the cut leaves a sliver of would
          // otherwise still take a press, on less than the 44px a finger needs. The button
          // below is the one a keyboard and a screen reader meet.
          <button
            aria-hidden
            className="absolute inset-x-0 bottom-0 h-20 cursor-default bg-linear-to-t from-(--sy-surface,var(--color-background)) to-transparent"
            tabIndex={-1}
            type="button"
            onClick={openAll}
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
