import type { AgnosticFeedEvent, Geojson } from '@/types'

import livePreview from './protocol'

import { correctionPath, childRoute, safePath } from '@/lib/shape/path'
import { isInactive, isOnline, isUnverified, nextOccurrence } from '@/lib/shape/event'

/**
 * `?sample=` on a translations preview: open a real class, because the class page, its sign-up
 * form and the correction flow live at paths no declaration can name ahead of time.
 *
 * The values are spelled in the key declaration (`config/translations/schema.json`, a tab's
 * `preview.params`), which SahajCloud copies verbatim, so a rename here is a rename there.
 */
export const SAMPLE_PARAM = 'sample'

const ROUTES = {
  event: (path: string) => path,
  register: (path: string) => childRoute(path, 'register'),
  correct: (path: string) => correctionPath(path),
} as const

export type SampleKind = keyof typeof ROUTES

export const isSampleKind = (value: string | null): value is SampleKind =>
  value !== null && Object.keys(ROUTES).includes(value)

/**
 * The class a sample opens: in person, so the page shows directions and an address; checked by
 * an organiser, so no "not yet checked" notice hides the ordinary page; open to sign-ups; and the
 * soonest, so the same class tends to come up from one tab to the next.
 */
export function sampleEventPath(events: AgnosticFeedEvent[], kind: SampleKind): string | undefined {
  const candidates = events.flatMap((event) => {
    const path = safePath(event.webPath)
    const next = nextOccurrence(event)

    if (!path || !next || isOnline(event) || isInactive(event) || isUnverified(event)) return []
    if (event.registrationsFull) return []

    return [{ next: next.getTime(), path }]
  })

  const soonest = candidates.sort((a, b) => a.next - b.next)[0]

  return soonest && ROUTES[kind](soonest.path)
}

/**
 * Before the first render of a translations session: point the URL at the class a `?sample=`
 * asks for. The feed read is the one the map makes, so it costs no extra request; with no class
 * to show, the page stays where it was asked to open.
 */
export async function openSample(loadFeed: () => Promise<Geojson>): Promise<void> {
  const params = new URLSearchParams(window.location.search)
  const kind = params.get(SAMPLE_PARAM)

  if (!livePreview.active || livePreview.scope !== 'sy-atlas-translations') return
  if (!isSampleKind(kind)) return

  try {
    const feed = await loadFeed()
    const path = sampleEventPath(
      feed.features.map((feature) => feature.properties),
      kind,
    )

    if (!path) return

    params.delete(SAMPLE_PARAM)
    window.history.replaceState(null, '', `${path}${params.size ? `?${params}` : ''}`)
  } catch {
    // The page it opened on is still a preview; the sample was only a better one.
  }
}
