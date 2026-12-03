import { useLayoutEffect, useState } from 'react'

import { LOADING_ATTR } from '@/components/organisms/Skeleton/Skeleton'
import { SHEET_OPEN_PX, WIDE_SNAP } from '@/config/responsive'
import { overlayContainer } from '@/lib/overlay'

// Below this a sheet would sit under the peek, which is no longer "open".
const MIN_FIT_PX = 120

/** What a sheet's content needs: a height in px, or `'full'` when it reaches the near-full snap. */
export type SheetFit = number | 'full'

// The key-facts stop leaves a third of the map above it, so the class's pin still has room.
const FOLD_MAX_SHARE = 0.66
// Air between the last key fact and the footer, so the address never sits flush on it.
const FOLD_GAP_PX = 12

/**
 * The height, in px, that shows the open sheet's content and nothing more: the handle, the
 * header, the body's content, and the space the sticky footer takes. `'full'` when it would
 * reach the near-full snap anyway, and `null` when it can't be measured yet.
 *
 * Pure, so the arithmetic is testable without a DOM. Every number is in CSS px.
 */
export function fitHeight({
  bodyOffset,
  contentHeight,
  footerSpace,
  frameHeight,
}: {
  /** From the sheet's top edge to the body's top edge: handle plus header. */
  bodyOffset: number
  /** The body's own content, padding included, without the footer's spacer. */
  contentHeight: number
  /** What the sticky footer covers at the bottom of the body. */
  footerSpace: number
  frameHeight: number
}): SheetFit | null {
  const fit = Math.ceil(bodyOffset + contentHeight + footerSpace)

  if (!Number.isFinite(fit) || fit < MIN_FIT_PX || frameHeight <= 0) return null
  if (fit >= frameHeight * WIDE_SNAP) return 'full'

  return fit
}

/**
 * A class's key-facts stop, in px: one drag down from open, it keeps the title, chips and
 * when/where (the row marked `data-sheet-fold`) above the sticky footer. `null` when it can't
 * be measured yet.
 */
export function foldHeight({
  foldBottom,
  footerSpace,
  frameHeight,
}: {
  /** From the sheet's top edge to the marked row's bottom edge, unscrolled. */
  foldBottom: number
  footerSpace: number
  frameHeight: number
}): number | null {
  if (foldBottom <= 0 || frameHeight <= 0) return null

  const fold = Math.ceil(foldBottom + FOLD_GAP_PX + footerSpace)

  // Under a 540px frame the share already sits below the open stop, and it wins: a phone on its
  // side has no third of a map to spare, and `shortSheetCap` holds every stop lower there anyway.
  return Math.floor(Math.min(Math.max(fold, SHEET_OPEN_PX), frameHeight * FOLD_MAX_SHARE))
}

/**
 * How much of the body its content fills, in px: from the body's top edge to the last child's
 * bottom margin, plus the bottom padding. Measuring the extent rather than summing the children's
 * heights counts the margins and gaps between them, which a sum leaves out: a sheet sized by the
 * sum left a panel's last card on the screen's edge. With no child, the padding alone.
 */
export function contentExtent({
  bodyTop,
  last,
  paddingTop,
  paddingBottom,
  scrollTop,
}: {
  bodyTop: number
  /** The last child in the body's flow: its bottom edge and bottom margin. */
  last: { bottom: number; marginBottom: number } | null
  paddingTop: number
  paddingBottom: number
  /** A body already scrolled measures from its own top, not the visible one. */
  scrollTop: number
}): number {
  if (!last) return paddingTop + paddingBottom

  return last.bottom + last.marginBottom - bodyTop + scrollTop + paddingBottom
}

/** The last child that takes room in the body's flow: not hidden, not lifted out of it. */
function lastInFlow(body: HTMLElement): HTMLElement | undefined {
  return (Array.from(body.children) as HTMLElement[]).reverse().find((kid) => {
    const { position } = getComputedStyle(kid)

    return kid.getClientRects().length > 0 && position !== 'absolute' && position !== 'fixed'
  })
}

