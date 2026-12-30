import type { GeoJSONSource, Map as MapboxMap } from 'mapbox-gl'

type MapLib = typeof import('mapbox-gl')

/**
 * The two Studio styles every map in the app draws, by theme. Here rather than beside one map, so
 * the venue pin's small map and the atlas's own draw the same basemap — and so a map piece can
 * read them without importing the whole atlas map. `markers.ts` measures its outlines against
 * these two styles' own land and water.
 */
export const MAP_STYLES = {
  light: 'mapbox://styles/sydevadmin/ck7g6nag70rn11io09f45odkq',
  dark: 'mapbox://styles/sydevadmin/cl4nw934f001j14l8jnof3a7w',
}

let mapLib: Promise<MapLib> | undefined

/**
 * mapbox-gl, imported once per page and handed to react-map-gl as `mapLib` by the map's first
 * render. Left to itself, react-map-gl imports it from `<Map>`'s mount effect, which waits for the
 * whole interface to commit — about 450ms later on a local production build — and the library is
 * the map's long pole. Nothing calls this at module scope, so a map-less embed never downloads it.
 */
export function loadMapLib(): Promise<MapLib> {
  if (!mapLib) {
    mapLib = import('mapbox-gl').then(refuseUnsupported)
    // react-map-gl logs a refusal from that mount effect, which can run after this settles. Until
    // it listens, the rejection is unhandled, and that reaches the host page's own error handlers.
    void mapLib.catch(() => {})
  }

  return mapLib
}

/**
 * ⚠ **A GPU that fails mapbox-gl's strict check gets no map**, as under react-map-gl 7, whose
 * `<Map>` checked first. react-map-gl 8 constructs without asking, and mapbox-gl's constructor
 * accepts a browser that reports a major performance caveat (a blocklisted GPU driver, for
 * example), where it is dramatically slower.
 */
function refuseUnsupported(module: MapLib): MapLib {
  if (!module.default.supported(true)) throw new Error('Map is not supported by this browser')

  return module
}

/**
 * ⚠ mapbox-gl 3.37 answers a tile it is asked to reload before the style's sprite has loaded with
 * nothing, for good, and adding a layer reloads its source. So a map hands every GeoJSON source
 * its data again once it has loaded, which the sprite precedes. Without it a map whose data was
 * ready before its style drew no pins, ring or outline on about half its loads.
 */
export function resendSources(map: Pick<MapboxMap, 'getStyle' | 'getSource'>) {
  for (const [id, { type }] of Object.entries(map.getStyle()?.sources ?? {})) {
    const source = type === 'geojson' ? map.getSource<GeoJSONSource>(id) : undefined
    const data = source?.serialize().data

    if (data) source?.setData(data)
  }
}
