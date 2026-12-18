import { fileReport } from './embed-announce'
import { currentMount } from './mount'
import { hasNativeHost } from './native-host'
import { framed } from './overlay'

import api, { clientQuery } from '@/config/api'
import livePreview from '@/config/live-preview/protocol'
import { queryClient } from '@/config/query-client'

/**
 * `announceEmbed`'s report from our own page, when a mobile app opened it with its own key, plus
 * whether the app's `SahajAtlasHost` channel is there (sydevs/SahajCloud#1435). A frame or a live
 * preview is someone looking at the page, not the app.
 *
 * ⚠ Its own module, called from `main.tsx` alone, so no embed carries it. Keep that import static:
 * a lazy one splits the chunks both eager graphs share, and costs every embed 1.5 KiB.
 */
export async function announceApp(apiKey: string | null | undefined): Promise<void> {
  if (!apiKey || framed() || livePreview.active) return

  // The read `AppShell` makes, shared through the cache. A failed one is the interface's to show.
  const client = await queryClient.ensureQueryData(clientQuery(apiKey)).catch(() => undefined)

  if (client?.type !== 'app') return

  // No locale: all of an app's phones share one record, so theirs would rewrite it each launch.
  return fileReport(currentMount(''), (mount) =>
    api.reportEmbed({
      ...mount,
      mode: 'inline',
      routing: 'path',
      topLevel: true,
      urlWritable: true,
      paramPersisted: true,
      canonicalViable: false,
      channel: hasNativeHost(),
    }),
  )
}
