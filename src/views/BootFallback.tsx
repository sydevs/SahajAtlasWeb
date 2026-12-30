import { useLocation } from 'react-router'

// ⚠ By leaf path throughout: this renders before the interface's code has arrived, so it sits in
// the eager graph, and a barrel here would carry the whole interface into it.
import { drawer, inPlaceTransform } from '@/components/atoms/Drawer/drawer-style'
import { Skeleton } from '@/components/organisms/Skeleton/Skeleton'
import { skeletonView } from '@/components/organisms/Skeleton/shape'
import {
  SHEET_OPEN_PX,
  WIDE_SNAP,
  capStop,
  sheetCap,
  useIsWide,
  useSheetBoxHeight,
} from '@/config/responsive'
import { baseStackEntry, isCalendarFullWidth, resolveStack } from '@/lib/shape/path'

/**
 * What the full-window map form shows before its code has arrived: the drawer, from the drawer's
 * own geometry and at the stop it opens at, over a plain map-toned surface, holding the loading
 * panel of the view the route opens (`Skeleton`) — the same shapes the drawer's own loading state
 * draws, so the hand-over changes nothing. The real map replaces the surface, and the real drawer
 * — which opens in place (`enterInPlace`) — replaces the panel, without a slide.
 *
 * Only for the form that fills the window. A form with a box of its own keeps a centred spinner
 * (`App`'s `StandIn`), since taking the viewport there would paint over the host's page.
 */
export function BootFallback() {
  const isWide = useIsWide(null)
  const boxHeight = useSheetBoxHeight(null)
  const { pathname } = useLocation()
  const entry = baseStackEntry(resolveStack(pathname))
  const direction = isWide ? 'left' : 'bottom'
  // Near full on a phone, for either view, as `sheetOpening` opens it; every other view at the
  // sheet's open stop, capped by the window as the sheet is.
  const calendar = entry?.kind === 'calendar'
  // The calendar's Month opens full width on a computer; its Week is one column and keeps the
  // 384px panel, as `DrawerStack` gives it. The entry carries the view, because the panel this
  // stands in for is already decided by the route — drawing the full-frame one for a Week deep link
  // loaded a 1248px panel and handed over to a 352px one.
  const slots = drawer({ direction, mode: 'anchored', fill: isCalendarFullWidth(entry, isWide) })
  const stop = calendar
    ? WIDE_SNAP
    : capStop(`${SHEET_OPEN_PX}px`, boxHeight === null ? null : sheetCap(boxHeight))

  return (
    <div className="fixed inset-0 bg-gray-3">
      <div
        className={slots.content()}
        // Where vaul will place the sheet, so the real one takes over without moving.
        style={isWide ? undefined : { transform: `translate3d(0, ${inPlaceTransform(stop)}, 0)` }}
      >
        {/* vaul's own handle styling (`styles/vaul.css`), on the element it would draw. */}
        {!isWide && <div aria-hidden className={slots.handle()} data-vaul-handle="" />}
        <Skeleton direction={direction} view={skeletonView({ entry })} />
      </div>
    </div>
  )
}
