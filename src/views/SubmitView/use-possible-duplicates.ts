import type { PossibleDuplicate } from '@/components/organisms/EventSubmissionForm'
import type { PickedPlace } from '@/lib/event-submission'
import type { EventSchedule } from '@/types'

import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'

import { eventTitlesQuery, geojsonQuery } from '@/config/api'
import { useLocale } from '@/hooks/use-locale'
import { possibleDuplicates } from '@/lib/event-submission'
import { safePath } from '@/lib/shape'

/**
 * The listed classes a new in-person listing may duplicate — at about the same place AND meeting
 * at the same time (`possibleDuplicates`) — for Check to name before a duplicate reaches the
 * admins. Disabled observers of the feed and the titles sliver, so it reads what the map and the
 * place pages already loaded and never fetches either itself.
 *
 * A class whose title has not been loaded is still named, by the place it meets at: the flow can
 * be opened from the country index, which loads no titles.
 *
 * @param place - the new class's address; `null` for an online class or a correction
 * @param schedule - the new class's schedule with its sessions (`draftPreviewSchedule`)
 */
export function usePossibleDuplicates(
  place: PickedPlace | null,
  schedule: EventSchedule | null,
): PossibleDuplicate[] {
  const { locale } = useLocale()
  const { data: feed } = useQuery({ ...geojsonQuery(), enabled: false })
  const { data: titles } = useQuery({ ...eventTitlesQuery(locale), enabled: false })

  return useMemo(
    () =>
      possibleDuplicates(place, schedule, feed?.features ?? []).map(({ properties }) => ({
        id: properties.id,
        title: titles?.get(properties.id) ?? '',
        path: safePath(properties.webPath) ?? `/${properties.id}`,
        event: properties,
      })),
    [place, schedule, feed, titles],
  )
}
