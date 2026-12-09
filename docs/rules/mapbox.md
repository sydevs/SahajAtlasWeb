---
description: Mapbox / react-map-gl patterns — layers, sources, view state, turf.
paths:
  - 'src/components/organisms/Mapbox/**/*.ts'
  - 'src/components/organisms/Mapbox/**/*.tsx'
  - 'src/hooks/use-mapbox.ts'
---

# Map (Mapbox GL + react-map-gl)

The map is the heart of the app and its hottest render path. Treat it carefully.

## Layer definitions live in `layers.ts`

- Define every layer's `id`, `type`, `paint`, and `layout` in
  `Mapbox/layers.ts`, and spread it into `<Layer {...clusters} />`. Never
  inline paint/layout objects in JSX — React would recreate them every render and
  reflow the map. Existing layers: `clusterLayer`, `unclusteredPointLayer`,
  `vagueAreaLayer`, `onlineAreaLayer`, `selectedPointLayer`, `selectedAreaLayer`,
  `selectedRingLayer`, `hoveredPointLayer`, `hoveredAreaLayer`, `boundsLayer`.
- **Three of them are factories, because their paint follows the brand palette**
  (#17): `clusterLayer(palette)` for the cluster count's color,
  `selectedRingLayer(palette)` for the selected ring, and
  `boundsLayer(palette, mode)` for the debug outline. `Map.tsx` memoises each
  result on the palette and the mode — a factory called in the JSX would hand
  `<Layer>` a fresh paint object every render, which is the same reflow the rule
  above forbids. The others carry no color paint and stay constants.
- **Layer ids live in `LAYER_IDS`, never read off a layer object.** A factory
  has no id until it is called, and the ids are a contract with the click
  handler and with `INTERACTIVE_LAYER_IDS` — one module-level array, passed to
  `<ReactMapGL>` by identity. `layers.test.ts` pins every id as the string it
  has always been.

## The app owns its marker images (`markers.ts`)

- Pins and cluster bubbles come from `Mapbox/markers.ts`, not the Studio styles'
  sprites. The two styles had drifted — the dark one had no teardrop `point` and
  no `cluster-selected`, and its `selected` was the round cluster art instead —
  so a single event pin rendered as **nothing** in dark mode. The widget ships
  its images as SVG and registers them itself, so both themes match and a
  Studio edit cannot silently drop a marker.
- `icon-image` in `layers.ts` always references a `MARKER_IDS.*` constant (all
  `sy-`-prefixed so they cannot collide with a style sprite). A new marker needs
  an id there, its colours in `markerColors` (which `DEFAULT_MARKER_COLORS`
  follows), and a row in `markerImages` — never a bare sprite name.
- Registration hangs off Mapbox's **`styleimagemissing`** event
  (`registerMarkerImages`, one `useEffect` in `Map.tsx`). That event re-fires
  after every style load, so the one subscription covers both the initial load
  and the light/dark switch — nothing in the map branches on theme. Cache
  decoded images at module level, and cache the in-flight promise too: Mapbox
  re-fires the event per missing id **per tile batch**, and the warm path must
  add the image _synchronously_ inside the handler, or the new style's first
  frame paints pinless.
- **A pin carries a fixed outline; a bubble carries its own translucent ring** (#389,
  #469). The pin's edge is `MARKER_OUTLINE` for the basemap that is up, 1.2 wide. The bubble's ring is its whole edge: a black or white
  outline beside it clashed. `MARKER_OUTLINE` and the `BASEMAP_SURFACES` it was measured
  against live in `markers.ts`; `markers.outline.test.ts` holds both against ≥ 3:1, and
  holds the pins edged and the bubbles not.
  ⚠ **Dark edge on the light map, pale edge on the dark one.** The dark style is
  mid-toned and its land is lighter than its water. Do not swap them.
- **Each image is rasterised at the size it shows, at the screen's pixel ratio, and
  drawn with no `icon-size`** (`PIN_SIZE`, `markers.ts`). ⚠ Mapbox resamples a scaled
  icon from its atlas with no mipmaps, which stair-stepped the pins' 1.2 outline at
  both 1× and 2×. Only the transient hover and area highlights still scale.
- **The marks take the LIGHT-mode palette in both modes** (`MARKER_MODE`). The dark
  basemap is mid-toned and washed out, so a dark-mode solid — lifted to read on the
  near-black panel — washed out on it. So `markerColors` and `clusterLayer` take no
  mode. `markerImages` and `registerMarkerImages` take one for the pins' edge alone,
  so `Map.tsx` re-registers on a theme switch, and the first switch into a mode
  decodes that mode's pins.
- **The images carry the tenant's colors** (#17). `markerColors(palette)`
  derives them from the palette `BrandTheme` resolved and hands down
  (`config/theme/brand-palette.ts`) — the pin from `primary` step 9 and the cluster
  disc from step 10, the selected pair the same from `contrast`, and each bubble's
  pale ring from its role's step 9. The cluster count is black or white, whichever reads
  better on that disc (`readableOn`), and the disc is opaque.
  It reads them through `buildPalette`, not `buildScale`, so the selected pin carries
  `selected-distinct` — the check that keeps it from matching every pin around it.
  ⚠ **An unbranded embed follows the same rules.** A role with no usable seed takes
  its `DEFAULT_SEEDS` entry, so the stock green and coral are seeds, not constants,
  and a seed change moves the panel and the map together. `markers.test.ts` freezes
  the four stock SVGs byte for byte, so that change is visible as one.
- **Every cache is keyed by the id AND its colors**, and a live map is
  repainted with **`removeImage` then `addImage`**. A second `addImage` alone
  makes Mapbox fire an `error` event. ⚠ `map.updateImage` looks right and is
  not: its icon-atlas patch is discarded by any frame that re-evaluates the
  style first, and a palette change starts the cluster count's paint transition,
  so the pins silently kept their old colors. `add` returns early only when the id is on the
  map in the colors asked for, so the eager pass is what repaints after a
  palette change: nothing reloads the style, so nothing re-fires
  `styleimagemissing`.
- **Read the palette from its context, never with `getComputedStyle`.** The map
  would then need its own change signal, and a role that fell back to the
  default writes no variable at all (`palette.ts`). `markers.ts` must also stay
  importable with no DOM, so its color builder is pure and the node lane
  asserts it.
- The images rasterize from an inline `data:` URI, so an embedding host needs
  **`img-src … data:`** in its CSP — the same allowance Mapbox GL's own
  recommended policy carries. Drop a failed decode from the cache instead of
  remembering it, so a page that later relaxes its CSP recovers on the next
  style load rather than staying pinless for its lifetime.
- Keep `interactiveLayerIds` on `<ReactMapGL>` in sync with every layer that
  responds to clicks or hover.
- Map styles (light/dark) live in `Map.tsx`'s `MAP_STYLES`. Theme switches
  through `useTheme()`.
- **Label language follows the locale through `syncMapLanguage`** (`map-language.ts`, one
  `useEffect` in `Map.tsx`). react-map-gl reads the `language` prop once, at construction, so the
  effect calls mapbox-gl's own `setLanguage` on every switch. The geocoder needs nothing: its
  options are rebuilt per render and the wrapper re-applies them. ⚠ `locale` (Mapbox's own
  control strings) is construction-only — see below.

## Sources and clustering

- Event points come from the `events` GeoJSON source, clustered via `cluster`,
  `clusterMaxZoom`, `clusterRadius`. Use `getClusterExpansionZoom` on the
  `GeoJSONSource` for expansion — follow `selectFeature`'s existing pattern
  rather than re-implementing zoom math.
- GeoJSON fetches via React Query, through `geojsonQuery()` (`@/config/api`): the
  `['geojson']` key over `api.getGeojson()`. Read from the cache — never fetch it
  ad-hoc in a component, and never write the key out beside a `queryFn` of your own.

## Classes with no real place

- `hasApproximatePlace` (`lib/shape/event.ts`) decides it: an **inactive** listing (it
  meets only on request), or one whose street names no place — `hasVagueAddress` reads a
  placeholder, the town's own name, or a "city centre" word (#15). Those show only the
  town, offer no directions, and frame their ring (below).
- **The client treats the two alike, everywhere** (owner, 2026-12-03): a resting class and one
  whose street names no place are one kind (`MapPoint.kind: 'inactive'`), with one look.
- **On the map it is the area marker, at every zoom, never the ordinary pin** (`vagueAreaLayer`):
  the cluster bubble, smaller, carrying a white moon glyph instead of a count (`AREA_MARKER_IDS`,
  `markers.ts`). An online class is the same marker with a monitor glyph (below). The glyph is
  always white; `darkenForWhite` deepens a fill too light to carry it at 3:1 — a guard only,
  since every bubble fill the ladder makes reaches that today (`markers.test.ts`). It marks the stored point, the town's centre
  rather than the venue; what stops that reading as a doorstep is the panel, which shows only the
  town and offers no directions.
- **The ring is the selection's alone** (`selectedRingLayer`): a soft `VAGUE_RADIUS_KM` circle,
  to scale, under the selected area marker, at every zoom, in the selected colour with its own
  colour as its translucent edge. Nothing unselected draws one. Selecting fits that ring with
  `RING_FIT_PADDING` to spare (`use-map-controller-mapbox.tsx`), rather than flying to a zoom.
  ⚠ **The ring reads a `selection-ring` source of its own, not the clustering one**, so it shows
  while the class is still counted in a bubble. `Map.tsx` keeps that source mounted, empty when
  nothing is ringed, and renders it before the `events` source, so the ring lies under every pin
  and bubble: a layer added later draws over them, and a `beforeId` naming the pins' layer fails
  while that layer has not been added yet. It is a `circle` layer rather than a polygon: its radius
  interpolates `exponential` 2 on zoom, exactly Mercator's doubling, divided by the feature's
  `cosLat`, which `Map.tsx` sets because an expression cannot read a point's latitude.
  ⚠ `PointSource` keys each layer by id: react-map-gl reads a layer's id once, so swapping the
  props alone left the last kind's layer drawing — a regular class came up as an area marker.
- ⚠ **Every unselected marker reads the clustering `events` source, behind `!has point_count`.**
  So the class joins a cluster like any other, and never shows a marker while it is counted in a
  bubble beside it.
- It's a text heuristic, because SahajCloud has no such field and requires a street. ⚠ The
  word list is load-bearing until the next Atlas sync: SahajCloud's importer rewrites each
  placeholder street it knows to the town's own name (`VENUE_FIELD_OVERRIDES` in
  `seeds/atlas/dedupe.ts`), which the town-repeat rule catches in any language. Until that
  sync runs, dropping an entry drops a production listing with it.
  A lone `-` is deliberately not a placeholder — its one listing is a park whose point is
  the park.

## Pin-hover timing popover

- Only on a device with a real pointer (`useHasRealPointer`). iOS sends a fake mouse
  move before a tap, and a tap that reveals content never clicks, so `onMouseMove` is
  not wired on touch. It shows the class name above the timing, and
  `pinPopoverPlacement` keeps it inside the visible map, side panel included.
- Hovering a pin displays a small non-interactive popover with that event's
  timing — `EventPinPopover` plus `EventPinCard`, module-private helpers
  inlined in `Map.tsx` (the popover is inherently map-bound, since it renders a
  react-map-gl `<Popup>`). `Map.tsx` tracks the hovered `unclustered-point` id
  (never a cluster) in local `useState` — set and read only inside the map, so
  it stays out of `useViewState` — and re-joins it to the full event from the
  `['geojson']` cache, since the trimmed vector source carries only `id` and
  `webPath`.
- The `<Popup>`'s default chrome is stripped in `globals.css`
  (`.event-pin-popover`), and its content is `pointer-events: none`, so it never
  steals hover from the pin or blocks a tap.
- The card stacks the recurrence above the start time (two narrow lines) rather
  than the list card's single line, but both read the same `card` view from
  `surfaceView` (`use-event-display.ts`) — the popover and the card can never
  drift (#52, #72).

## View state lives in zustand, not local state

- `useViewState` holds `zoom` / `latitude` / `longitude` / `selection` /
  `boundary` / `focus`. Read it with a **`useShallow`** selector, as `Map.tsx` does, so
  the map re-renders only on the fields it uses.
  ⚠ **`Map.tsx` selects none of the three camera fields.** The map is uncontrolled, so
  `onMoveEnd` mirrors the camera into the store for other readers and nothing in the map
  draws from it. Selecting one re-renders every source and layer each time the camera stops;
  `Map.click.test.tsx` holds that, and that a cluster click eases through the current
  `moveMap` — `useMapbox` hands out a new one whenever the padding changes.
- **Views never touch the map directly.** Camera framing always goes through
  the `MapController` seam (`use-map-controller.tsx`): call
  `useMapController().frameRegion/frameEvent/highlightEvent/frameSearch/restore/reset`
  unconditionally. The real provider drives `useMapbox().flyTo/fitBounds/moveMap`
  plus the `useViewState` selection and boundary. The **no-op** provider (when
  `map=false`) does nothing — so one place knows whether a map exists, and no
  view branches on it.
- **The framing call owns the emphasized pin — there is no `clearSelection`.**
  Every camera-moving member also says what to highlight when it lands:
  `frameEvent` and `restore` set the selection, `frameRegion` /
  `frameSearch` / `reset` clear it beside the boundary. The outlined place (`focus`) follows the
  same rule. An effect cleanup used
  to clear it instead, 150ms **after** the incoming view had already framed
  (the drawer's exit animation) — a back navigation wiped the selection
  `restore` had just set, and a resize alone could clear a pin with no
  navigation at all. Removing the seam member outright, rather than leaving it
  uncalled, closes off writing that bug again.
- **`frameSearch({})` does NOT reset to the world.** No bbox and no center means
  nothing was searched, so the camera stays put. Only the root view wants the
  whole world, and it asks by name via `reset()`.
- **Framing moves only as needed, and flies** (the zoom constants — `EVENT_ZOOM`,
  `VENUE_MAX_ZOOM`, `AREA_MAX_ZOOM`, `REGION_FIT_PADDING`, `RING_FIT_PADDING` — are in
  `use-map-controller-mapbox.tsx`; the feel is tuned by `FLY_CURVE` / `FLY_SPEED` in
  `use-mapbox.ts`). `frameEvent` keeps the current zoom only for
  an on-screen pin already at detail zoom, and flies in otherwise. A city, region or
  country fit caps at `AREA_MAX_ZOOM` with edge padding, so a place whose classes meet
  a few streets apart still shows the whole place, and Back from a class visibly
  zooms out. A venue frames at `VENUE_MAX_ZOOM`.
  Every in-app level transition — an event, a region, a search, or `restore()`
  on a back navigation — flies one tuned arc, so zooming in and out feel
  symmetric.
- Drive the camera only through `useMapbox().flyTo/fitBounds/moveMap(...)` —
  never `map.flyTo`/`easeTo` directly from a component. `flyTo` (a point) and
  `fitBounds` (a bbox) both carry the tuned arc. `moveMap` is the plain
  `easeTo`, kept only for the instant world reset and cluster expansion. Map
  padding comes from the known drawer width per breakpoint, set by
  `MapController` — never a DOM measurement of the panel. The bottom sheet's
  height is the one exception, and it arrives rather than being read:
  `DrawerStack` resolves its active snap and publishes it through
  `useSheetCover`, so the camera reserves the peek while the sheet is collapsed
  and a class's or the filters' measured height while it is
  open, down to a strip of `MIN_MAP_STRIP_PX` (`config/responsive.ts`). A sheet
  leaving less than that strip hides the map's corner, and the filters
  dim what is left above them.
- **The FIRST camera command of a session arrives instead of flying, and the
  canvas is held until it does.** `<ReactMapGL>` is uncontrolled with no
  `initialViewState`, so the map boots at `[0,0]` zoom 0 while a deep-linked
  region or event is still loading — a fly from there to zoom 15 would arc
  across the planet. `useCameraSettled` answers "has the camera arrived
  anywhere yet." Until it has, `flyTo` jumps and `fitBounds` fits without
  animating, and `MapCurtain` frosts the canvas so the world frame is never
  painted.
  ⚠ Three details here were measured, not assumed: the instant point move is
  `jumpTo` (the same delegate `flyTo`'s reduced-motion branch uses, so
  `padding` survives the jump). An instant bounds fit needs **both**
  `linear: true` and `animate: false` (`_fitInternal` only reaches the `easeTo`
  that honors `animate` when `linear` is set). Clear the settled flag
  **on unmount**, or the map an inline embed swaps in on expanding inherits a
  stale `true` and both defects come back.

## One world through a minimum zoom, not `renderWorldCopies={false}`

The map keeps Mapbox's world copies, so it pans on across the Pacific. Two things keep a wide
screen from showing the world two or three times over:

- **The world view (`reset()`) fills the map**: `worldViewCamera` picks a zoom and centre that
  make one world at least as wide as the canvas plus the panel's padding, with no edge left for a
  copy to show in.
- **Zooming out stops there too**: `Map.tsx` sets `minZoom` to `worldMinZoom(width)`, the zoom at
  which one world is as wide as the map, on load and on every resize. A map narrower than the
  world (a phone) keeps zoom 0, so a wide country's fit there is never clamped.

⚠ **Do not reach for `renderWorldCopies={false}` instead.** It is map-wide, and Mapbox then
clamps the camera centre to keep the world over the canvas, ignoring padding. Measured on
mapbox-gl 3.34.1 at 1280px: the reachable centre is ±123.75° at zoom 3, ±172.97° at zoom 6, and
±179.56° at zoom 10. The pan across ±180° goes, and a New Zealand or Fiji region fit below
about zoom 8 lands west of its bbox (#370's review).

## Reduced motion is the library's job here, not ours

Do **not** add a `prefers-reduced-motion` branch to `use-mapbox.ts`. mapbox-gl
already has one in each of the three calls the hook makes (`flyTo`
short-circuits to `jumpTo`, `easeTo` zeroes its duration, `fitBounds` reaches one
of them), gated on `respectPrefersReducedMotion` (on by default) and a live
`.matches` read, not a cached one. `flyTo`'s branch preserves `padding` and
`retainPadding` through the jump, so nothing of ours is lost on that path
(checked against the installed source — see the comment in the hook).

Two ways to break this, both by addition: setting
`respectPrefersReducedMotion: false` on the map, or passing **`essential:
true`** on a camera call (Mapbox's documented opt-out). Pan/zoom inertia is also
disabled outright under the preference, and that too is the library's own
behavior.

## Localizing Mapbox's own control strings

**The map passes no `locale` today.** "Find my location" is the place search's own option, named
with `t('countries.find_my_location')`, so it follows a mid-session switch. The one Mapbox
string a visitor meets is the credits toggle's name, left in Mapbox's English on purpose:
it labels legally required credits, not a feature (sydevs/SahajCloud#1032).

If a Mapbox string ever needs overriding, the `locale` prop on `<ReactMapGL>` does it by
key (the full set is `defaultLocale` in mapbox-gl). It is **construction-only** — Mapbox
exposes no `setLocale`, and `locale` is not in react-map-gl's reconciliation
whitelist — so a mid-session language switch never relabels a control.

⚠ **It does NOT apply to a control's handlers — those are live.** react-map-gl
re-assigns `thisRef.current.props = props` on every render
(`@vis.gl/react-mapbox`'s `dist/components/geolocate-control.js`), and each
listener it registers on the mapbox control reads its handler off that ref, so a
new `onGeolocate` or `onError` takes effect at once. What shipped stale for one
commit was `use-geolocate.ts`'s own `useCallback(…, [])`: the handler itself
never changed identity, so the router values it closed over stayed at the render
the map mounted in, and it rewrote `/search?center=…` back to the route the
widget had booted on — dropping the search a viewer had just performed. Every
gate stayed green; only a browser found it. The hook's empty deps are still
correct, because the ref beside them is what refreshes those values.

## "Find my location" is a NAVIGATION, not a camera move

The control opens the distance-ranked results centered on the visitor —
`use-geolocate.ts` navigates to `/search?center=…&bbox=…` and lets SearchView's
`frameSearch` do the framing, so the fit inherits the `VENUE_MAX_ZOOM` cap and
the list re-ranks. `nearbyBounds` builds the frame from the visitor plus the
nearest few classes, floored at `NEARBY_RADIUS_KM` and capped at
`NEARBY_MAX_KM` — the same radius that gates the nearby prompt itself, so a class
the app declines to suggest cannot widen the camera either.

- **`followUserLocation={false}` stops Mapbox moving the camera itself.** Its
  `_updateCamera` fits the accuracy circle at zoom 15 and fires **before** the
  `geolocate` event, so without the flag it races our own framing. The flag
  gates only that call — the blue dot, the accuracy circle, and the permission
  flow are unaffected. ⚠ mapbox-gl's own `.d.ts` claims the control still
  recenters with the flag off — the source disagrees, and the source is right.
- **The device fix is rounded to ~110m before anything serializes it**, so a
  copied link carries a neighborhood, not a doorstep — matching the coarse
  `place`-level answer `reverseGeocode` already asks for. Round in the hook,
  never in `placeSearchPath`: the typed-geocode and IP callers already pass
  coarse public points.

## The map needs browser PERMISSIONS, and a grep will not find them

`<GeolocateControl />` is our JSX, but `navigator.geolocation` runs **inside
mapbox-gl**, so grepping `src/` for it finds only the locator's map-less fallback
(`use-locator.tsx`, which Near me reaches in a map-less embed) and misses the map's own request. The widget is embedded on pages we do not own, and
Permissions Policy can deny `geolocation`, `clipboard-write`, or `web-share` to
a cross-origin frame by default (a host can also deny a script embed the same
way with a header) — all three fail **silently**: "Find my location" does
nothing, copy-link does nothing, the share sheet never opens.

**Adding a map control means asking what device API it reaches for, and
whether `docs/embedding.md`'s Permissions Policy table tells hosts to grant
it** — the same rule the root `AGENTS.md` states for a new fetch origin. Read
the specifics there. Here, only the rule: **enumerate from the rendered control
list and the libraries behind it, never from a grep.**

That list is two: `GeolocateControl` (its button hidden, driven by our own)
and `AttributionControl`. The second reaches for nothing — a button and links — so it
added no row to that table. Our own controls (`MapCorner`, `MapAction` and `AddClassControl`)
are slots for our Buttons and reach for nothing either.

## The wordmark and the attribution sit in TWO fixed corners — no placement CSS, no measurement

Mapbox's terms require both, and mapbox's own default for the wordmark is the
bottom left, which the side panel covers. `logoPosition="bottom-right"` on the map
plus `position: 'top-right'` on the corner control (`MapCorner.tsx`) are the
entire placement — no stylesheet rule moves a corner, no custom property, no width
measurement. **This is not a responsive decision**, and `src/components/AGENTS.md`'s
signal table carries no row for it.

**The top right is the one corner no drawer covers**, in either layout: the side
panel covers the bottom left, and the bottom sheet's peek (`SHEET_PEEK_PX`) covers the whole
bottom edge at every snap. The attribution takes it. The wordmark takes the bottom
right, clear of the panel on a wide embed and **covered by that peek on a narrow
one** — accepted in #330's review, since the only alternative is the measured
per-layout corner that review removed.

**Both positions are read once, when the map is constructed**, which is exactly why a
fixed corner is cheap and a per-layout one is not. `logoPosition` has no setter
and react-map-gl leaves it out of `settingNames`, its reconciliation whitelist;
`LogoControl` is not a mapbox-gl export, so the logo cannot be removed and
re-added; and `useControl` reads a control's `position` once for the same reason.
A corner that follows the layout therefore costs a measured width in React, a
custom property, and a CSS rule that moves mapbox's container — which is the shape
#330 shipped first and its review replaced.

**The top right holds ONE control, `MapCorner`: the map's controls, with the credits under
them.** Mapbox's corner containers float and `clear: both`, so separate controls there stack in
mount order with Mapbox's own margins, and lining them up with a control of ours would take
exactly the stylesheet rules above. So `MapCorner` is a single `useControl` whose element lays
out its own children: a slot the map's `controls` prop portals into, then the credits.

- **The controls are the expanded map's "Close map", a round ×, and nothing else.** The full and
  expanded maps hand the corner `CornerControls` (`FullInterface`). The inline map hands it
  nothing, or the folded side filters' way back: its toolbar (`InlineColumns`) sits above that
  map, and its corner holds the credits alone.
- **The floating filter buttons (`FilterMenus variant="floating"`) sit across the top middle of
  the map, not in the corner** (`TopFilters`, `FullInterface`), so the corner stays the close
  button's and the two never read as one set. They show while `useFilterButtonsShown` holds (the
  rule the Filters button and the list's filter tags read too): the panel sits beside the map, and
  neither the full-width calendar, the filters' own drawer, nor a class or its sign-up is on top.
  They are not a Mapbox control, since Mapbox has no top-middle position: `TopFilters` portals
  them into the map's container, positioned against the map the panel leaves. They centre there,
  as wide as that map less the corner's column on each side, so they wrap before they reach the
  corner. Clear hangs off the row's start, outside it, so its arrival moves no button. They hide
  with the corner.
- **The whole corner hides on `useMapCorner().hidden`.** Today only the phone sheet's near-full
  stop sets it, since there the sheet covers all of the corner but a sliver of its top; a drawer
  elsewhere leaves it clear or covers it whole. Anything else that covers the map, or takes these
  controls over itself, sets the same switch.
- **There is no find-me button on the map.** "Find my location" is the place search's own
  option, offered when its field is focused. `Map.tsx` renders Mapbox's `GeolocateControl` with
  `showButton={false}`, and while the map is mounted `useLocate` registers it as the locator's
  source (`hooks/use-locator.tsx`, one per map), so the search's request draws the blue dot and
  takes Mapbox's permission flow. One request is out at a time, a second ask shares it, and its
  phase is one XState machine (`lib/locate-machine.ts`); the search field reports a failure in
  place, and a fix that arrives after it gave up still opens the results around the visitor.
  ⚠ Mapbox answers nothing once its control has left the map, so unmounting rejects the request
  it was answering. A permission denied before the map loaded used to leave Mapbox's control
  silent — `trigger()` asks anyway, so that case reaches the field's failure note too.
- **The credits are Mapbox's own compact `AttributionControl`, in Mapbox's own look**, created
  inside the corner's element, under the controls, rather than added to the map, so nothing else
  on the map has to clear it sideways. Opened, it grows leftward from there. `globals.css` only
  resets Mapbox's corner margin and float inside our element, centres it under the 40px button above it,
  adds the 44px touch tap area, and carries #370's dark-theme fix. `attribution.test.ts` pins the
  corner literals, the single attribution, and that the stylesheet still names the classes it
  targets.

⚠ **Not beside the wordmark.** The bottom right looks like its natural place, but the phone
sheet's peek covers the whole bottom edge at every snap, so the credits would never be visible
on a phone, which Mapbox's terms do not allow.

**Neither may be dropped, and neither may leave the map.** The wordmark is
required outright; the text attribution is required for any map using Mapbox
styles or data, which ours do. Mapbox's attribution guide sanctions exactly one
collapsed form — its own information button, which `compact` renders — and says
any other placement must be reviewed and approved by Mapbox, so the credits
cannot move into a menu of ours, and cannot be redrawn as one of our Buttons.

⚠ The top-right corner is `MapCorner`'s, so nothing else of ours may sit there: the expanded
map's "Close map" goes in through its slot (`CornerControls`, `FullInterface.tsx`). Every other
corner of ours is a `MapSlot` (`MapCorner.tsx`), one empty `IControl` taking the corner and the
inset: the inline map's "Expand map" is the map's one action, bottom LEFT (`MapAction`), and "Add
a class" is the bottom right. So Mapbox places each and no stylesheet rule positions one. All of
them sit 12px in from the map's edges, and the credits, with no controls above them, sit on that
inset too. `.mapboxgl-ctrl-top-right` takes the right-hand
safe area, and moves the whole corner as one; it is not a per-layout rule.

## Online classes stand at their city's point, one marker per place

An online class has no point, so `onlinePlaces` (`lib/shape/online-places.ts`) stands it at the
nearest region at or above its own that has a point of its own: SahajCloud's `latitude` /
`longitude` for the region, which it fills from the region's Mapbox id (sydevs/SahajCloud#1342).
A class with no such region anywhere above it stays off the map, in the lists. ⚠ Its stored
address is ignored: an online class keeps none on purpose, and one left over from an in-person
past is not its place.

- **A place's online classes are ONE feature** (`toMapSource`, `Mapbox/map-source.ts`). Points
  at the same spot never split out of a cluster, and their markers would stack where only the
  top one can be clicked. The feature carries a `count`, which the source sums as `classes`
  (`clusterProperties`) and the bubble prints, so the counts still say how many classes. A click
  opens the class where the place holds one, and the place's own `<place>/online` list where it
  holds several. It has no hover popover: the feed gives the class no point to anchor one to.
- **Where the place's point is an in-person class's too, the marker steps aside** (`onVenue`,
  `icon-offset` in `layers.ts`): it sits just under that pin's tip, so both stay whole and
  clickable. The selected and hovered markers step aside the same way; the ring stays centred.
- **Its page frames it by the rule a resting class follows** (`useFrameEventOnTop`,
  `frameEvent`): fit the ring unless the marker is already on screen at detail zoom, in-session
  as on a deep link. A deep link waits for the feed and the tree before deciding, so it frames
  once, and falls back to the region only when the class has no place. The controller reads the
  places through a ref, so their arrival never changes its identity and re-frames other views.

## A country's or state's page outlines it and fades the rest

`frameRegion` sets `useViewState().focus` (`focusOf`, `lib/region-shape.ts`) beside the camera,
and `RegionFocusLayers` (`Mapbox/RegionFocus.tsx`) draws it: a line round the place, and a wash
over everything outside it. Every other framing clears it, a class framed by its place passes
`focus: false`, and `restore` puts back the one its snapshot holds, so it follows the camera and
never shows on a city, a venue or a class.

- **A country is drawn from Mapbox's free country tileset** (`COUNTRY_TILESET`), filtered to the
  map's worldview, so its outline is the border the basemap draws for that visitor — one shape
  path would draw a border contradicting the basemap's own underneath it. The tileset has no sea,
  so the sea and lakes fade from the basemap's own `composite` water layer.
- **A state is drawn from its SahajCloud shape** (`Region.shape`, which SahajCloud computes on
  read from Natural Earth by the place's ISO code), read apart from the tree by `getRegion`, one
  place at a time. `lib/region-shape.ts` owns the wash and what either level's page fits.
- ⚠ **The focus layers are always mounted, before the ring and the markers**, and hidden when
  nothing is focused, for the reason the ring's source is (above).

## "Add a class" is a control of its own in the bottom right (#147)

`AddClassControl` is one more `MapSlot`, at `position: 'bottom-right'`: Mapbox's corner stacks
it above the wordmark, so no stylesheet rule places it, as for the corner above. It shows on a
wide map only (`useAddClassButton`, `hooks/use-add-class-link.ts`): the phone sheet's peek covers
that corner, and it steps aside while the flow is open, and under the full-width calendar and the
filters' drawer. Never on the inline map (`Mapbox addClass={false}`, owner decision 2026-12-02):
there the list's row is the way in, and the expanded map keeps the button. It mounts and unmounts
with that rule, so the control leaves the corner with it.

## A geocoder lookup whose answer is STORED asks for `permanent`

Mapbox's terms allow keeping a feature id only when the lookup that returned it carried
`permanent=true`, and such lookups bill separately. SahajCloud stores the ids a client sends with
a class proposal, so its client contract requires them (sydevs/SahajCloud#893).

So permanence is a **`MapSearch` prop**, absent by default, not a constant inside the control: one
component serves both plain map browsing and the add-a-class Where step (#147), and only the
second may store what it gets back. Set `permanent` on a mount whose answer is submitted, and on
no other. `reverseGeocode` (`lib/geocode.ts`) stays temporary — its answer fills the search field
and `?cc`, never a stored row.

**A pick is compared with the regions' stored ids, never stored itself.** SahajCloud keeps
`Region.mapboxId` from permanent lookups, and a temporary one answers the same id: measured for a
country, region, place and locality, for a neighbourhood's and a postcode's `context.place`, and
for a place asked in three languages (2026-11-27).

### Search Box suggests; only Geocoding is stored (#587)

The venue field also offers buildings a visitor would name the place by. Geocoding v6 has none —
measured 2026-12-02, `types=address` answers `[]` for "Vancouver Central Library" and `types=poi`
is refused as an unknown type — so they come from the **Search Box API**, whose answers Mapbox's
terms allow for display only.

So the two APIs have fixed, separate jobs, and `lib/geocode.ts` is where both live:

- **Search Box suggests, and nothing it answers is kept.** `buildingSuggestions` carries only the
  name and place the list draws, plus the address text the pick looks up — never the building's
  `mapbox_id`, context or coordinates. It bills per SESSION, so one token covers every keystroke
  from a focus to the pick that ends it. ⚠ **The name is the one exception, by the owner's
  decision (#601):** a pick fills the venue's name field with it where that field is empty
  (`pick`, `EventSubmissionForm.tsx`), as text the visitor sees and can edit before sending.
  ⚠ **So is the building's point, and that one breaks Mapbox's terms** (owner decision, #601,
  taken knowingly): a pick retrieves it by the suggestion's id, carried as `syRetrieve` outside
  `properties`, and `atPoint` stands the Geocoding address there (`buildingPoint`,
  `use-building-search.ts`). Geocoding placed Croydon Town Hall 72-75m off whichever way it was
  asked. #634 holds the search for a storable source; until it lands, every
  picked building is stored at Search Box's point.
- **Geocoding answers the pick, permanently.** `buildingStreetAddress` is a `permanent=true`
  forward lookup, `types=address`, on the building's own `full_address`. Only its result reaches
  `featureToPlace` and SahajCloud. No street address, no pick — the field names the building and
  asks for the street and number, and keeps nothing.
  ⚠ **A building Mapbox places on a street with no house number gets the street instead** (owner
  decision, #601): "Croydon Town Hall" is "Katharine St, Croydon", for which Geocoding holds no
  numbered address. A second lookup, `types=street`, is taken only where `sameStreet` holds —
  the same town, and the building's street named by the same first word — since the second
  answer for that hall was "Croydon Road, Wallington". The stored point is then the street's,
  about 75m from the hall there, and further on a long street. The town and street it is checked
  against ride on the feature as `syStreet`, never stored. `featureToPlace` reads a street's name
  as the street line, or the class would show its town alone.

⚠ **They share one field and one suggestion list**, through the geocoder element's own
`componentOptions.customSearch`, which merges supplemental features into its listbox. That is why
the buildings keep its keyboard navigation, its Escape and the inline look, and why no second
combobox exists. `MapSearch` hands it to the wrapper's `componentOptions` prop, memoised.
⚠ **Never write it onto the element.** The wrapper re-applies the prop in an effect keyed on
`ref.current`, which re-runs right after mount and wrote `{}` over an element-side
`customSearch`, so no building was ever listed (#601).

⚠ **The element awaits that callback before it renders anything, its own addresses included** —
`buildingSuggestions` owns the never-reject, `BUILDING_BUDGET_MS` the stall.

⚠ **Wiring it turns the element's `flyTo` off** — `MapSearch`'s `componentOptions` owns why; a view
that wants the camera moved uses the `MapController` seam.

⚠ **An empty Geocoding response no longer means "nothing found"** — `MapSearch`'s `alsoOffered`
keeps the not-found line off a list the merged rows filled, and keeps the search in its country.

**While a search runs, "Searching…" holds the not-found line's place** (`MapSearch`'s `lookup`),
on every mount, so typing on after an empty answer swaps the line's words rather than taking it
away and putting it back under the field. A list with rows on screen keeps them until the next
answer, and the line stays out of its way.

⚠ **One list is scoped one way.** The field resolves the language and the country and hands both
to `suggest` (`GeocodeScope`), and the pick's lookup takes the same pair — so the buildings are
not searched worldwide beside addresses confined to a country, and the stored street address is
worded like the row it came from. Nothing but the field can resolve that scope.

**A place page narrows the search to its own box** (`within`, from `searchAreaOf`). A query that
finds two rows or fewer there also searches the world, not the country: the place's rows stay
first, the world's follow once each, and a band inside the list heads them with where they are
from (`geocoder-list.ts`). ⚠ **That widen waits `WIDEN_AFTER_MS` for the typing to stop, and the
next keystroke cancels it** (owner decision, #659): each one is a second billed request, and the
prefixes of a word come back short one after another. An answer with no rows at all widens at
once, since nothing is on screen to read meanwhile. ⚠ The band sits inside a row, because the listbox takes its list's nth
child as its nth row. ⚠ A box crossing the antimeridian is never sent, since Geocoding takes no
box that wraps. ⚠ `suggest` is not handed the box: no mount passing `within` lists rows of its
own, and one that does must narrow them too.

⚠ **The scope is written onto the element as each search starts** (`interceptSearch`), and an
answer is read by the query its own request carried (`answeredQuery`). The wrapper applies
`options` only after the render a keystroke causes, by which time the element has already searched
with the last render's: a query typed on after a widened one went out worldwide with no band.

**Only the mount whose answer SahajCloud stores may open a Search Box session**, so the venue
domain lives in `hooks/use-building-search.ts` rather than in the `MapSearch` three mounts share.

⚠ **An option that may be absent is spread conditionally, and a spec is the only thing holding
it.** `GeocodingCore` drops a `null` or `undefined` option but serializes a `false`, so `country`
and `permanent` are both spread rather than passed as themselves — and a spread's keys escape
TypeScript's excess-property check, which a plainly written key does not. Give every option you
spread a case in `MapSearch.options.test.tsx`, which asserts what each mount hands
`<Geocoder options>`.

## A form's place field opens its answers in the page

`MapSearch`'s `inline` mode is for a field inside a form, in a panel that scrolls: the suggestion
list, and the "couldn't find that place" line, sit in the page under the field and push what
follows down, where a floating list low in the panel was clipped. Only the position changes
(`inlineControlTheme`, `themes.ts`), and the shadow, which lifts a layer this list is not.

The not-found line is ours, not Mapbox's, so `MapSearch` puts it away itself on blur and on
Escape, as Mapbox does its list. A caller's own `note` shares that one region and that dismissal,
and outranks the not-found line while it is set. ⚠ **While either shows, the field carries
`data-sy-search-open`, and the add-a-class panel's Escape reads it** (`DrawerStack`), beside
Mapbox's own `aria-expanded`, so the first Escape closes the answer rather than the panel.
Renaming either side breaks that silently.

## The place search is bound to no map

`MapSearch` never hands `<Geocoder>` its `map`. Bound to one, the element does two things of its
own: on a pick it flies the camera, ahead of the framing the pick navigates to, and on every
camera stop it rewrites `proximity` by its own rule (the map's centre past zoom 9, none below).
The camera is `MapController`'s, and the bias is `searchBias`'s, so neither is left to the element.
Measured in the browser lane on 1.6.0 before the unbinding: a pick ran the element's `flyTo`, then
our own `jumpTo` about 340ms later. ⚠ Its `componentOptions={{ flyTo: false }}` stops the first and
not the second, which is why the element gets no map rather than that option.

`searchBias` reads the camera at render, so `MapSearch` re-renders on the map's `moveend` itself:
nothing else re-renders the field when the map stops. `MapSearch.camera.test.tsx` holds both
halves. What the unbinding gives up is the map context Mapbox's own telemetry attaches to an
event, which nothing of ours reads.

## Geo helpers

Use `@turf/*` (`bbox`, `bbox-polygon`, `circle`) for geometry math — bounding
boxes for regions and areas, approximate-location circles. Do not hand-roll
lat/lng arithmetic.

## Checking map behavior in a browser

Map changes ARE checkable end-to-end with the Playwright MCP — prefer proving
one over asking the user.

**For anything about the widget as an EMBED** — chunk loading, the slot
decision, CSS scoping in a host's cascade — run `pnpm build && pnpm
review:embed` rather than hand-rolling a host page. It serves `dist/` on
port 5174, one origin for the built app and every review page, in the shapes that have
produced real bugs. Its header documents the four traps a hand-rolled version
costs an afternoon on — chiefly that `<sahaj-atlas>` observes **no
attributes**, so config must ride on the script URL, and that a leftover
`vite preview` answers 200 with the app shell for a page it does not have.

For everything else — driving the map itself — serve the app the usual way
(`pnpm dev`, or an alt port under the worktree
pattern) against the seeded local backend.

- **The backend is not a prerequisite — stub `clients/me`.** The widget waits
  on that one read before it shows any data (with a map, the widget draws the map and
  a placeholder panel meanwhile), so intercepting it answers almost every
  boot-path question:

  ```js
  await page.route('**/clients/me*', (r) =>
    r.fulfill({
      status: 200,
      headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' },
      body: JSON.stringify({
        user: {
          id: 1,
          name: 'T',
          locale: 'en',
          allowedDomains: 'localhost',
          clientId: 't',
          region: null,
          color1: '#1E6C71',
          color2: '#A1C3D7',
          color3: '#e08e79',
          canonical: { enabled: true, embed: 'localhost:5174/map' },
        },
      }),
    }),
  )
  ```

  ⚠ **A drawer or dialog with `position: static` and no chrome, on
  `document.body`, means the theme root was never adopted** — not a CSS-scoping
  bug (#169 lost turns to this). Check first that `Widget.tsx` still publishes
  its wrapper through `usePublishedNode` (`Widget.theme-root.test.tsx`).

  Three things make the stub work. Send the **CORS header** — an
  unheadered fulfill against a different-origin API looks exactly like a
  rejected key. Playwright matches the **most recently registered** route
  first, so a later catch-all silently shadows this one. A host serving a
  whole subtree needs `page.route('**/prefix/**', …)` returning the page,
  since the review server 404s by design. The seeded local backend rejects
  every key in `.env.local`, so a rendered interface needs this stub, or the
  browser lane, which answers every request from fixtures (`docs/testing.md`).

- **`data-sahaj-atlas-ready` is the best single observable.** It attests what
  the router _actually_ did (`{"v":2,"routing":"path",…}`), not what was
  configured — exactly the distinction most boot bugs turn on. ⚠ Poll for it: a
  later error boundary clears it, so a read taken after the data layer fails
  returns `null` on a boot that was otherwise fine.
- **Screenshots are readable.** `browser_take_screenshot` with a **relative**
  `filename` writes into the project root, and `Read` displays it — WebGL
  content (pins, clusters, basemap) captures fine. Delete the PNGs before
  committing. `browser_evaluate`'s `filename` is **not** written locally —
  return values inline instead.
- **Click pins with synthetic events.** react-map-gl keeps the `Map` instance
  in a ref, unreachable from `browser_evaluate`. Drive the canvas instead:
  dispatch `mousemove` → `mousedown` → `mouseup` → `click` on
  `canvas.mapboxgl-canvas`, each with `clientX`/`clientY` and `bubbles: true`.
  A real pin click navigates. Clicking a **cluster** zooms without changing the
  URL — useful for reproducing "clicked a pin from the root view."
- **Assert marker registration from the console, not pixels.** Mapbox logs
  `Image "<id>" could not be loaded` when nothing supplies an icon, so the
  _absence_ of that warning across repeated light/dark toggles is the
  assertion that `registerMarkerImages` works. Read the
  `.playwright-mcp/console-*.log` files directly. Toggle theme by swapping the
  root class — `useTheme` observes it, so the basemap follows with no reload.
- **Measure, don't trust class names.** Use `getComputedStyle` and
  `getBoundingClientRect`, and compare `scrollWidth` to `clientWidth` to find
  overflow, then walk descendants for the widest node. A Tailwind class that
  was never generated still appears in the DOM with no CSS behind it — see
  `src/AGENTS.md`.

## The shadow boundary, and what the map libraries make of it (#236)

The embed renders in a shadow root, so a _document_-level DOM lookup made from inside it
answers about the host's document instead. Each line below was read off the installed
version, because the folklore on this is older than the code.

- **mapbox-gl 3.35.0 needs no accommodation.** It calls `elementFromPoint` nowhere, and
  reads neither `document.body` nor `ownerDocument`. Pointer position is
  `getBoundingClientRect` against a stored element reference (`mousePos`), and the
  window-level drag listeners pass the event to it rather than reading `e.target`, so
  retargeting cannot reach them. Neither of its two `document.fullscreenElement` reads can
  run here, for two different reasons. One is inline in `FullscreenControl._changeIcon()`,
  on a control we never render. The other is the module-level `isFullscreen()` helper,
  whose only three callers are cooperative-gestures blockers behind a
  `_cooperativeGestures` guard, and we set no `cooperativeGestures`. `_changeIcon` never
  calls the helper, so the control alone does not account for both.
- **`@mapbox/search-js-web@1.6.0` nests no shadow root of its own.** It defines
  eight custom elements and calls `attachShadow` in none of them. Each one styles itself
  with `<style>` children, so our adopted sheet and its own both reach it, and the only
  `document.head` injection is `AddressAutofill`'s and `AddressMinimap`'s autofill
  detection — neither of which we render. The Geocoder mounts its suggestion listbox on
  its own `parentElement`, inside our root.
- **Its live region does not survive the boundary, and carrying it is ours.** See
  `Mapbox/geocoder-dom.ts`, which owns both repairs below.
- **Its input claims `role="combobox"` and renders without `aria-expanded`**, which ARIA makes
  required on that role — so a screen reader meeting the field is not told that suggestions
  appeared under it, the one thing the role exists to announce. `Mapbox/geocoder-dom.ts`
  seeds it, by the same argument it makes for the region: the input is a node in our own
  subtree, so our code can reach the failure with no `patches/` entry of its own (#432).
  ⚠ **Both repairs share one observer**, over one node with one lifetime. They run on the same
  subtree for the same reason, and two subscriptions over it was one change made twice.
  ⚠ **The library maintains the value itself and we must not** — `hideResults()` writes
  `"false"` and the show path writes `"true"`, read off the installed bundle. Only the INITIAL
  state is missing, so that module seeds an input that has no value and never writes again; a
  second writer would overwrite a correct `"false"` the moment anything else in the wrapper
  mutated. ⚠ Its observer watches children and never attributes — it writes an attribute
  itself, and an attribute observer would see that write and run again, for ever.
- **Three `document.activeElement` comparisons inside the geocoder can never be true in a
  root**, since that read names the host element. One is reachable: a suggest response
  finds `Geocoder.contains(document.activeElement)` false and re-focuses the input, which
  takes focus back from the suggestion list if a response lands while a keyboard user is
  already arrowing through it. Narrow, and only fixable by patching the dependency —
  `patches/@mapbox__search-js-web@1.6.0.patch` exists since #487 but covers the telemetry
  timer alone, so adding these three is a hunk on a file that is already there.
- **Each field also armed a 1s telemetry timer that outlived it**, which the same patch fixes
  (#487). ⚠ What it cannot reach is an element React builds in a render pass that never commits:
  no `disconnectedCallback` runs, so that one timer lives for the page. The register row holds
  the measurement and the trigger for going deeper.

## Gotchas

- **mapbox-gl reaches react-map-gl as `mapLib`, started by the map's first
  render** (`loadMapLib` in `Mapbox/map-lib.ts`). react-map-gl's own import
  runs from `<Map>`'s mount effect, after the whole interface commits — about
  450ms later on a local build — and the library is the map's long pole. Keep
  the call out of module scope too: `FullInterface` imports `Map.tsx` on a
  `map=false` embed, which would then download a library it draws nothing with.
  `map-lib.test.ts` pins the loader, `attribution.test.ts` where `Map.tsx`
  calls it.
- ⚠ **`loadMapLib` refuses a GPU that fails mapbox-gl's strict support check**
  (`supported(true)`: a browser that reports a major performance caveat, for
  example a blocklisted GPU driver). That visitor keeps the curtain, and the
  console logs "Map is not supported by this browser". react-map-gl 7's `<Map>`
  ran this check itself; react-map-gl 8 does not, and mapbox-gl's constructor
  accepts such a GPU. Without WebGL at all, the check also stops mapbox building
  a half map in `#mapbox` before it throws.
- `worldview` and `language` are set from the active locale
  (`MAP_WORLDVIEWS` in `map-language.ts`, `useLocale`). When you add a locale, check whether it
  needs a worldview entry. ⚠ The key is the locale's **language** code and the value a
  **country** code: Japanese sat under `jp` and never matched, since its locale is `ja`.
  `map-language.test.ts` refuses a key ICU cannot name as a language. `worldview` is read once,
  at construction, like `locale`.
- **No type suppression is left here.** `<Geocoder>` carried a `@ts-expect-error`
  until `@mapbox/search-js-react` 1.6.0, whose beta brought its own React 17 types
  and was refused as a JSX component; with it gone, every prop on that element is
  checked. react-map-gl's own type gaps are covered without one:
  `pointCoordinates` (`lib/geo.ts`) narrows a rendered feature's geometry, and
  `SymbolLayerProps` (`layers.ts`) narrows the highlight layers `PointSource`
  bounds by zoom, which `LayerProps` alone refuses because it also admits a
  `slot` layer. Keep any suppression narrow and commented, and never loosen a
  type elsewhere to remove one.
