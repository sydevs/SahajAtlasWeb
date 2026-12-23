import type { ReactNode } from 'react'
import type { Client, Event } from '@/types'

import { Suspense, useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useLadleContext } from '@ladle/react'
import { ErrorBoundary } from 'react-error-boundary'

import { DrawerSlotsProvider } from '@/components/atoms/Drawer'
import { DrawerControlContext, NO_DRAWER_CONTROL } from '@/views/shared'
import { DrawerErrorFallback, DrawerLoading } from '@/views/fallbacks'
import { WidgetModeContext, type WidgetMode } from '@/config/mode'
import { clientQuery, geojsonQuery, regionsQuery } from '@/config/api'
import { activeLocale } from '@/config/api/client'
import atlasAuth from '@/config/api/auth'
import { WidgetWidthContext, useIsWide } from '@/config/responsive'
import { useApproxLocation } from '@/config/store'
import { setFrame } from '@/lib/overlay'
import { usePublishedNode } from '@/hooks/use-published-node'
import { mockErrors, mockNotFound } from '@/mocks/errors'
import { indexRegions, parentOf, placeAncestry } from '@/lib/shape'
import { mockApproxLocation, mockGeojson, mockRegionNodes } from '@/mocks/regions'
import { MapLayer, MapProviders } from '@/views/FullInterface'
import {
  ExpandButton,
  InlineColumns,
  PlaceHeading,
  useInlineBox,
} from '@/views/InlineEmbedView/InlineEmbedView'
import { HOST_BACKGROUNDS, type HostBackground, VIEW_CONTROLS } from '@/views/story-controls'
import { DrawerStack } from '@/views/DrawerStack/DrawerStack'

// The comprehensive event-variant list, re-exported here so the event-list view
// stories (Region / Online / Search) build their lists from ONE shared source.
// `mockEventSeries` rides along for the paged cases, which need bulk over variety.
export { mockEventSeries, mockEventVariants } from '@/mocks/events'

// A shared harness for the view stories (title group "Views"). A view is a data-connected drawer
// screen, so previewing one needs what the Ladle decorator does not: seeded data, a map and its
// contexts, the surface it renders in (the Form control picks which, and the harness stands in for
// its drawer slots), and the drawer's OWN fences, not the app-level ones (#89). Keyed on `seedKey`.

/** A minimal host-client record — CountriesView suspends on this (theme plus home
 *  region bootstrap). With no home region, it emits no canonical link. */
const mockClient: Client = { id: 1, title: 'Demo Host', region: null }

/** A drawer control for stories: Back names the story's parent page, but goes nowhere. */
const storyDrawerControl = (path: string | undefined) => ({
  ...NO_DRAWER_CONTROL,
  backTo: path ? (parentOf(path) ?? '/') : '/gb',
})

export type ViewHarnessProps = {
  /** The active use-case key — remounts and re-seeds when it changes. */
  seedKey: string
  /** Populates the isolated query client with the case's mock data. Omit for a case
   *  that renders no view (an error case, which throws before any query is read). */
  seed?: (client: QueryClient) => void
  /**
   * Widget mode, defaulting to what the Form control shows. **Partial**, so a story overrides only
   * the axis it is about — spelling the whole shape to vary one field silently pins the others,
   * which once flipped `standalone` by accident. ⚠ `hasMap` is the Map control's alone: on its own
   * it would tell the tree a map exists without drawing one or giving it a real `MapController`.
   */
  mode?: Partial<Omit<WidgetMode, 'hasMap'>>
  /**
   * The pathname to render at. Needed by anything that reads the URL rather than props —
   * above all the not-found recovery ladder, which walks the ancestry to find somewhere
   * real to send the viewer. Without it every dead-link case would preview the floor rung
   * ("Browse all countries"), and none would show what the app actually offers.
   */
  path?: string
  children: ReactNode
}

/**
 * Seeds the pathname onto the decorator's own MemoryRouter (nesting a second Router throws in
 * react-router), and holds `children` back until it lands. The gate is the point: the first render
 * would resolve a DIFFERENT recovery rung — "Browse all countries" — and the story would visibly
 * flip to "See events in Antwerpen", the layout shift these previews exist to catch, not cause.
 */
