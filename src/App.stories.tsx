import type { ReactNode } from 'react'
import type { Story, StoryDefault } from '@ladle/react'
import type { FilterLayout } from '@/loader/config'

import App from '@/App'
import embed from '@/config/embed'
import { RoutingContext } from '@/config/routing'
import { useBrandPalette } from '@/config/theme/brand-palette'
import { hrefFor } from '@/lib/shape/routing'
import { SAHAJCLOUD_API_KEY } from '@/mocks/sahajcloud'

export default { title: 'Interactive' } satisfies StoryDefault

/** The address of the page `HostPage` stands in for. */
const HOST_PAGE = 'https://host.example/meditate'

const hrefOnHostPage = (route: string) => hrefFor(HOST_PAGE, route)

/** Host pages the widget may sit on: their background, and the text they set on it. */
const HOST_BACKGROUNDS = {
  'Warm grey': { background: '#f4f2ee', color: '#1f1f1f' },
  White: { background: '#ffffff', color: '#1f1f1f' },
  Dark: { background: '#16181d', color: '#ececec' },
  Teal: { background: '#1e6c71', color: '#ffffff' },
} as const

type HostBackground = keyof typeof HOST_BACKGROUNDS

/**
 * A stand-in for the page an embed sits in. Raw markup and the host's own colors on purpose: this
 * is the host's page, not ours, so it pads its own content and keeps its colors whatever theme the
 * widget takes. Its sticky header is what the inline map sticks below and the expanded map opens
 * under, and its `h1` is why the widget's own heading is an `h2`. The widget shows the page's
 * background through it wherever its text reads on it, and takes its own where it would not (a
 * dark page under the light theme, say).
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

/**
 * The whole widget, interactive, as an embed renders it: browse a country down to a city, open a
 * class and register for it, search, filter, open the calendar, expand the map and close it.
 * Every SahajCloud read is answered from fixtures (`.ladle/backend.ts`): the browser lane's, over
 * a bigger atlas of real places, so every list is long enough to scroll and nothing reaches
 * production.
 */
export const Default: Story<{
  map: boolean
  background: HostBackground
  filters: FilterLayout
  heading: boolean
}> = ({ map, background, filters, heading }) => {
  // Map-less without a token, as the view stories are: a canvas with no tiles previews nothing.
  const hasMap = map && Boolean(import.meta.env.VITE_MAPBOX_ACCESSTOKEN)
  // App's own `BrandTheme` shadows the decorator's palette, so the preset goes in as SahajCloud's
  // live preview sends one: every role, `null` where unset, so the fixture client's teal never
  // shows through.
  const brand = { primary: null, secondary: null, contrast: null, ...useBrandPalette() }

  // What the loader would read off `filters=` and `heading=` on the script URL. Boot state, so
  // the App remounts.
  embed.config = { ...embed.config, filters, heading }

  return (
    <HostPage background={background}>
      {/* Ladle's router keeps the route in memory, where a class has no address to share, so the
          share links and the poster QR code would never show. This hands out the links an embed
          on HOST_PAGE would, through the real query-mode builder. */}
      <RoutingContext.Provider value={hrefOnHostPage}>
        <App
          key={`${hasMap}-${filters}-${heading}`}
          inline
          apiKey={SAHAJCLOUD_API_KEY}
          brand={brand}
          hasMap={hasMap}
        />
      </RoutingContext.Provider>
    </HostPage>
  )
}

Default.storyName = 'Full Widget'
Default.args = { map: true, background: 'Warm grey', filters: 'buttons', heading: true }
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
  background: {
    name: 'Host background',
    options: Object.keys(HOST_BACKGROUNDS),
    control: { type: 'radio' },
    defaultValue: 'Warm grey',
    description:
      "The host page's own background. The widget shows it through where its text reads on it, and takes its own background and padding where it would not",
  },
}