function measure(
  sheet: HTMLElement,
  body: HTMLElement,
): { fit: SheetFit | null; fold: number | null } {
  const style = getComputedStyle(body)
  const footerSpace = parseFloat(getComputedStyle(body, '::after').height) || 0
  const sheetTop = sheet.getBoundingClientRect().top
  const last = lastInFlow(body)
  const contentHeight = contentExtent({
    bodyTop: body.getBoundingClientRect().top,
    last: last
      ? {
          bottom: last.getBoundingClientRect().bottom,
          marginBottom: parseFloat(getComputedStyle(last).marginBottom) || 0,
        }
      : null,
    paddingTop: parseFloat(style.paddingTop) || 0,
    paddingBottom: parseFloat(style.paddingBottom) || 0,
    scrollTop: body.scrollTop,
  })
  // The sheet is the full-height panel vaul translates, so it is as tall as the box vaul
  // measures snaps against, with no raw viewport read.
  const frameHeight = sheet.offsetHeight
  const foldRow = body.querySelector('[data-sheet-fold]')

  return {
    fit: fitHeight({
      bodyOffset: body.getBoundingClientRect().top - sheetTop,
      contentHeight,
      footerSpace,
      frameHeight,
    }),
    fold: foldRow
      ? foldHeight({
          // A body scrolled before this reads still measures from its own top.
          foldBottom: foldRow.getBoundingClientRect().bottom - sheetTop + body.scrollTop,
          footerSpace,
          frameHeight,
        })
      : null,
  }
}

/**
 * Follows the open bottom sheet's content height, and a class's key-facts stop, while `enabled`,
 * so a class opens showing its title, when and where above the sticky Register bar, and a short
 * list stops at its last row, with no blank sheet below either. A view that grows (a description
 * or a photo arriving) grows the sheet with it, up to the near-full snap.
 *
 * `view` names what is on screen (the path), so a new view's body is the one followed.
 *
 * It reads the sheet the same way the `--sy-sheet-top` loop does: inside this widget's own
 * portal target, never the host's document.
 */
export function useFitSnap(
  enabled: boolean,
  view: string,
): { fit: SheetFit | null; fold: number | null } {
  const [fit, setFit] = useState<SheetFit | null>(null)
  const [fold, setFold] = useState<number | null>(null)

  useLayoutEffect(() => {
    const unmeasured = () => {
      setFit(null)
      setFold(null)
    }

    if (!enabled) {
      unmeasured()

      return
    }

    const root = overlayContainer() ?? document
    let body: HTMLElement | undefined
    let detach: (() => void) | null = null

    // Follows the sheet's last marked body (`DrawerBody`'s `fitSheet`). That body can mount
    // after this effect runs, or give way to a loading or error state, which carries no mark:
    // a dead link's message must leave the map in view, so the sheet keeps its usual height.
    // The root is watched, so the follower moves to whichever body is current.
    const sync = () => {
      const sheet = root.querySelector<HTMLElement>('[data-vaul-drawer]')
      // The last body: while views crossfade, the incoming layer follows the outgoing one.
      const current = Array.from(sheet?.querySelectorAll<HTMLElement>('[data-sheet-fit]') ?? []).at(
        -1,
      )

      if (current === body) return
      detach?.()
      detach = null
      body = current
      // A new body never inherits the last one's stops: class B loads from the open stop.
      unmeasured()
      if (!sheet || !current) return

      // A placeholder is nothing true to fit: the sheet holds its stop and moves once, when the
      // content arrives, rather than fitting the placeholder first.
      const update = () => {
        if (Array.from(current.children).some((kid) => kid.hasAttribute(LOADING_ATTR))) {
          unmeasured()

          return
        }

        const next = measure(sheet, current)

        setFit(next.fit)
        setFold(next.fold)
      }
      const resize = new ResizeObserver(update)
      const watch = () => {
        resize.disconnect()
        resize.observe(current)
        for (const kid of Array.from(current.children)) resize.observe(kid)
      }
      // A child swapped out (a loading state giving way to the controls) needs observing too.
      const kids = new MutationObserver(() => {
        watch()
        update()
      })
      // The sticky footer publishes its height as `--sy-footer-h` on the body's parent, which
      // moves no box this could observe.
      const footer = new MutationObserver(update)

      watch()
      kids.observe(current, { childList: true })
      if (current.parentElement) {
        footer.observe(current.parentElement, { attributeFilter: ['style'] })
      }
      update()
      detach = () => {
        resize.disconnect()
        kids.disconnect()
        footer.disconnect()
      }
    }
    const bodies = new MutationObserver(sync)

    bodies.observe(root, { childList: true, subtree: true })
    sync()

    return () => {
      bodies.disconnect()
      detach?.()
    }
    // `view` re-finds the body when another view (another path) mounts its own.
  }, [enabled, view])

  return { fit: enabled ? fit : null, fold: enabled ? fold : null }
}
