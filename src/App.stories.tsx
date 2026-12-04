import type { Story, StoryDefault } from '@ladle/react'
import type { FilterLayout } from '@/loader/config'

import { type ReactNode, useLayoutEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'

import App from '@/App'
import embed from '@/config/embed'
import { RoutingContext } from '@/config/routing'
import { useBrandPalette } from '@/config/theme/brand-palette'
import { hrefFor } from '@/lib/shape/routing'
import { HOST_BACKGROUNDS, type HostBackground } from '@/views/story-controls'
import { SAHAJCLOUD_API_KEY } from '@/mocks/sahajcloud'
import {
  REGION_FOCUS_OFF,
  type RegionFocusOptions,
  useRegionFocusOptions,
} from '@/hooks/use-region-focus'

export default { title: 'Interactive' } satisfies StoryDefault

/** The address of the page `HostPage` stands in for. */
const HOST_PAGE = 'https://host.example/meditate'

const hrefOnHostPage = (route: string) => hrefFor(HOST_PAGE, route)

/**
 * Opens a story on `route`, as a host's `atlas` default would: Ladle's router starts every story
 * at the root. A replace, so the root is not a step back.
 */
function StartAt({ route, children }: { route: string; children: ReactNode }) {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [started] = useState(() => pathname !== '/')

  useLayoutEffect(() => {
    if (!started) navigate(route, { replace: true })
  }, [started, navigate, route])

  return started || pathname !== '/' ? children : null
}

/**
 * A stand-in for the page an embed sits in. Raw markup and the host's own colors on purpose: this
 * is the host's page, not ours, so it pads its own content and keeps its colors whatever theme the
 * widget takes. Its sticky header is what the inline map sticks below and the expanded map opens
 * under, and its `h1` is why the widget's own heading is an `h2`, left out on the view it opens on. The widget shows the page's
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
}> = ({ map, background, filters }) => {
  // Map-less without a token, as the view stories are: a canvas with no tiles previews nothing.
  const hasMap = map && Boolean(import.meta.env.VITE_MAPBOX_ACCESSTOKEN)
  // App's own `BrandTheme` shadows the decorator's palette, so the preset goes in as SahajCloud's
  // live preview sends one: every role, `null` where unset, so the fixture client's teal never
  // shows through.
  const brand = { primary: null, secondary: null, contrast: null, ...useBrandPalette() }

  // What the loader would read off `filters=` on the script URL. Boot state, so the App remounts.
  embed.config = { ...embed.config, filters }

  return (
    <HostPage background={background}>
      {/* Ladle's router keeps the route in memory, where a class has no address to share, so the
          share links and the poster QR code would never show. This hands out the links an embed
          on HOST_PAGE would, through the real query-mode builder. */}
      <RoutingContext.Provider value={hrefOnHostPage}>
        <App
          key={`${hasMap}-${filters}`}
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
Default.args = { map: true, background: 'Warm grey', filters: 'buttons' }
Default.argTypes = {
  filters: {
    name: 'Filters',
    options: ['buttons', 'panel'],
    control: { type: 'radio' },
    defaultValue: 'buttons',
    description: 'panel is a filters=panel embed: every question open on the map, from 960px wide',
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

// ===== REGION FOCUS (prototype) ===== //

const HIGHLIGHTS = {
  None: 'none',
  Tint: 'tint',
  Outline: 'outline',
  'Tint + Outline': 'both',
} as const satisfies Record<string, RegionFocusOptions['highlight']>

const OUTSIDE = {
  normal: 'normal',
  'subtle fade': 'subtle',
  fade: 'fade',
  'strong fade': 'strong',
} as const satisfies Record<string, RegionFocusOptions['outside']>

/**
 * Region focus, a prototype to compare treatments: what the map does to keep a visitor's eye on
 * the country or state the widget is showing. Browse as in the Full Widget story, and expand the
 * map to judge it at size; every switch below is live.
 *
 * - **Region highlighting** marks the place itself, and **Map outside region** and **Markers
 *   outside region** quieten everything else. Countries come from Mapbox's free
 *   `country-boundaries-v1` tileset, which washes other countries but not the sea, or from the
 *   Natural Earth stand-in, which washes everything outside. States always use the stand-in:
 *   Mapbox's state shapes are the paid Boundaries product.
 * - **Keep region highlight on city/class pages** keeps the country's or state's focus while a
 *   city or class inside it is open. A city never takes a focus of its own.
 * - **Frame region by** fits a country's or state's page to its classes, as today, or to its
 *   whole shape (the parts of it its classes reach).
 */
// Ladle lists a story's controls sorted by key, so the keys carry their order.
export const RegionFocus: Story<{
  c1Highlight: keyof typeof HIGHLIGHTS
  c2Carry: boolean
  c3Markers: RegionFocusOptions['markers']
  c4Outside: keyof typeof OUTSIDE
  c5Frame: RegionFocusOptions['frame']
  c6CountryShapes: RegionFocusOptions['countryShapes']
}> = ({
  c1Highlight: highlight,
  c2Carry: carry,
  c3Markers: markers,
  c4Outside: outside,
  c5Frame: frame,
  c6CountryShapes: countryShapes,
}) => {
  const brand = { primary: null, secondary: null, contrast: null, ...useBrandPalette() }

  useLayoutEffect(() => {
    useRegionFocusOptions.setState({
      highlight: HIGHLIGHTS[highlight],
      carry,
      markers,
      outside: OUTSIDE[outside],
      frame,
      countryShapes,
    })
  }, [highlight, carry, markers, outside, frame, countryShapes])
  // Hand the next story the switches off, as it would find them.
  useLayoutEffect(() => () => useRegionFocusOptions.setState(REGION_FOCUS_OFF), [])

  return (
    <HostPage background="Warm grey">
      <RoutingContext.Provider value={hrefOnHostPage}>
        <StartAt route="/in/maharashtra">
          <App
            inline
            apiKey={SAHAJCLOUD_API_KEY}
            brand={brand}
            hasMap={Boolean(import.meta.env.VITE_MAPBOX_ACCESSTOKEN)}
          />
        </StartAt>
      </RoutingContext.Provider>
    </HostPage>
  )
}

RegionFocus.storyName = 'Region Focus'
RegionFocus.args = {
  c1Highlight: 'Outline',
  c2Carry: true,
  c3Markers: 'normal',
  c4Outside: 'subtle fade',
  c5Frame: 'events',
  c6CountryShapes: 'mapbox',
}
RegionFocus.argTypes = {
  c1Highlight: {
    name: 'Region highlighting',
    options: Object.keys(HIGHLIGHTS),
    control: { type: 'radio' },
  },
  c2Carry: { name: 'Keep region highlight on city/class pages', control: { type: 'boolean' } },
  c3Markers: {
    name: 'Markers outside region',
    options: ['normal', 'dim', 'hide'],
    control: { type: 'radio' },
  },
  c4Outside: {
    name: 'Map outside region',
    options: Object.keys(OUTSIDE),
    control: { type: 'radio' },
  },
  c5Frame: {
    name: 'Frame region by',
    options: ['events', 'shape'],
    control: { type: 'radio' },
  },
  c6CountryShapes: {
    name: 'Country shapes',
    options: ['mapbox', 'natural-earth'],
    control: { type: 'radio' },
  },
}
