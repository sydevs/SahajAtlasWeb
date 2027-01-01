import type { LayerProps } from 'react-map-gl/mapbox'

import { colord, extend } from 'colord'
import a11yPlugin from 'colord/plugins/a11y'
import { describe, it, expect } from 'vitest'

import { MARKER_IDS, markerColors } from './markers'
import {
  APPROXIMATE_RADIUS_KM,
  approximateAreaLayer,
  boundsLayer,
  clusterLayer,
  focusLayers,
  hoveredAreaLayer,
  onlineAreaLayer,
  selectedRingLayer,
  hoveredPinLayer,
  INTERACTIVE_LAYER_IDS,
  LAYER_IDS,
  selectedAreaLayer,
  selectedPinLayer,
  pinLayer,
} from './layers'

// `.contrast()` is a colord plugin, as in `palette.ts`.
extend([a11yPlugin])

const MAROON = '#64032e'

// `LayerProps` is a union over every Mapbox layer type, so `paint` cannot be
// indexed by a key only one member has. The specs below read it through this.
const paintOf = (layer: LayerProps) => (layer.paint ?? {}) as Record<string, unknown>

/**
 * Layer ids are a contract with the click handler, with `interactiveLayerIds`,
 * and with anything inspecting a live map. Two of the layers became factories
 * when their paints started following the palette, so this pins every id as the
 * string it has always been.
 */
describe('LAYER_IDS', () => {
  it('holds the ids the map has always used', () => {
    expect(LAYER_IDS).toEqual({
      cluster: 'clusters',
      pin: 'pin',
      selectedPin: 'selected-pin',
      selectedArea: 'selected-area',
      hoveredPin: 'hovered-pin',
      hoveredArea: 'hovered-area',
      approximateArea: 'approximate-area',
      bounds: 'selected-bounds',
      onlineArea: 'online-area',
      selectedRing: 'selected-ring',
    })
  })

  it('is what every layer identifies itself as', () => {
    expect(clusterLayer({}).id).toBe(LAYER_IDS.cluster)
    expect(boundsLayer({}, 'light').id).toBe(LAYER_IDS.bounds)
    expect(pinLayer.id).toBe(LAYER_IDS.pin)
    expect(selectedPinLayer.id).toBe(LAYER_IDS.selectedPin)
    expect(selectedAreaLayer.id).toBe(LAYER_IDS.selectedArea)
    expect(hoveredPinLayer.id).toBe(LAYER_IDS.hoveredPin)
    expect(hoveredAreaLayer.id).toBe(LAYER_IDS.hoveredArea)
    expect(onlineAreaLayer.id).toBe(LAYER_IDS.onlineArea)
    expect(approximateAreaLayer.id).toBe(LAYER_IDS.approximateArea)
  })

  it('lists the clickable layers, and only those', () => {
    expect(INTERACTIVE_LAYER_IDS).toEqual([
      LAYER_IDS.cluster,
      LAYER_IDS.pin,
      LAYER_IDS.approximateArea,
      LAYER_IDS.onlineArea,
    ])
  })
})

