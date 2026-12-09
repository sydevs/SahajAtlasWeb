import embed from '@/config/embed'
import { useWidgetMode } from '@/config/mode'
import { useHrefFor } from '@/config/routing'
import { shareableUrl } from '@/lib/url'

/**
 * The URL to put in front of a human for the event being viewed, or `undefined` when there is none
 * (issues #115, #154). `shareableUrl` decides which; this hook feeds it what a pure function cannot
 * reach: the route resolver (`undefined` in memory mode), and whether that resolver answers on a
 * host's own page.
 *
 * That second read is not `linkable` coming back (#154): the resolver still says whether there is a
 * route URL, and `hostPage` only says whose site it is on. The standalone page's own URL is ours,
 * and a host page inside a platform's frame (a Wix HTML embed) answers the frame's address, so both
 * keep the canonical first.
 *
 * Consumers take the answer and decide what to render without one, deliberately.
 * "No link" is not a share block with an empty field: the event's Share action leaves the row.
 */
export function useShareUrl(
  canonical: string | null | undefined,
  route?: string,
): string | undefined {
  const hrefFor = useHrefFor()
  const { standalone } = useWidgetMode()
  const hostPage = !standalone && embed.observed?.topLevel !== false

  return shareableUrl(canonical, route && hrefFor ? hrefFor(route) : undefined, { hostPage })
}
