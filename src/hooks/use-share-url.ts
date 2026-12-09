import { useWidgetMode } from '@/config/mode'
import { useHrefFor } from '@/config/routing'
import { shareableUrl } from '@/lib/url'

/**
 * This returns the URL to put in front of a human for the event being viewed: on a host's page
 * whose routing puts the route in its URL, that page; elsewhere the canonical page when one exists,
 * the widget's own URL when the route is in a URL at all; `undefined` when neither is true. See
 * issues #115 and #154.
 *
 * The decision itself lives in `shareableUrl`, in `lib/url.ts`, pure and covered in the node lane.
 * This hook feeds it what a pure function cannot reach: the route resolver, `undefined` in memory
 * mode, and whether the widget is on a host's page at all.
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

  return shareableUrl(canonical, route && hrefFor ? hrefFor(route) : undefined, !standalone)
}
