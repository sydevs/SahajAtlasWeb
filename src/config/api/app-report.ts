import api, { clientQuery } from './index'

import livePreview from '@/config/live-preview/protocol'
import { queryClient } from '@/config/query-client'
import { currentMount } from '@/lib/mount'
import { hasNativeHost } from '@/lib/native-host'
import { framed } from '@/lib/overlay'
import { errorMessage, reportIntegrationWarning } from '@/lib/report'

/**
 * Tell SahajCloud that a mobile app opened the map with its own key: `announceEmbed`'s report, about
 * our own page, plus whether the app's `SahajAtlasHost` channel was there (sydevs/SahajCloud#1435).
 * `main.tsx` alone calls it, once per load, so no website's embed carries it.
 *
 * An app opens the map as the top-level page (`docs/embedding.md` § "In a mobile app"), so a frame
 * or a live preview is somebody looking at it, not the app. Resolves whatever happens.
 */
export async function announceApp(apiKey: string | null | undefined): Promise<void> {
  if (!apiKey || framed() || livePreview.active) return

  // The read `AppShell` makes, shared through the cache. A failed one is the interface's to show.
  const client = await queryClient.ensureQueryData(clientQuery(apiKey)).catch(() => undefined)

  // One page, whichever place the app opened it on.
  const mount = currentMount('')

  if (client?.type !== 'app' || !mount) return

  try {
    await api.reportEmbed({
      ...mount,
      // Nothing to probe: the page and its router are ours.
      mode: 'inline',
      routing: 'path',
      topLevel: true,
      urlWritable: true,
      paramPersisted: true,
      canonicalViable: false,
      // No locale: all of an app's phones share one record, so theirs would rewrite it each launch.
      channel: hasNativeHost(),
    })
  } catch (error) {
    reportIntegrationWarning(
      `could not tell SahajCloud that this app opened the map — ${errorMessage(error) ?? 'the request failed'}.` +
        ' The map itself is unaffected.',
    )
  }
}
