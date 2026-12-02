import type { Story, StoryDefault } from '@ladle/react'

import { useEffect } from 'react'

import App from '@/App'
import { NO_BRAND_PALETTE, useBrandPalette } from '@/config/theme/brand-palette'
import { applyPalette } from '@/config/theme/palette'
import { getThemeRoot } from '@/hooks/use-theme'
import { SAHAJCLOUD_API_KEY } from '@/mocks/sahajcloud'

export default { title: 'Interactive' } satisfies StoryDefault

/**
 * The whole widget, interactive, as an embed in a 640px box renders it: browse a country down to a
 * city, open a class and register for it, search, filter, open the calendar. Every SahajCloud read
 * is answered from fixtures (`.ladle/backend.ts`): the browser lane's, over a bigger atlas of real
 * places, so every list is long enough to scroll and nothing reaches production.
 */
export const Default: Story<{ map: boolean }> = ({ map }) => {
  // Map-less without a token, as the view stories are: a canvas with no tiles previews nothing.
  const hasMap = map && Boolean(import.meta.env.VITE_MAPBOX_ACCESSTOKEN)
  // Ladle's Brand palette preset goes in as an embed's colour props do: App's own `BrandTheme`
  // shadows the decorator's palette, for both the paint and the map's markers.
  const brand = useBrandPalette()

  // With no `Widget` around it, App paints `<html>` and leaves it painted on unmount, where the
  // next story's portals would inherit this preset.
  useEffect(() => () => applyPalette(getThemeRoot(), NO_BRAND_PALETTE, 'light'), [])

  // The page around the widget is a stand-in for the host's, raw markup on purpose, and its copy
  // is what a contained map scrolls past.
  return (
    <div className="flex min-h-screen flex-col bg-gray-2">
      <header className="sticky top-0 z-10 flex h-14 shrink-0 items-center border-b border-divider bg-background px-6 font-semibold">
        A host site
      </header>
      <article className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 py-8">
        {/* The host's own `h1` is why the widget's heading is an `h2`. */}
        <h1 className="text-2xl font-semibold">Meditate with us</h1>
        <p className="text-gray-11">The host page&apos;s own copy, above the widget.</p>
        {/* Short of the preview window, so a phone-sized story shows the whole embed and its sheet. */}
        <div className="h-[min(640px,75dvh)] overflow-clip rounded-2xl bg-background">
          <App
            key={String(hasMap)}
            contained
            apiKey={SAHAJCLOUD_API_KEY}
            brand={brand}
            hasMap={hasMap}
          />
        </div>
        <p className="text-gray-11">And more of it below, so the page scrolls past the widget.</p>
      </article>
    </div>
  )
}

Default.storyName = 'Full Widget'
Default.args = { map: true }
Default.argTypes = {
  map: {
    name: 'Map',
    control: { type: 'boolean' },
    defaultValue: true,
    description: 'Off is a map=false embed',
  },
}
