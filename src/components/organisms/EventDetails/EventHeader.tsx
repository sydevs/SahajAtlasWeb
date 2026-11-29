import type { ReactNode } from 'react'

import { useDrawerHeadingId } from '@/components/atoms/Drawer'
import { SkeletonGroup, SkeletonLine } from '@/components/organisms/Skeleton/Skeleton'

const EVENT_HEADER = 'flex shrink-0 flex-col px-gutter pt-1 pb-2 md:pt-4'
const EVENT_TITLE = 'line-clamp-3 text-xl break-words'

export type EventHeaderProps = {
  /**
   * The class's name. Without it the header draws the title's lines as bars instead, and no
   * heading: a heading with nothing in it is worse than none.
   */
  title?: string
  /** The row above the title: the way back, which works before the class arrives. */
  nav?: ReactNode
}

/**
 * This is the event surface header: the way back, then the title. The header
 * renders outside the drawer body, so it stays pinned while content scrolls
 * and so the mobile sheet's peek shows it (issue #52, WS4). The triage
 * chips (EventChips) open the body instead of sitting here. The
 * date and location facts follow the chips.
 */
export function EventHeader({ title, nav }: EventHeaderProps) {
  // The class's name names the drawer too, once there is one to read.
  const id = useDrawerHeadingId(Boolean(title))

  return (
    <div className={EVENT_HEADER} data-band="header">
      {nav}
      {title ? (
        <h1 className={EVENT_TITLE} id={id}>
          {title}
        </h1>
      ) : (
        <SkeletonGroup>
          <SkeletonLine className="text-xl" width="w-4/5" />
          <SkeletonLine className="text-xl" width="w-2/5" />
        </SkeletonGroup>
      )}
    </div>
  )
}
