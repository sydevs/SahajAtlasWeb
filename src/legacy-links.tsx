// Links to the retired `<syatlas-map>` atlas (`#!/events/1394`), kept working for as long as
// SahajCloud keeps the old numbers (`legacyId`). Nothing outside this file knows about them.
//
// To drop the feature: delete this file and its spec, unwrap `LegacyLinks` in `Widget.tsx`, and cut
// the `<syatlas-map>` bullet in `docs/embedding.md` and the pointer in `src/components/AGENTS.md`.
import type { RegionLevel } from '@/types'

import { useQuery } from '@tanstack/react-query'
import { type ReactNode, useEffect, useState } from 'react'

import atlasAuth from '@/config/api/auth'
import sdk, { validateSDKResponse } from '@/config/api/client'
import { CLIENT_PAGE_LIMIT, readAllPages, walkSort } from '@/config/api/paginate'
import embed from '@/config/embed'
import { queryClient } from '@/config/query-client'
import { reportInternalError } from '@/lib/report'
import { isoCountryCode, safePath } from '@/lib/shape'
import { routeFromLegacyFragment } from '@/lib/shape/routing'
import { EventDocSchema, RegionRefSchema } from '@/types'

/**
 * A record as the retired atlas named it: its collection today, then the fields that find it
 * there. Each of its place levels numbered its own rows, so a place's number needs the level.
 */
type LegacyRecord =
  | { collection: 'events'; legacyId: number }
  | { collection: 'regions'; level: RegionLevel; legacyId: number }
  | { collection: 'regions'; level: 'country'; isoCode: string }

/** The retired atlas's place prefixes, as the level SahajCloud imported each one to. */
const LEVELS: Partial<Record<string, RegionLevel>> = {
  countries: 'country',
  regions: 'region',
  areas: 'city',
  venues: 'venue',
}

const RECORD_ROUTE = /^\/(countries|regions|areas|venues|events)\/(\w+)\/?(?:\?|$)/

/**
 * The record an old link names, or `undefined` for any other fragment.
 *
 * ⚠ The import renumbered every record, so `/events/1394` read as a route opens a different class
 * rather than none. A country's code is not its slug either: a manager may edit the slug.
 */
export function legacyRecord(hash: string): LegacyRecord | undefined {
  const match = RECORD_ROUTE.exec(routeFromLegacyFragment(hash) ?? '')

  if (!match) return undefined

  const [, prefix, name] = match
  const level = LEVELS[prefix]
  const isoCode = level === 'country' ? isoCountryCode(name) : undefined

  if (isoCode) return { collection: 'regions', level: 'country', isoCode }
  if (!/^\d+$/.test(name)) return undefined

  const legacyId = Number(name)

  return level ? { collection: 'regions', level, legacyId } : { collection: 'events', legacyId }
}

const PATH_SCHEMA = {
  events: EventDocSchema.pick({ webPath: true }).array(),
  regions: RegionRefSchema.in.pick({ webPath: true }).array(),
}

/**
 * Where a record lives now, or `null` where nothing published answers to it: a class that has
 * ended, or a venue one class used, which the import folded into it.
 */
const getPath = async ({ collection, ...fields }: LegacyRecord): Promise<string | null> => {
  const context = `legacy ${collection} ${Object.values(fields).join(' ')}`
  // The fields name one row at most, so the walk is one page.
  const matches = await readAllPages(context, async (page) => {
    const { docs, totalPages } = validateSDKResponse(
      await sdk.find({
        collection,
        depth: 0,
        limit: CLIENT_PAGE_LIMIT,
        page,
        sort: walkSort(),
        where: Object.fromEntries(
          Object.entries(fields).map(([name, value]) => [name, { equals: value }]),
        ),
        select: { webPath: true },
      }),
      context,
    )

    return { rows: PATH_SCHEMA[collection].parse(docs), totalPages }
  })

  return safePath(matches[0]?.webPath) ?? null
}

/** Puts `route` in the page's fragment, where the boot below reads it as any other `#!/…` link. */
function rewriteFragment(route: string) {
  const url = new URL(window.location.href)

  url.hash = `!${route}`

  try {
    window.history.replaceState(window.history.state, '', url)
  } catch {
    // Costs a history entry, but the old number must never reach the router.
    window.location.hash = url.hash
  }
}

type LegacyLinksProps = {
  /** Shown while a link is looked up. */
  fallback: ReactNode
  children: ReactNode
}

/**
 * Holds the widget back while an old link is looked up, then boots it on the same link spelling
 * today's route. Every other page boots at once. A record that is gone, or a read that fails,
 * leaves `#!/`, which names no route: the home view, never another class's page.
 */
export function LegacyLinks({ fallback, children }: LegacyLinksProps) {
  const [record, setRecord] = useState(() =>
    embed.config.key ? legacyRecord(window.location.hash) : undefined,
  )

  if (!record) return children

  return (
    <>
      <Lookup record={record} onSettled={() => setRecord(undefined)} />
      {fallback}
    </>
  )
}

function Lookup({ record, onSettled }: { record: LegacyRecord; onSettled: () => void }) {
  // Claimed here as `AtlasBoot` claims it, since this read goes out before that renders.
  atlasAuth.apiKey ||= embed.config.key

  // The client is passed in: `Providers` mounts inside `App`, below what this holds back.
  const { data, error, isPending } = useQuery(
    { queryKey: ['legacy-path', record], queryFn: () => getPath(record) },
    queryClient,
  )

  useEffect(() => {
    if (isPending) return
    if (error) reportInternalError(error, 'legacy link')

    rewriteFragment(data ?? '/')
    onSettled()
  }, [data, error, isPending, onSettled])

  return null
}
