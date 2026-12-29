import type { Meta, StoryObj } from '@storybook/react-vite'
import type { QueryClient } from '@tanstack/react-query'
import type { StoryFallbackArg, ViewArgs } from '@/views/story-harness'
import type { Region } from '@/types'

import { useMemo } from 'react'

import { SeedSearchParams } from '@/storybook'
import {
  EMPTY,
  LOADING,
  NO_ERROR,
  VIEW_META,
  ViewStory,
  mockEventVariants,
} from '@/views/story-harness'
import { OnlineView } from '@/views/OnlineView/OnlineView'
import { regionQuery } from '@/config/api'
import { useLocale } from '@/hooks/use-locale'
import { mockParentRegion } from '@/mocks/regions'

const meta = { component: OnlineView, ...VIEW_META, tags: ['!manifest'] } satisfies Meta

export default meta

type Story = StoryObj<ViewArgs>

// Every event in this view is online. So present the shared variant gallery as online
// classes — their location details give way to the hosted-from line.
const onlineVariants = mockEventVariants.map((event) => ({
  ...event,
  eventType: 'online' as const,
}))

// OnlineView lists a region's placeless online events (the `<region>/online` roll-up), keyed on
// `['region', regionSlug, locale]`.
const rollUp: Region = { ...mockParentRegion, onlineEvents: onlineVariants }

function OnlineCase({
  state,
  search,
  surface,
}: ViewArgs & { state: StoryFallbackArg; search: string }) {
  const { locale } = useLocale()
  const region = state === EMPTY ? { ...rollUp, onlineEvents: [] } : rollUp
  const path = `${region.path}/online`
  // Every case seeds the URL, most with nothing: the decorator's router outlives the story, so a
  // filter left behind would cut a list that names none.
  const params = useMemo(() => new URLSearchParams(search), [search])

  return (
    <ViewStory
      example={search}
      path={path}
      seed={(client: QueryClient) =>
        client.setQueryData<Region>(regionQuery(region.slug, locale).queryKey, region)
      }
      state={state}
      surface={surface}
    >
      <SeedSearchParams params={params}>
        <OnlineView path={path} regionSlug={region.slug} />
      </SeedSearchParams>
    </ViewStory>
  )
}

const onlineCase = (state: StoryFallbackArg = NO_ERROR, search = ''): Story => ({
  render: ({ surface }) => <OnlineCase search={search} state={state} surface={surface} />,
})

/**
 * A place's online classes as one flat list, each with its hosted-from line in place of an
 * address, under a heading that names the place.
 */
export const RegionRollUp = onlineCase()

/**
 * Two languages chosen (`?langs=fr,de`): the list is cut to the classes held in them, and the
 * Class language button names the answer.
 */
export const Filtered = onlineCase(NO_ERROR, 'langs=fr,de')

/** The roll-up with nothing in it, on the same `FallbackAlert` as not-found, a policy row apart (#89). */
export const Empty = onlineCase(EMPTY)

/**
 * The roll-up resolves its PARENT region, so a bad parent slug fails here as RegionView does, with
 * its wording, "that place". The view renders at `<region>/online`, so the ladder drops the failing
 * `online` segment and offers the parent region by name.
 */
export const NotFoundPlace = onlineCase('Not found · place')

/** The drawer's own chrome while the place's online classes are still being read. */
export const Loading = onlineCase(LOADING)