describe('the area marker layers', () => {
  const ring = selectedRingLayer({})
  const unclustered = ['!', ['has', 'point_count']]
  const approximate = ['==', ['get', 'approximate'], true]
  const online = ['==', ['get', 'online'], true]

  // A listing with no real place, and an online class at its place's centre, cluster like any
  // other, so neither shows an area marker while counted in a bubble beside it.
  it('all read the clustering source, and only an unclustered listing', () => {
    for (const layer of [approximateAreaLayer, onlineAreaLayer]) {
      expect(layer.source).toBe('events')
    }
    expect(approximateAreaLayer.filter).toEqual(['all', unclustered, approximate])
    expect(onlineAreaLayer.filter).toEqual(['all', unclustered, online])
    // Neither is ever a pin.
    expect(pinLayer.filter).toEqual(['all', unclustered, ['!', approximate], ['!', online]])
  })

  // A listing with no real place, and an online class, are their area marker at every zoom, never
  // the ordinary pin, and ringed only once selected: the map has no ring layer of its own.
  it('draws the area marker at every zoom, with no ring until selected', () => {
    expect(Object.values(LAYER_IDS)).not.toContain('approximate-ring')
    expect(approximateAreaLayer.minzoom).toBeUndefined()
    expect(approximateAreaLayer.maxzoom).toBeUndefined()
    expect(onlineAreaLayer.minzoom).toBeUndefined()
    expect(onlineAreaLayer.maxzoom).toBeUndefined()
  })

  // Selected or hovered, a listing with no point of its own keeps its glyph, and the selection
  // draws its ring off its own source, so it shows while the listing is counted in a cluster.
  it('keeps the glyph and the ring on the selection', () => {
    for (const layer of [selectedAreaLayer, hoveredAreaLayer]) {
      expect(layer.layout?.['icon-image']).toEqual([
        'match',
        ['get', 'kind'],
        'online',
        MARKER_IDS.selectedOnlineArea,
        'approximate',
        MARKER_IDS.selectedApproximateArea,
        MARKER_IDS.selectedCluster,
      ])
    }
    const selected = selectedRingLayer({})

    // Its own source, which `Mapbox.tsx` draws before the pins', so the ring lies under every pin.
    expect(selected.source).toBe('selection-ring')
    expect(selected).not.toHaveProperty('filter')
    // At every zoom: a selected area stays marked however close the visitor goes.
    expect([selected.minzoom, selected.maxzoom]).toEqual([undefined, undefined])
  })

  it('steps an online marker, plain, selected or hovered, off a pin at the same point', () => {
    const offsetOf = (layer: { layout?: unknown }) =>
      (layer.layout as Record<string, unknown>)['icon-offset']

    expect(offsetOf(onlineAreaLayer)).toEqual([
      'case',
      ['==', ['get', 'onVenue'], true],
      ['literal', [0, 16]],
      ['literal', [0, 0]],
    ])
    for (const layer of [selectedAreaLayer, hoveredAreaLayer]) {
      expect(offsetOf(layer)).toEqual([
        'case',
        ['==', ['get', 'onVenue'], true],
        ['literal', [0, 19]],
        ['literal', [0, 0]],
      ])
    }
    // A resting class stands at its own stored point, which no step-aside reads.
    expect(offsetOf(approximateAreaLayer)).toBeUndefined()
  })

  it('carries what the listing is in its area marker', () => {
    expect(onlineAreaLayer.layout?.['icon-image']).toBe(MARKER_IDS.onlineArea)
    expect(approximateAreaLayer.layout?.['icon-image']).toBe(MARKER_IDS.approximateArea)
  })

  it('draws the ring in the selected pin colour, its edge too, branded or by default', () => {
    for (const palette of [{}, { primary: MAROON, contrast: MAROON }]) {
      const selected = markerColors(palette).contrast.pin.fill
      const paint = paintOf(selectedRingLayer(palette))

      expect(paint['circle-color']).toBe(selected)
      expect(paint['circle-stroke-color']).toBe(selected)
    }
  })

  it('is 3km across its centre', () => {
    expect(APPROXIMATE_RADIUS_KM).toBe(3)
  })

  it('draws the ring to scale, growing 2x per zoom and widening with latitude', () => {
    const radius = paintOf(ring)['circle-radius'] as unknown[]

    expect(radius.slice(0, 3)).toEqual(['interpolate', ['exponential', 2], ['zoom']])
    const [, , , z0, at0, z1, at1] = radius as [
      unknown,
      unknown,
      unknown,
      number,
      unknown[],
      number,
      unknown[],
    ]

    expect([z0, z1]).toEqual([0, 24])
    expect(at0[2]).toEqual(['get', 'cosLat'])
    expect((at1[1] as number) / (at0[1] as number)).toBeCloseTo(2 ** 24)
  })
})

