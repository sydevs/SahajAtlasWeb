import type { ReactNode } from 'react'
import type { Story, StoryDefault } from '@ladle/react'
import type { FilterLayout } from '@/loader/config'

import clsx from 'clsx'

import App from '@/App'
import embed from '@/config/embed'
import { RoutingContext } from '@/config/routing'
import { hrefFor } from '@/lib/shape/routing'
import { SAHAJCLOUD_API_KEY } from '@/mocks/sahajcloud'

export default { title: 'Interactive' } satisfies StoryDefault

/** The address of the page `HostPage` stands in for. */
const HOST_PAGE = 'https://host.example/meditate'

const hrefOnHostPage = (route: string) => hrefFor(HOST_PAGE, route)

/**
 * A stand-in for the page an embed sits in. Raw markup on purpose: this is the host's page, not
 * ours. Its sticky header is what the inline map sticks below and the expanded map opens under,
 * and its `h1` is why the widget's own heading is an `h2`. `white` paints it in the widget's own
 * background, so the inline form runs on in the page rather than sitting on a card.
 */
function HostPage({ white, children }: { white: boolean; children: ReactNode }) {
  return (
    <div className={clsx('flex min-h-screen flex-col', white ? 'bg-background' : 'bg-gray-2')}>
      <header className="sticky top-0 z-10 flex h-14 shrink-0 items-center border-b border-divider bg-background px-6 font-semibold">
        A host site
      </header>
      <article className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 py-8">
        <h1 className="text-2xl font-semibold">Meditate with us</h1>
        <p className="text-gray-11">The host page&apos;s own copy, above the widget.</p>
        <div className={clsx(!white && 'overflow-clip rounded-2xl bg-background')}>{children}</div>
        <p className="text-gray-11">And more of it below, so the page scrolls past the widget.</p>
      </article>
    </div>
  )
}

/**
 * The whole widget, interactive, as an embed renders it: browse a country down to a city, open a
 * class and register for it, search, filter, open the calendar, expand the map and close it.
 * Every SahajCloud read is answered from fixtures (`.ladle/backend.ts`): the browser lane's, over
 * a bigger atlas of real places, so every list is long enough to scroll and nothing reaches
 * production.
 */
export const Default: Story<{
  map: boolean
  white: boolean
  filters: FilterLayout
  heading: boolean
}> = ({ map, white, filters, heading }) => {
  // Map-less without a token, as the view stories are: a canvas with no tiles previews nothing.
  const hasMap = map && Boolean(import.meta.env.VITE_MAPBOX_ACCESSTOKEN)

  // What the loader would read off `filters=` and `heading=` on the script URL. Boot state, so
  // the App remounts.
  embed.config = { ...embed.config, filters, heading }

  return (
    <HostPage white={white}>
      {/* Ladle's router keeps the route in memory, where a class has no address to share, so the
          share links and the poster QR code would never show. This hands out the links an embed
          on HOST_PAGE would, through the real query-mode builder. */}
      <RoutingContext.Provider value={hrefOnHostPage}>
        <App
          key={`${hasMap}-${filters}-${heading}`}
          inline
          apiKey={SAHAJCLOUD_API_KEY}
          hasMap={hasMap}
        />
      </RoutingContext.Provider>
    </HostPage>
  )
}

Default.storyName = 'Full Widget'
Default.args = { map: true, white: false, filters: 'buttons', heading: true }
Default.argTypes = {
  filters: {
    name: 'Filters',
    options: ['buttons', 'side', 'column'],
    control: { type: 'radio' },
    defaultValue: 'buttons',
    description:
      'side is a filters=side embed: every question open on the map, from 960px wide; column puts the same panel in its own column beside the map',
  },
  heading: {
    name: 'Heading',
    control: { type: 'boolean' },
    defaultValue: true,
    description:
      'Off is a heading=false embed: no heading on the place the host page titles (here the world), back once the visitor moves on; a class keeps its title',
  },
  map: {
    name: 'Map',
    control: { type: 'boolean' },
    defaultValue: true,
    description: 'Off is a map=false embed',
  },
  white: {
    name: 'White background',
    control: { type: 'boolean' },
    defaultValue: false,
    description: "The host page in the widget's own background, so the inline form blends in",
  },
}
