import { colord } from 'colord'
import { describe, it, expect } from 'vitest'

import {
  AREA_MARKER_IDS,
  DEFAULT_MARKER_COLORS,
  MARKER_IDS,
  SELECTED_AREA_MARKER_IDS,
  markerColors,
  markerImages,
} from './markers'

/**
 * The art an embed with no tenant seed renders on the light basemap, frozen byte
 * for byte.
 *
 * `DEFAULT_SEEDS` through a tenant's own rules, frozen so a change to the seeds,
 * the ladder or the marker steps shows here as what it is: a visible change to
 * every unbranded embed.
 */
const STOCK = {
  [MARKER_IDS.point]: {
    width: 58,
    height: 65,
    ratio: 2,
    svg: '<svg xmlns="http://www.w3.org/2000/svg" width="58" height="65" viewBox="0 0 34 38"><defs>\n    <filter id="shadow" x="-40%" y="-40%" width="200%" height="200%">\n      <feDropShadow dx="1.2" dy="0.8" stdDeviation="0.9" flood-color="#4A5350" flood-opacity="0.45"/>\n    </filter>\n  </defs>\n  <path d="M4.71 26.42a15 15 0 1 1 21.58 0L15.5 37.6Z" fill="#2d9a76" filter="url(#shadow)" stroke="#000000" stroke-width="1.2" stroke-linejoin="round"/>\n  <circle cx="15.5" cy="16" r="4.5" fill="#FFFFFF"/></svg>',
  },
  [MARKER_IDS.pointSelected]: {
    width: 58,
    height: 65,
    ratio: 2,
    svg: '<svg xmlns="http://www.w3.org/2000/svg" width="58" height="65" viewBox="0 0 34 38"><defs>\n    <filter id="shadow" x="-40%" y="-40%" width="200%" height="200%">\n      <feDropShadow dx="1.2" dy="0.8" stdDeviation="0.9" flood-color="#4A5350" flood-opacity="0.45"/>\n    </filter>\n  </defs>\n  <path d="M4.71 26.42a15 15 0 1 1 21.58 0L15.5 37.6Z" fill="#d87b64" filter="url(#shadow)" stroke="#000000" stroke-width="1.2" stroke-linejoin="round"/>\n  <circle cx="15.5" cy="16" r="4.5" fill="#FFFFFF"/></svg>',
  },
  [MARKER_IDS.cluster]: {
    width: 76,
    height: 76,
    ratio: 2,
    svg: '<svg xmlns="http://www.w3.org/2000/svg" width="76" height="76" viewBox="0 0 38 38"><circle cx="19" cy="19" r="19" fill="#9cd8c4" fill-opacity="0.706"/>\n  <circle cx="19" cy="19" r="13.8" fill="#268264"/></svg>',
  },
  [MARKER_IDS.clusterSelected]: {
    width: 76,
    height: 76,
    ratio: 2,
    svg: '<svg xmlns="http://www.w3.org/2000/svg" width="76" height="76" viewBox="0 0 38 38"><circle cx="19" cy="19" r="19" fill="#e8c4bb" fill-opacity="0.706"/>\n  <circle cx="19" cy="19" r="13.8" fill="#d2664b"/></svg>',
  },
} as const

// The Ladle `shrimataji.org` preset's primary, and `palette.test.ts`'s seed.
const MAROON = '#64032e'

