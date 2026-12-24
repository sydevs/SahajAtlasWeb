import type { ReactNode } from 'react'
import type { Meta, StoryObj } from '@storybook/react-vite'
import type { FilterLayout } from '@/loader/config'
import type { ViewArgs } from '@/views/story-harness'

import { useContext } from 'react'

import App from '@/App'
import embed from '@/config/embed'
import { RoutingContext } from '@/config/routing'
import { useBrandPalette } from '@/config/theme/brand-palette'
import { hrefFor } from '@/lib/shape/routing'
import {
  HOST_BACKGROUNDS,
  type HostBackground,
  HostBackgroundContext,
} from '@/views/story-controls'
import { VIEW_META } from '@/views/story-harness'
import { SAHAJCLOUD_API_KEY } from '@/mocks/sahajcloud'

const meta = { component: App, ...VIEW_META, tags: ['!manifest'] } satisfies Meta

export default meta

type Story = StoryObj<ViewArgs>

/** The address of the page `HostPage` stands in for. */
const HOST_PAGE = 'https://host.example/meditate'

const hrefOnHostPage = (route: string) => hrefFor(HOST_PAGE, route)

/**
 * A stand-in for the page an embed sits in: the host's own raw markup and colors, not ours. Its
 * sticky header is what the inline map sticks below and the expanded map opens under, and its `h1`
 * is why the widget's own heading is an `h2`, left out on the view it opens on. The widget shows
 * this background through it wherever its text reads on it, and takes its own where it would not.
 */
function HostPage({ background, children }: { background: HostBackground; children: ReactNode }) {
  const colors = HOST_BACKGROUNDS[background]

  return (
    <div className="flex min-h-screen flex-col" style={colors}>
      <header
        className="sticky top-0 z-10 flex h-14 shrink-0 items-center px-6 font-semibold"
        style={{ ...colors, borderBottom: '1px solid rgb(127 127 127 / 0.3)' }}
      >
        A host site
      </header>
      <article className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-6 py-8">
        <h1 className="text-2xl font-semibold">Meditate with us</h1>
        <p style={{ opacity: 0.75 }}>The host page&apos;s own copy, above the widget.</p>
        {children}
        <p style={{ opacity: 0.75 }}>And more of it below, so the page scrolls past the widget.</p>
      </article>
    </div>
  )
}

function FullWidget({ filters, surface }: ViewArgs & { filters: FilterLayout }) {
  const background = useContext(HostBackgroundContext)
  // Map-less without a token, as the view stories are: a canvas with no tiles previews nothing.
  const effective = import.meta.env.VITE_MAPBOX_ACCESSTOKEN ? surface : 'no-map'
  // App's own `BrandTheme` shadows the decorator's palette, so the preset goes in as SahajCloud's
  // live preview sends one: every role, `null` where unset, so the fixture client's teal never
  // shows through.
  const brand = { primary: null, secondary: null, contrast: null, ...useBrandPalette() }

  // What the loader would read off `filters=` on the script URL. Boot state, so the App remounts.
  embed.config = { ...embed.config, filters }

  return (
    <HostPage background={background}>
      {/* Storybook's router keeps the route in memory, where a class has no address to share, so
          the share links and the poster QR code would never show. This hands out the links an
          embed on HOST_PAGE would, through the real query-mode builder. */}
      <RoutingContext.Provider value={hrefOnHostPage}>
        <App
          key={`${effective}-${filters}`}
          apiKey={SAHAJCLOUD_API_KEY}
          brand={brand}
          surface={effective}
        />
      </RoutingContext.Provider>
    </HostPage>
  )
}

/**
 * The whole widget, interactive, as an embed renders it: browse a country down to a city, open a
 * class and register for it, search, filter, open the calendar, expand the map and close it.
 * Every SahajCloud read is answered from fixtures (`.storybook/backend.ts`): the browser lane's,
 * over a bigger atlas of real places, so every list is long enough to scroll and nothing reaches
 * production.
 */
export const Default: Story = {
  render: ({ surface }) => <FullWidget filters="buttons" surface={surface} />,
}

/** A `filters=panel` embed: every question open on the map, from 960px wide. */
export const FiltersPanel: Story = {
  render: ({ surface }) => <FullWidget filters="panel" surface={surface} />,
}