function SeedPath({ path, children }: { path: string; children: ReactNode }) {
  const navigate = useNavigate()
  const location = useLocation()

  useEffect(() => {
    if (location.pathname !== path) navigate(path, { replace: true })
  }, [path, location.pathname, navigate])

  return location.pathname === path ? <>{children}</> : null
}

/**
 * Drives a story into its error state: render this as the harness's children and the value is
 * thrown inside the boundary, exactly as a failing view's query would throw it, so
 * DrawerErrorFallback classifies it for real. A thrower rather than a seeded rejection, because
 * React Query has no public API for seeding a REJECTED query into a synchronously seeded client.
 */
function Thrower({ error }: { error: unknown }): never {
  throw error
}

/**
 * Every failure a view story can throw, keyed by the label its control shows. The
 * values are the REAL thrown fixtures, so a story exercises `classifyError`, rather
 * than asserting a kind it was handed.
 */
const STORY_ERRORS = {
  'Not found · place': mockNotFound.region,
  'Not found · event': mockNotFound.event,
  Offline: mockErrors.offline,
  Server: mockErrors.server,
  Config: mockErrors.config,
  Unknown: mockErrors.unknown,
} as const

export type StoryErrorKey = keyof typeof STORY_ERRORS

/** The control's "render the view normally" option. */
export const NO_ERROR = 'None'

/**
 * A list that came back legitimately empty. This sits on the same axis as the
 * failures, because it is the same screen — `FallbackPanel` on the `empty` row of the
 * same policy table — and a viewer facing it is in exactly the position a dead link
 * leaves them in (issue #89).
 *
 * This is the one option that is DATA rather than a throw, so `ViewStory` renders the
 * view as normal and the story seeds an emptied version of whatever example is
 * selected. That is what makes it a real second axis: every example can be seen empty,
 * where "Empty" as an example used to be one fixed region nobody could vary.
 */
export const EMPTY = 'Empty'

/**
 * `EMPTY` with filters applied: the list came back empty because of them, so the panel's way
 * out is "Clear filters" rather than somewhere else to look. Data too, like `EMPTY` — the story
 * seeds the filters and the emptied list together.
 */
export const EMPTY_FILTERED = 'Empty · filtered'

/**
 * The view still waiting on its data: the drawer's Suspense fallback, the chrome a view keeps
 * while it loads. Every view reaches it, so it sits beside "render normally" on every story.
 */
const LOADING = 'Loading'

export type StoryFallbackArg =
  StoryErrorKey | typeof NO_ERROR | typeof EMPTY | typeof EMPTY_FILTERED | typeof LOADING

/**
 * Suspends for good, so the drawer's loading chrome stays on screen. Only from an update after
 * mount: `SeedPath` reaches its path through a router navigation, which React renders as a
 * transition, and a transition that suspends keeps the screen it had — blank — rather than
 * showing the fallback.
 */
const NEVER = new Promise<never>(() => {})

function Suspender() {
  const [suspended, setSuspended] = useState(false)

  useEffect(() => setSuspended(true), [])

  if (suspended) throw NEVER

  return null
}

/**
 * The failures EVERY data-reading view can reach, because they come from the FETCH rather than the
 * route: a dropped connection, a 5xx, a rejected API key, and the catch-all. A view adds its own
 * not-found flavours (and `Empty`, where it has one) on top — the ones its ROUTES and its DATA can
 * produce, which is the only part that differs.
 */
const FETCH_ERRORS = ['Offline', 'Server', 'Config', 'Unknown'] as const

/**
 * The `error` argType for a view story, as a SECOND axis beside its examples — so any fallback can
 * be seen against any example, rather than the two sharing one control and making most
 * combinations unreachable (issue #89).
 *
 * Pass what this view can reach that the others cannot: its not-found flavour(s), and `EMPTY` if
 * its list can come back empty. This appends the fetch failures every view shares, so a view whose
 * routes cannot 404 and whose body is a single panel passes only what applies. It is a `select`,
 * not a radio: seven options in a radio column push the Example control off the panel.
 */