// The pin art is rasterised at the size it shows (`markers.ts`). An `icon-size` here
// would have Mapbox resample it from its atlas, with no mipmaps, and stair-step the edge.
it('draws the resting pins at their own size', () => {
  for (const layer of [pinLayer, selectedPinLayer, clusterLayer({})]) {
    expect(layer.layout).not.toHaveProperty('icon-size')
  }
})

describe('clusterLayer', () => {
  it('counts the classes a bubble holds, not its features', () => {
    // A place's online classes are one feature (`toMapSource`), summed as `classes` in `Mapbox.tsx`.
    expect(clusterLayer({}).layout?.['text-field' as never]).toEqual([
      'to-string',
      ['get', 'classes'],
    ])
  })

  it('counts in white on the default green bubble', () => {
    expect(paintOf(clusterLayer({}))['text-color']).toBe('#ffffff')
    expect(paintOf(clusterLayer({ primary: '#000000' }))['text-color']).toBe('#ffffff')
  })

  it('takes whichever of black or white reads better on the bubble it sits on', () => {
    // The bubble is `primary`'s light-mode step 10 in both modes: white on the
    // deep maroon, black on a yellow.
    expect(paintOf(clusterLayer({ primary: MAROON }))['text-color']).toBe('#ffffff')
    expect(paintOf(clusterLayer({ primary: '#ffff00' }))['text-color']).toBe('#000000')
  })

  it('ignores the other roles', () => {
    const layer = clusterLayer({ contrast: MAROON, secondary: MAROON })

    expect(paintOf(layer)['text-color']).toBe(paintOf(clusterLayer({}))['text-color'])
  })

  // Asserted as contrast against the fill `markerColors` actually paints, not as
  // the count's own value, so a disc and a count that stopped agreeing fail here.
  // The disc is opaque (`markers.ts`), so this is the figure a reader sees. The
  // count is 12px bold, which is normal text rather than large, so the bar is 4.5.
  it('keeps the count at 4.5:1 on every bubble, the default included', () => {
    expect(clusterLayer({}).layout).toMatchObject({ 'text-size': 12 })

    for (const primary of [undefined, MAROON, '#ffff00', '#3a7bd5', '#5e98ba', '#fffdfa']) {
      const { fill } = markerColors({ primary }).primary.bubble
      const label = paintOf(clusterLayer({ primary }))['text-color'] as string

      expect(colord(fill).contrast(label)).toBeGreaterThanOrEqual(4.5)
    }
  })
})

describe('boundsLayer', () => {
  // This layer renders only behind `DEBUG_BOUNDARY` in `Mapbox.tsx`, so nothing on
  // screen says whether its color is right.
  it('draws the default solid when primary has no usable seed', () => {
    expect(paintOf(boundsLayer({}, 'light'))['line-color']).toBe('#2d9a76')
    expect(paintOf(boundsLayer({}, 'dark'))['line-color']).toBe('#61d1ac')
    expect(paintOf(boundsLayer({ primary: '#000000' }, 'light'))['line-color']).toBe('#2d9a76')
  })

  it('draws the brand solid, per mode', () => {
    expect(paintOf(boundsLayer({ primary: MAROON }, 'light'))['line-color']).toBe('#521430')
    expect(paintOf(boundsLayer({ primary: MAROON }, 'dark'))['line-color']).toBe('#d65c93')
  })

  it('keeps its width', () => {
    expect(paintOf(boundsLayer({}, 'light'))['line-width']).toBe(4)
  })
})

describe('focusLayers', () => {
  const { country } = focusLayers({}, 'light', 'US', { countryCode: 'GB', shape: false })

  it("hands a country's outline from the coarse coast to the exact one at one zoom", () => {
    expect(country.coarseOutline.maxzoom).toBe(country.outline.minzoom)
    expect(country.coarseOutline.source).not.toBe(country.outline.source)
  })

  it('draws the same country, in the same worldview, on both sides of it', () => {
    expect(country.coarseOutline).toMatchObject({
      filter: (country.outline as { filter: unknown }).filter,
      layout: { visibility: 'visible' },
    })
  })
})
