import embed from '@/config/embed'
import { useHrefFor } from '@/config/routing'
import { shareableUrl } from '@/lib/url'

/**
 * The URL to put in front of a human for the event being viewed, or `undefined` when there is none
 * (issues #115, #154). `shareableUrl` decides which; this hook feeds it the route resolver
 * (`undefined` in memory mode) and whether a link to this page would actually restore the view.
 *
 * That second read is not `linkable` coming back (#154): it is `canonicalViable`
 * (`loader/detect.ts`), since a host page inside a platform's frame (a Wix HTML embed) answers the
 * frame's address, and a host router that eats `?atlas=` hands back the atlas root. Both keep the
 * canonical first, as does `observed` being null where no loader booted the widget — standalone, Storybook.
 *
 * Consumers decide what to render without one: "no link" means the event's Share action leaves the row.
 */
export function useShareUrl(
  canonical: string | null | undefined,
  route?: string,
): string | undefined {
  const hrefFor = useHrefFor()
  const hostPage = embed.observed?.canonicalViable === true

  return shareableUrl(canonical, route && hrefFor ? hrefFor(route) : undefined, { hostPage })
}