export const stateControl = (
  ...viewFallbacks: (StoryErrorKey | typeof EMPTY | typeof EMPTY_FILTERED)[]
) => ({
  name: 'Fallback',
  options: [NO_ERROR, LOADING, ...viewFallbacks, ...FETCH_ERRORS] as StoryFallbackArg[],
  control: { type: 'select' as const },
  defaultValue: NO_ERROR as StoryFallbackArg,
})

export type ViewStoryProps = Omit<ViewHarnessProps, 'seedKey'> & {
  /** The example's key — folded into the harness's seedKey with the state. */
  example: string
  /** The selected fallback state, or `NO_ERROR` / `EMPTY` / `EMPTY_FILTERED` to render the view. */
  state?: StoryFallbackArg
}

/**
 * `ViewHarness` with the fallback axis folded in: renders `children` normally, or throws the
 * selected fixture inside the drawer's boundary. `EMPTY` renders `children` too — nothing throws to
 * produce an empty list, so the story seeds it, since which key to empty and what "empty" means for
 * that view is the story's own knowledge.
 *
 * Both axes go into `seedKey`, so switching either remounts with a freshly seeded client — without
 * that, `EMPTY` would never re-seed. **`path` is what makes the failure fit the example**: the
 * recovery ladder walks the URL's ancestry, so a story passing its example's own canonical path
 * gets the rung a real viewer would, with no per-fallback stub anywhere.
 */
export function ViewStory({ example, state = NO_ERROR, children, ...harness }: ViewStoryProps) {
  const thrown =
    state === NO_ERROR || state === EMPTY || state === EMPTY_FILTERED || state === LOADING
      ? undefined
      : STORY_ERRORS[state]

  return (
    <ViewHarness {...harness} seedKey={`${example}·${state}`}>
      {state === LOADING ? <Suspender /> : thrown ? <Thrower error={thrown} /> : children}
    </ViewHarness>
  )
}

/** Each control's value, or its default until the decorator has added it. */
function useViewControls() {
  const { control } = useLadleContext().globalState

  return {
    inline: (control.form?.value ?? VIEW_CONTROLS.form.defaultValue) === 'Inline',
    map: (control.map?.value ?? VIEW_CONTROLS.map.defaultValue) === true,
    host: (control.host?.value ?? VIEW_CONTROLS.host.defaultValue) as HostBackground,
  }
}

export function ViewHarness({ seedKey, seed, mode, path, children }: ViewHarnessProps) {
  const controls = useViewControls()
  // A token-less environment gets the map-less arm: a canvas that cannot load tiles
  // previews nothing and fills the console with Mapbox errors.
  const withMap = controls.map && Boolean(import.meta.env.VITE_MAPBOX_ACCESSTOKEN)
  // A map-less atlas is always inline, as `App` renders it: there is no map to expand.
  const inline = controls.inline || !withMap

  const client = useMemo(() => {
    const c = new QueryClient({
      defaultOptions: { queries: { staleTime: Infinity, gcTime: Infinity, retry: false } },
    })

    // Seeds the feed, the wholesale region tree, the host-client record and an approximate location
    // (so the nearby prompt renders) for every view, into an ISOLATED client — staleTime and gcTime
    // Infinity, no retry — so every read resolves from cache and no story pings the absent backend.
    // The region tree is global because anything filter-adjacent reads it; `seed` layers the rest.
    c.setQueryData(geojsonQuery(activeLocale()).queryKey, mockGeojson)
    c.setQueryData(regionsQuery(activeLocale()).queryKey, mockRegionNodes)
    c.setQueryData(clientQuery(atlasAuth.apiKey).queryKey, mockClient)
    useApproxLocation.setState({ location: mockApproxLocation })
    seed?.(c)

    return c
    // eslint-disable-next-line react-hooks/exhaustive-deps -- re-seeds only when the case changes: `seed` is a fresh closure each render
  }, [seedKey])

  // Keyed on the case, so switching it remounts the view, which re-frames the map, while the
  // map itself stays. DrawerStack's nesting: the slots sit outside the boundary, since
  // DrawerErrorFallback and DrawerLoading render a DrawerBody and need the drawer context.
  const view = (
    <Suspense key={seedKey} fallback={<DrawerLoading />}>
      <ErrorBoundary FallbackComponent={DrawerErrorFallback}>{children}</ErrorBoundary>
    </Suspense>
  )

  return (
    <QueryClientProvider client={client}>
      <WidgetModeContext.Provider
        // Inline is an embed, so not standalone: "Expand map" is a button, not a new tab.
        value={{ standalone: !inline, hasMap: withMap, linkable: true, ...mode }}
      >
        {/* A live drawer control, so the chrome the fallbacks render is exercisable,
            rather than inert: `backTo` decides whether they show Back at
            all, and without a provider every story would preview the root's control
            set (issue #89). `dismiss` is a no-op — a story has nowhere to dismiss to. */}
        <DrawerControlContext.Provider value={storyDrawerControl(path)}>
          <MapProviders inline={inline}>
            <SeedPath path={path ?? '/'}>
              {inline ? (
                <InlineForm host={controls.host}>{view}</InlineForm>
              ) : (
                <ExpandedForm path={path ?? '/'}>{view}</ExpandedForm>
              )}
            </SeedPath>
          </MapProviders>
        </DrawerControlContext.Provider>
      </WidgetModeContext.Provider>
    </QueryClientProvider>
  )
}

