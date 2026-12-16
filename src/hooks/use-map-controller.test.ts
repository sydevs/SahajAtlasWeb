import { describe, it, expect } from 'vitest'

import { readSource as read, sourceFiles } from '@/test-support/source-tree'

// `DRAWER_W_PX` in `use-map-controller-mapbox.tsx` becomes the map's LEFT CAMERA PADDING; the
// `384px` fallback in `w-[var(--sy-drawer-w,384px)]` is the width the panel actually draws. A class
// string cannot read a TS constant, since the JIT scanner needs a literal, so nothing but agreement
// keeps them equal and divergence fails silently — the first hand pairing missed two of five.

// It reads the source instead of importing the hook: the constants are module-private, and
// importing would drag React, turf and the mapbox hooks into the node lane. The sites are
// discovered, not listed, so a fallback added to a new file or moved to a `.css` cannot slip past.
// Specs and stories are in scope too — except this file, which quotes every literal it polices.
const SOURCE_FILES = sourceFiles({
  extensions: ['.ts', '.tsx', '.css'],
  includeSpecs: true,
  includeStories: true,
}).filter((relative) => relative !== 'hooks/use-map-controller.test.ts')

// The unit is captured, not assumed, so a `rem` fallback fails here too — a host's root font size resizes it (#238).
const FALLBACK = /--sy-drawer-w,\s*(\d+(?:\.\d+)?[a-z%]*)/g

describe('drawer width — the TS constant and its CSS twin', () => {
  const controller = read('hooks/use-map-controller-mapbox.tsx')
  const declaredPx = controller.match(/const DRAWER_W_PX = (\d+(?:\.\d+)?)\b/)?.[1]

  it('declares DRAWER_W_PX, and pads the camera with it', () => {
    expect(declaredPx).toBeDefined()
    // This pins the use too.
    // A hardcoded `384` in the padding would otherwise stay green, while re-opening the very coupling this guards.
    expect(controller).toMatch(/isWide \? DRAWER_W_PX\b/)
  })

  it('finds every --sy-drawer-w fallback under src/ and they all match DRAWER_W_PX', () => {
    const found = SOURCE_FILES.flatMap((relative) =>
      [...read(relative).matchAll(FALLBACK)].map(([, length]) => `${relative}: ${length}`),
    )

    // This guards the scan itself.
    // Zero matches would mean the class strings were renamed, and this spec silently stopped checking anything.
    expect(found.length).toBeGreaterThan(0)
    // This compares a list, so a failure names the offending file and value, not just "20".
    expect(found).toEqual(found.map((entry) => `${entry.split(':')[0]}: ${declaredPx}px`))
  })
})

describe('area framing — Back from a class zooms out to the whole place', () => {
  const controller = read('hooks/use-map-controller-mapbox.tsx')
  const zoom = (name: string) =>
    Number(controller.match(new RegExp(`const ${name} = (\\d+(?:\\.\\d+)?)`))?.[1])

  it('caps a city, region or country fit wider than a venue, which is wider than a class', () => {
    expect(zoom('AREA_MAX_ZOOM')).toBeLessThan(zoom('VENUE_MAX_ZOOM'))
    expect(zoom('VENUE_MAX_ZOOM')).toBeLessThan(zoom('EVENT_ZOOM'))
  })

  it('fits an area by the area cap', () => {
    expect(controller).toMatch(/fitBounds\(bounds, \{ maxZoom: AREA_MAX_ZOOM/)
  })
})
