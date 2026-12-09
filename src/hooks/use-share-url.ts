import embed from '@/config/embed'
import { useHrefFor } from '@/config/routing'
import { shareableUrl } from '@/lib/url'

/**
 * The URL to put in front of a human for the event being viewed, or `undefined` when there is none
 * (issues #115, #154). `shareableUrl` decides which; this hook feeds it what a pure function cannot
 * reach: the route resolver (`undefined` in memory mode), and whether a link to this page would
 * actually restore the view.
 *
 * That second read is not `linkable` coming back (#154): the resolver still says whether there is a
 * route URL, and `hostPage` says whether handing that URL out is honest. It is `canonicalViable`
 * (`loader/detect.ts`), which already composes the three signals that question needs — a host page
 * inside a platform's frame (a Wix HTML embed) answers the frame's address, and a host router that
 * eats `?atlas=` hands back a URL that opens the atlas root. Both keep the canonical first.
 *
 * `observed` is null wherever no loader booted the widget, which is the standalone page and Ladle,
 * so both keep the canonical first too.
 *
 * Consumers take the answer and decide what to render without one, deliberately.
 * "No link" is not a share block with an empty field: the event's Share action leaves the row.
 */
export function useShareUrl(
  canonical: string | null | undefined,
  route?: string,
): string | undefined {
  const hrefFor = useHrefFor()
  const hostPage = embed.observed?.canonicalViable === true

  return shareableUrl(canonical, route && hrefFor ? hrefFor(route) : undefined, { hostPage })
}