/**
 * The inline embed's page around one view: its heading, and the real `InlineColumns` with the map
 * box beside the view, or the one column a map-less embed has. The view renders in the `inline`
 * drawer slots, measured as `DrawerStack`'s inline arm measures its column, so its title gives way
 * to the heading where it names a place. "Expand map" is inert here; the Form control is the way.
 */
function InlineForm({ host, children }: { host: HostBackground; children: ReactNode }) {
  const [column, setColumn] = useState<HTMLDivElement | null>(null)
  const isWide = useIsWide(column)
  const [box, setBox] = useState<HTMLDivElement | null>(null)
  const inlineBox = useInlineBox(box)

  return (
    // The host's page, padding its own content, around the box `InlineLayout` draws.
    <div className="min-h-screen w-full p-6" style={HOST_BACKGROUNDS[host]}>
      <div ref={setBox} className={inlineBox.className} style={inlineBox.style}>
        <InlineColumns
          heading={
            <div className="px-gutter">
              <PlaceHeading />
            </div>
          }
          map={(corner) => (
            <MapLayer inBox action={<ExpandButton />} addClass={false} controls={corner} />
          )}
        >
          <WidgetWidthContext.Provider value={isWide}>
            <div ref={setColumn} data-sy-view-box className="flex flex-col">
              <DrawerSlotsProvider mode="inline">{children}</DrawerSlotsProvider>
            </div>
          </WidgetWidthContext.Provider>
        </InlineColumns>
      </div>
    </div>
  )
}

/**
 * The expanded map's frame around one view: the canvas filling it, and the real `DrawerStack` over
 * it at the story's path, so the sheet drags, snaps and pins as the app's does, and Back and the
 * view's links navigate for real. The frame takes the containing block with `contain: layout`, as
 * the expanded dialog does, so the fixed canvas and sheet fill it rather than the window.
 */
function ExpandedForm({ path, children }: { path: string; children: ReactNode }) {
  // Published as the widget's frame, as the dialog is, so the stack measures this frame's width
  // and portals its sheet into it.
  const { node: frame, adopt } = usePublishedNode<HTMLDivElement>(setFrame)

  return (
    <div ref={adopt} className="relative h-screen overflow-clip [contain:layout]" data-sy-frame="">
      {frame && <MapLayer />}
      {frame && <DrawerStack view={{ path, node: children }} />}
    </div>
  )
}

/** A class as `getEvent` reads it over the stories' region tree, its state and country named. */
export const placedEvent = (event: Event): Event => ({
  ...event,
  ancestry: event.region
    ? placeAncestry(indexRegions(mockRegionNodes), event.region.id)
    : undefined,
})
