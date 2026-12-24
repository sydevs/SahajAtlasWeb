import type { Meta, StoryObj } from '@storybook/react-vite'
import type { QueryClient } from '@tanstack/react-query'
import type { StoryFallbackArg, ViewArgs } from '@/views/story-harness'
import type { Region } from '@/types'

import {
  EMPTY,
  LOADING,
  NO_ERROR,
  VIEW_META,
  ViewStory,
  mockEventVariants,
} from '@/views/story-harness'
import { OnlineView } from '@/views/OnlineView/OnlineView'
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
const oneClass: Region = { ...mockParentRegion, onlineEvents: onlineVariants.slice(0, 1) }

function OnlineCase({
  region: base,
  state,
  surface,
}: ViewArgs & { region: Region; state: StoryFallbackArg }) {
  const { locale } = useLocale()
  const region = state === EMPTY ? { ...base, onlineEvents: [] } : base
  const path = `${region.path}/online`

  return (
    <ViewStory
      example={String(base.onlineEvents?.length)}
      path={path}
      seed={(client: QueryClient) =>
        client.setQueryData<Region>(['region', region.slug, locale], region)
      }
      state={state}
      surface={surface}
    >
      <OnlineView path={path} regionSlug={region.slug} />
    </ViewStory>
  )
}

const onlineCase = (region: Region, state: StoryFallbackArg = NO_ERROR): Story => ({
  render: ({ surface }) => <OnlineCase region={region} state={state} surface={surface} />,
})

export const RegionRollUp = onlineCase(rollUp)

export const OneClass = onlineCase(oneClass)

/** The roll-up with nothing in it, on the same `FallbackPanel` as not-found, a policy row apart (#89). */
export const Empty = onlineCase(rollUp, EMPTY)

/**
 * The roll-up resolves its PARENT region, so a bad parent slug fails here as RegionView does, with
 * its wording, "that place". The view renders at `<region>/online`, so the ladder drops the failing
 * `online` segment and offers the parent region by name.
 */
export const NotFoundPlace = onlineCase(rollUp, 'Not found · place')

export const Loading = onlineCase(rollUp, LOADING)
