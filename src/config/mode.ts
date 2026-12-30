import { createContext, useContext } from 'react'

// `useShareUrl` reads `useHrefFor` (`config/routing.tsx`), not `linkable` (#154): it resolves the
// EVENT's route rather than whatever drawer the sharer stood in, and `createHref` returns an
// absolute host-origin URL, which fixed the middle-click 404 of #92 and #142. The residue: in
// memory mode an in-widget href still resolves against the host origin.

// The runtime axes the widget renders under. See issue #30.
// `useShareUrl` does NOT read `standalone`: whether a host's route URL outranks the canonical is
// `canonicalViable`, what the loader measured (`config/embed.ts`).
//
// Live preview, issue #40, is NOT an axis: it is boot session-state, only ever in the standalone
// build's iframe, held in the `config/live-preview/protocol.ts` singleton and read directly where
// needed. ⚠ Keep it off this type — an axis here is a prop every entry passes, and `Widget.tsx`
// would then be passing one, the shape of the mistake `Widget.standalone.test.ts` prevents.
export type WidgetMode = {
  /**
   * The standalone SPA build (BrowserRouter, `main.tsx`) versus the embedded `<sahaj-atlas>`
   * element, which uses query routing; canonical and `og:url` tags appear only here. NOT every
   * crawler directive gates on it — `noindex` (issue #106) ships by construction from `index.html`
   * and from `public/_headers`, neither of which ever governs a host page's document.
   */
  standalone: boolean
  /**
   * Whether a Mapbox canvas renders, true by default. `map=false` omits the whole map subtree and
   * makes the `MapController` a no-op.
   */
  hasMap: boolean
  /**
   * Whether the route on screen can be handed to somebody else: true for the standalone build and
   * for embedded query or path routing, false in memory mode, TRUE by default. `mountDecision`
   * (`lib/shape/routing.ts`) makes the call ONCE at mount and `Widget.tsx` passes it down; nothing
   * may re-derive it from `window.location`, which is how the two drift (issue #115).
   */
  linkable: boolean
}

/**
 * Where the atlas opens, decided once by the entry. One value, so the form that cannot exist —
 * map-first with no map — cannot be asked for.
 *
 * - `inline`: in the host's own page, with the map one button away. Every embed and framed page.
 * - `no-map`: a `map=false` embed. Always inline: the map-first form has nothing to put first.
 * - `expanded`: the map-first interface, which the standalone page opened directly shows.
 */
export type Surface = 'inline' | 'expanded' | 'no-map'

/** The surface an entry's two own answers add up to: is it in a host's page, and may it draw a map? */
export const surfaceOf = (inHostPage: boolean, map: boolean): Surface =>
  !map ? 'no-map' : inHostPage ? 'inline' : 'expanded'

/**
 * This is what a subtree with no provider above it renders as: the embedded widget, with a map, whose route is in the URL.
 * Every axis defaults to the behavior that predates it.
 * So adding an axis cannot change how anything already rendered.
 */
export const DEFAULT_WIDGET_MODE: WidgetMode = { standalone: false, hasMap: true, linkable: true }

export const WidgetModeContext = createContext<WidgetMode>(DEFAULT_WIDGET_MODE)

export const useWidgetMode = () => useContext(WidgetModeContext)