describe('markerColors', () => {
  it('takes the default seeds when no role has a usable seed', () => {
    expect(markerColors({})).toEqual(DEFAULT_MARKER_COLORS)
    // `#000000` is what the client record defaults `color1`–`color3` to, so an
    // unconfigured tenant takes the same path as an absent palette.
    expect(markerColors({ primary: '#000000', contrast: '#000000' })).toEqual(DEFAULT_MARKER_COLORS)
    expect(markerColors({ primary: null, contrast: undefined })).toEqual(DEFAULT_MARKER_COLORS)
  })

  it('answers with one shared object when nothing is seeded', () => {
    // Identity, not equality. `Map.tsx` memoises this and the registration
    // effect depends on it, so an equal-but-new object would cost an
    // unbranded embed a re-subscription and four rebuilt SVGs.
    expect(markerColors({})).toBe(DEFAULT_MARKER_COLORS)
    expect(markerColors({ primary: '#000000', contrast: '#000000' })).toBe(DEFAULT_MARKER_COLORS)
  })

  it('renders the stock art', () => {
    const images = markerImages(markerColors({}), 'light', 2)

    for (const id of Object.values(MARKER_IDS)) expect(images.get(id)).toEqual(STOCK[id])
  })

  it('changes only the pins’ edge on the dark basemap', () => {
    const images = markerImages(markerColors({}), 'dark', 2)

    for (const id of Object.values(MARKER_IDS)) {
      expect(images.get(id)?.svg).toBe(
        STOCK[id].svg.replace('stroke="#000000"', 'stroke="#ffffff"'),
      )
    }
  })

  it('fills the pin from step 9 and the bubble from step 10, light-mode', () => {
    // The light-mode ramp in both modes: the dark basemap is washed out, so a
    // solid lifted for the dark panel would wash out on it too.
    expect(markerColors({ primary: MAROON, contrast: '#1E6C71' })).toEqual({
      [MARKER_IDS.point]: { fill: '#521430' },
      [MARKER_IDS.pointSelected]: { fill: '#1e6b71' },
      [MARKER_IDS.cluster]: { fill: '#390e22', ring: '#c44f84' },
      [MARKER_IDS.clusterSelected]: { fill: '#185459', ring: '#71c6cc' },
    })
  })

  it('moves the selected pair away from the ordinary pin when both share a seed', () => {
    // The selected class must read as a different colour from the ones around it,
    // whatever a service entered.
    const colors = markerColors({ primary: MAROON, contrast: MAROON })

    expect(colors[MARKER_IDS.pointSelected].fill).not.toBe(colors[MARKER_IDS.point].fill)
  })

  it('keeps three near-white brands apart on either basemap', () => {
    // The palette that prompted `MARKER_MODE`: on the dark palette all three
    // rendered near-white, and the pins could not be told apart.
    const fills = ['#fffdfa', '#fafcff', '#fff7f5'].map(
      (primary) => markerColors({ primary })[MARKER_IDS.point].fill,
    )

    expect(new Set(fills).size).toBe(3)
    for (const fill of fills) expect(colord(fill).toHsl().l).toBeLessThanOrEqual(70)
  })

  it('falls back per role, not per palette', () => {
    const colors = markerColors({ primary: MAROON })

    expect(colors[MARKER_IDS.point]).toEqual({ fill: '#521430' })
    expect(colors[MARKER_IDS.cluster]).toEqual({ fill: '#390e22', ring: '#c44f84' })
    // A tenant that configured `color1` alone keeps the default selected accent.
    expect(colors[MARKER_IDS.pointSelected]).toEqual(
      DEFAULT_MARKER_COLORS[MARKER_IDS.pointSelected],
    )
    expect(colors[MARKER_IDS.clusterSelected]).toEqual(
      DEFAULT_MARKER_COLORS[MARKER_IDS.clusterSelected],
    )
  })
})

describe('markerImages', () => {
  it('paints the derived fill and ring into the SVG', () => {
    const images = markerImages(markerColors({ primary: MAROON }), 'light', 2)

    expect(images.get(MARKER_IDS.point)?.svg).toContain('fill="#521430"')
    expect(images.get(MARKER_IDS.point)?.svg).toContain('stroke="#000000"')
    expect(images.get(MARKER_IDS.cluster)?.svg).toContain('fill="#390e22"')
    expect(images.get(MARKER_IDS.cluster)?.svg).toContain('fill="#c44f84"')
    // A palette moves only the fills, never the box the art is placed in.
    expect(images.get(MARKER_IDS.point)).toMatchObject({ width: 58, height: 65 })
    expect(images.get(MARKER_IDS.cluster)).toMatchObject({ width: 76, height: 76 })
  })

  it('rasterises at the screen’s pixel ratio and the size each image shows', () => {
    // A pin shows at 0.85 of its 34×38 art, so Mapbox needs no `icon-size` to shrink
    // it: a scaled icon is resampled with no mipmaps, which stair-steps its edge.
    for (const ratio of [1, 1.5, 3]) {
      const images = markerImages(DEFAULT_MARKER_COLORS, 'light', ratio)

      expect(images.get(MARKER_IDS.point)).toMatchObject({
        width: Math.round(34 * 0.85 * ratio),
        height: Math.round(38 * 0.85 * ratio),
        ratio,
      })
      expect(images.get(MARKER_IDS.cluster)).toMatchObject({ width: 38 * ratio, ratio })
    }
  })

  it('draws every area marker, plain and selected, with a white glyph on a fill white reads on', () => {
    // Pale brands too, whose bubbles alone would not carry a white glyph.
    for (const colors of [
      DEFAULT_MARKER_COLORS,
      markerColors({ primary: '#a8e6cf', contrast: '#ffd3b6' }),
    ]) {
      const images = markerImages(colors, 'light', 2)

      for (const id of [
        ...Object.values(AREA_MARKER_IDS),
        ...Object.values(SELECTED_AREA_MARKER_IDS),
      ]) {
        const svg = images.get(id)?.svg ?? ''
        // The disc under the glyph is the second circle; the first is the translucent ring.
        const [, disc] = [...svg.matchAll(/<circle [^>]*fill="(#[0-9a-f]{6})"/g)].map((m) => m[1])

        expect(svg, id).toContain('stroke="#FFFFFF"')
        expect(colord(disc).contrast('#ffffff'), id).toBeGreaterThanOrEqual(3)
      }
    }
    const images = markerImages(DEFAULT_MARKER_COLORS, 'light', 2)

    // Each kind has its own glyph, so the online and the resting marker never read alike.
    expect(images.get(AREA_MARKER_IDS.online)?.svg).not.toBe(
      images.get(AREA_MARKER_IDS.inactive)?.svg,
    )
  })

  it('answers nothing for an id that is not a marker', () => {
    const images = markerImages(DEFAULT_MARKER_COLORS, 'light', 2)

    // `styleimagemissing` carries the basemap's own layer ids too, which is why
    // this is a Map rather than an object literal.
    expect(images.get('constructor')).toBeUndefined()
    expect(images.get('toString')).toBeUndefined()
  })
})
