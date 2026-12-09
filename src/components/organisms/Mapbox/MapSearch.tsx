import type { Bounds, SearchArea } from '@/types'

import React, { Component, type ReactNode } from 'react'
import { Geocoder } from '@mapbox/search-js-react'
import clsx from 'clsx'
import { type GeocodingResponse, GeocodingFeature, type LngLatLike } from '@mapbox/search-js-core'
import { useLocation, useSearchParams } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { repairGeocoderDom } from './geocoder-dom'
import { headRow, showRows } from './geocoder-list'
import { controlTheme, inlineControlTheme } from './themes'

import { RESULTS_BAND } from '@/components/atoms/Drawer'
import { clientQuery, regionsQuery } from '@/config/api'
import { type GeocodeScope, answeredQuery } from '@/lib/geocode'
import { useBrowsedCountry } from '@/config/store'
import atlasAuth from '@/config/api/auth'
import { useLocale } from '@/hooks/use-locale'
import { useMapbox } from '@/hooks/use-mapbox'
import {
  type ReleasedScope,
  SEARCH_COUNTRY_PARAM,
  countryCodeOf,
  countryOfPath,
  isoCountryCode,
  placeScopeKey,
} from '@/lib/shape'

export interface MapSearchProps {
  /** Called with the geocoded place the user picked from the suggestions. */
  onSelect: (value: GeocodingFeature) => void
  /** The field's text. Its owner decides where that lives — a form draft, or `?q`. */
  value: string
  onChange: (text: string) => void
  /**
   * This is the accessible name and placeholder. It defaults to "Enter your
   * city or postcode", which names what to type; an error body passes its own words.
   */
  label?: string
  /**
   * Restricts suggestions to these Geocoding feature types, comma-separated — `place` for an
   * online class's city, `address` for a venue (#147). `PLACE_TYPES` when omitted.
   */
  types?: string
  /**
   * Biases suggestions toward this point rather than the map's centre or the visitor's own area —
   * the region an add-a-class flow opened from, which a map-less embed has no camera to say.
   */
  proximity?: { lng: number; lat: number }
  /**
   * Narrows the suggestions to a place page's own box (`searchAreaOf`). A query that finds two
   * rows or fewer there also searches the world, and the list heads what it found elsewhere with
   * where it is from.
   */
  within?: SearchArea | null
  /**
   * Ask Mapbox for a result that may be stored. Its terms allow keeping an id
   * only when the lookup that produced it carried this, and such lookups bill
   * separately — so only a mount whose answer is submitted to SahajCloud sets it.
   */
  permanent?: boolean
  /**
   * Suggestions of the caller's own, merged into the geocoder's one list so they keep its
   * keyboard navigation, its Escape and its inline look. The venue field offers buildings this
   * way, which Geocoding has none of (`use-building-search.ts`).
   *
   * ⚠ It is handed the language and country the field's OWN suggestions are scoped to, and must
   * use them: the two halves share one list, so a caller searching the world would rank a
   * foreign row above the addresses beside it.
   *
   * ⚠ It must never reject, and must settle promptly: the element awaits it before it renders
   * any suggestion, its own included. Wiring it also stops the element flying a bound map on a
   * pick — `componentOptions` below owns why.
   */
  suggest?: (text: string, scope: GeocodeScope) => Promise<GeocodingFeature[]>
  /**
   * A line of the caller's own under the field, in place of the not-found one. It answers
   * something later and more specific than "nothing matches what you typed" — a pick the caller
   * could not complete — so it takes precedence while it is set, and shares the field's blur and
   * Escape dismissal through `onNoteDismiss`.
   */
  note?: string | null
  onNoteDismiss?: () => void
  /**
   * The suggestions and the not-found line open in the page under the field, pushing what follows
   * down, rather than floating over it: a form field, inside a panel's scrolling body.
   */
  inline?: boolean
  /** Draws the field's border in the danger colour, as `fieldChrome` does an invalid input's. */
  isInvalid?: boolean
  /**
   * Offered in the suggestions' place while the field has focus and nothing typed in it: the
   * search's own way to the visitor's surroundings, before they have a place to type.
   */
  whenEmpty?: ReactNode
}

// The geocoder is a custom element from @mapbox/search-js-web. It fails to
// mount where its element definition is not in the current document's
// registry. This happens most notably inside an iframe that never received
// the definition (Ladle's width and preview frames), where its mount effect
// throws "node.bindMap is not a function." It can also happen under a
// restrictive host CSP. Rather than let that failure crash the whole widget
// through the nearest error boundary, this boundary contains it and renders
// a plain text field instead. In production — same-document registry, valid
// token — the real geocoder always mounts, so this never triggers.
class GeocoderBoundary extends Component<
  { fallback: ReactNode; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}

// Places a visitor would name, not bare streets or house numbers. A street name matches hundreds of
// towns, so "Hampstead" offered four streets near Manchester above the London district.
const PLACE_TYPES = 'country,region,postcode,district,place,locality,neighborhood'

// A place answering this few rows may not hold what was meant: "Venezia" typed on Toscana's page
// found one street-level place near Bologna. So the world is searched too, its rows listed after.
const FEW_IN_PLACE = 2

// How long a short answer waits for the typing to stop before the world is searched. Each widen
// is a second billed request, and the prefixes of a word come back short one after another:
// "Germany" typed on Toscana at 120ms a key sent 10 requests widening at once, against 7 before.
const WIDEN_AFTER_MS = 250

// What the band in the list reads, and what a screen reader hears in its place.
const bandKey = (afterRows: boolean) =>
  afterRows ? ('search.chrome.outside_place' as const) : ('search.chrome.not_in_place' as const)
const spokenKey = (afterRows: boolean) =>
  afterRows ? ('search.a11y.outside_place' as const) : ('search.chrome.not_in_place' as const)

// Below this zoom the map shows a continent or more, so its centre says nothing about the visitor.
const LOCAL_BIAS_MIN_ZOOM = 3

// Which place the geocoder ranks results near: the map's centre once it has settled on a country or
// closer. At world level, or with no map, the visitor's own area, which Mapbox reads from the
// request it already receives.
const searchBias = (zoom: number | undefined, center: LngLatLike | undefined) =>
  zoom !== undefined && zoom >= LOCAL_BIAS_MIN_ZOOM && center ? center : 'ip'

// The geocoder draws its own border, so an invalid field takes `fieldChrome`'s danger border on
// the field alone: the `border` variable would draw it round the suggestion list too.
const invalid = (theme: typeof controlTheme) => ({
  ...theme,
  cssText: `${theme.cssText} .Geocoder { border-color: var(--color-danger-7); }`,
})
// Built once: the geocoder rewrites its styles whenever its theme object changes identity.
const THEMES = {
  floating: { valid: controlTheme, invalid: invalid(controlTheme) },
  inline: { valid: inlineControlTheme, invalid: invalid(inlineControlTheme) },
}

/**
 * Where the field's answer line stands. `rows` means the geocoder's list has rows on screen, which
 * it keeps while the next keystroke's search runs, so the line stays out of its way.
 */
type Lookup = 'searching' | 'rows' | 'nothing'

/**
 * The geocoder field. It renders the text it is given and reports what was picked. Where that text
 * lives is its owner's question — `SearchField` follows `?q`, the add-a-class Where step keeps it
 * beside the draft.
 */
export function MapSearch({
  onSelect,
  value,
  onChange,
  label,
  types,
  proximity,
  within,
  permanent,
  suggest,
  note,
  onNoteDismiss,
  inline,
  isInvalid,
  whenEmpty,
}: MapSearchProps) {
  const [searchParams] = useSearchParams()
  const { pathname } = useLocation()
  const { mapbox } = useMapbox()
  const { locale } = useLocale()
  const { t } = useTranslation()
  const fieldLabel = label ?? t('search.chrome.placeholder')
  // Search stays in one country: the one on screen, else the searched place's (`?cc`), else the
  // last country page shown, else the one a client's home region sits in. Mapbox's ranking alone
  // puts Hampstead, Quebec above Hampstead, London even when told it is near the UK, and it offers
  // no way to prefer a country short of this filter. A search that finds nothing in that country
  // looks everywhere instead, by itself, so a visitor on the UK page can still find Prague. The
  // client and the region tree come from the bootstrap's cache; the field never fetches either.
  const browsed = useBrowsedCountry((s) => s.code)
  const { data: client } = useQuery({ ...clientQuery(atlasAuth.apiKey), enabled: false })
  const { data: regions } = useQuery({ ...regionsQuery(), enabled: false })
  const home = client?.region && typeof client.region === 'object' ? client.region : null
  const country =
    countryCodeOf(countryOfPath(pathname, regions)) ??
    isoCountryCode(searchParams.get(SEARCH_COUNTRY_PARAM)) ??
    browsed ??
    countryCodeOf(countryOfPath(home?.webPath, regions))
  // The query that came back short in this place, with the rows it found there: those are listed
  // above the world's. A ref, read as each search starts, ahead of any render.
  const released = React.useRef<ReleasedScope & { rows: GeocodingFeature[] }>(undefined)
  // The widen a short answer asked for, still waiting out the typing. The next search cancels it.
  const widening = React.useRef<ReturnType<typeof setTimeout>>(undefined)
  /**
   * The release has to carry the query that earned it. An unkeyed release holds for the field's
   * whole life, and Mapbox ranks Hampstead, Quebec above Hampstead, London once no country is
   * given — so one typo would undo the scope for every later search in that field.
   */
  const releasedFor = (query: string) => {
    const held = released.current

    return held?.query === query && held.scope === placeScopeKey(country, within) ? held : undefined
  }
  // Where this query looks: the page's area and its country, else the country being looked at —
  // and the whole world once that query has been released. An area widens straight to the world.
  const scopeFor = (text: string): { country?: string; bbox?: Bounds } =>
    releasedFor(text) ? {} : { country, bbox: within?.bounds }
  // The band heading the world's rows, which the status line also says for a screen reader.
  const [elsewhere, setElsewhere] = React.useState<string>()
  // "Searching…" holds the line's place while a search runs, so typing on after an empty answer
  // swaps its words rather than taking the line away and putting it back under the field.
  const [lookup, setLookup] = React.useState<Lookup>()
  // Leaving the field or pressing Escape puts the not-found answer away, as Mapbox does its list.
  // Focus or typing brings it back while the text still finds nothing.
  const [dismissed, setDismissed] = React.useState(false)
  const field = React.useRef<HTMLDivElement>(null)
  // Focus anywhere in the field, its offer included, so Tab can reach the offer. Escape puts the
  // offer away until the next focus: it covers what sits under the field.
  const [focused, setFocused] = React.useState(false)
  const [escaped, setEscaped] = React.useState(false)
  const offer = React.useRef<HTMLDivElement>(null)
  const offerShown = whenEmpty !== undefined && focused && !escaped && !value.trim()
  // Whether the caller's own suggestions put rows in the list. The geocoder's response is then not
  // the whole of it, so "we couldn't find that place" would be wrong under the rows on screen.
  // A ref, because the element awaits `merge` before it fires the `suggest` event that reads it.
  const alsoOffered = React.useRef(false)
  // Held in refs so neither the element's wiring nor the mount-only Escape listener below
  // depends on the caller memoising its callbacks.
  const alsoSuggest = React.useRef(suggest)
  const dismissNote = React.useRef(onNoteDismiss)
  const searchScope = React.useRef<(text: string) => GeocodeScope>(() => ({}))

  alsoSuggest.current = suggest
  dismissNote.current = onNoteDismiss
  searchScope.current = (text) => ({ locale, country: scopeFor(text).country })

  const merge = React.useCallback(async (text: string) => {
    const features = (await alsoSuggest.current?.(text, searchScope.current(text))) ?? []

    alsoOffered.current = features.length > 0

    return features
  }, [])

  // ⚠ Through the wrapper's `componentOptions` prop, never written onto the element: the wrapper
  // re-applies the prop whenever it re-renders with a new `ref.current`, which it does right after
  // mount, and an element-side write was wiped by it (`{}` when the prop is absent).
  // ⚠ `flyTo: false` because a caller's row need not carry coordinates — a Search Box building
  // carries none — and on a pick the element would fly a bound map to null island.
  // Memoised on whether a caller offers any: a new object makes the wrapper re-apply it.
  const componentOptions = React.useMemo(
    () => (suggest ? { customSearch: merge, flyTo: false } : undefined),
    [!suggest, merge], // eslint-disable-line react-hooks/exhaustive-deps -- only whether a caller offers any, never which function: `merge` reads the latest off a ref.
  )

  // Keeps the `options` the element holds in step with the camera, which nothing else re-renders
  // this field for; a search reads the camera afresh through `interceptSearch`.
  const [, cameraStopped] = React.useReducer((stops: number) => stops + 1, 0)

  React.useEffect(() => {
    const map = mapbox?.getMap()

    map?.on('moveend', cameraStopped)

    return () => {
      map?.off('moveend', cameraStopped)
    }
  }, [mapbox])

  React.useEffect(() => {
    const node = field.current

    if (!node) return undefined

    return repairGeocoderDom(node)
  }, [])

  React.useEffect(() => () => clearTimeout(widening.current), [])

  // A native listener: the key lands on the geocoder's own input, and a handler on this wrapper
  // would make it a static element with a key interaction.
  React.useEffect(() => {
    const node = field.current
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      setDismissed(true)
      dismissNote.current?.()
      setEscaped(true)
    }

    node?.addEventListener('keydown', onKey)

    return () => node?.removeEventListener('keydown', onKey)
  }, [])

  // Pressing the offer must not blur the field first, or the offer goes before its click.
  React.useEffect(() => {
    const box = offer.current
    const keepFocus = (event: MouseEvent) => event.preventDefault()

    box?.addEventListener('mousedown', keepFocus)

    return () => box?.removeEventListener('mousedown', keepFocus)
  }, [offerShown])

  // The suggestion list opens under the field and runs to the end of the band hosting it, past
  // any control after the field (the start page's Filters) but never past the band. Measured,
  // because the field need not start the band: SearchView's Back comes first.
  React.useLayoutEffect(() => {
    const node = field.current

    if (!node || typeof ResizeObserver === 'undefined') return undefined

    const band = node.closest<HTMLElement>(`.${RESULTS_BAND}`)
    const size = () => {
      const own = node.getBoundingClientRect()
      let width = own.width

      if (band) {
        const box = band.getBoundingClientRect()
        const style = getComputedStyle(band)

        width =
          style.direction === 'rtl'
            ? own.right - box.left - parseFloat(style.paddingLeft)
            : box.right - parseFloat(style.paddingRight) - own.left
      }
      // The list sits 1px inside the field's border on each side.
      node.style.setProperty('--sy-results-w', `${width - 2}px`)
    }
    const observer = new ResizeObserver(size)

    observer.observe(node)
    if (band) observer.observe(band)

    return () => observer.disconnect()
  }, [])

  const optionsFor = (text: string) => {
    const at = scopeFor(text)

    return {
      // Follows a locale switch: this object is rebuilt every render, and the React wrapper
      // re-applies `options` to the element whenever it changes.
      language: locale,
      // `country` is left out rather than undefined: the geocoder serializes what it's
      // given. ⚠ A spread's keys escape the excess-property check, so a misspelled one
      // here is not caught by the compiler.
      ...(at.country ? { country: at.country } : {}),
      ...(at.bbox ? { bbox: at.bbox } : {}),
      ...(permanent ? { permanent } : {}),
      proximity: proximity ?? searchBias(mapbox?.getZoom(), mapbox?.getCenter()),
      types: types ?? PLACE_TYPES,
    }
  }
  // ⚠ The scope is set on the element as each search starts: it calls this just before it reads
  // its options. The wrapper writes `options` only after the render a keystroke causes, by which
  // time the element has searched with the last render's, so a query typed on after a widened one
  // searched the world, and no band said so.
  const interceptSearch = (text: string) => {
    // This search is the keystroke that cancels a widen still waiting.
    clearTimeout(widening.current)

    const element = field.current?.querySelector<HTMLElement & { options: object }>(
      'mapbox-geocoder',
    )

    if (element) element.options = optionsFor(text)

    return text
  }

  const onSuggest = (response: GeocodingResponse) => {
    const found = response.features
    // Read off the answer's own request: it can land after the next keystroke.
    const asked = answeredQuery(response)
    const none = found.length === 0 && !alsoOffered.current
    // ⚠ Never on a mount listing rows of its own: re-listing the answer would drop them.
    const few = !!within && !suggest && found.length <= FEW_IN_PLACE
    const key = asked?.bounded ? placeScopeKey(country, within) : undefined

    // A query released already is never released again, whatever its request carried.
    if (asked && key && (none || few) && !releasedFor(asked.query)) {
      setElsewhere(undefined)
      headRow(field.current)
      // The place's rows stay on screen while the world is searched.
      if (found.length) setLookup('rows')

      const widen = () => {
        const input = field.current?.querySelector('input')

        // The field has moved on, so this widen is not the one its text is waiting for.
        if (input?.value !== asked.query) return

        released.current = { scope: key, query: asked.query, rows: found }
        // The same query again, which `interceptSearch` now sends to the world. Re-fired on the
        // field rather than through the ref's `search(text)`, which writes the text it is given.
        input.dispatchEvent(new Event('input', { bubbles: true }))
      }

      // ⚠ Two answers to one search arm two widens a moment apart, and the second fires before
      // the first's re-fired search can cancel it: the session debounces, the timers do not.
      clearTimeout(widening.current)
      // An answer with rows in it waits out the typing first: the prefixes of a word come back
      // short one after another, and each widen is a second billed request. An empty one does
      // not — nothing is on screen, and the visitor is waiting on whatever the world holds.
      if (none) widen()
      else widening.current = setTimeout(widen, WIDEN_AFTER_MS)

      return
    }

    const wide = !!asked && !asked.bounded
    const kept = (wide && releasedFor(asked.query)?.rows) || []
    const ids = new Set(kept.map((row) => row.id))
    const added = found.filter((row) => !ids.has(row.id))
    const heads = wide && !!within && added.length > 0
    // The band is short, and `aria-hidden`: "Outside Genova" alone names no rows. So the status
    // line says it as a sentence instead. The not-found wording is already one.
    const words = !heads ? undefined : t(bandKey(!!kept.length), { place: within.name })
    const spoken = !heads ? undefined : t(spokenKey(!!kept.length), { place: within.name })

    if (kept.length) showRows(field.current, [...kept, ...added])
    headRow(field.current, kept.length, words)
    setElsewhere(spoken)
    setLookup(none && !kept.length ? 'nothing' : 'rows')
  }

  // ⚠ While it shows, `data-sy-search-open` tells the add-a-class panel that Escape is this
  // field's first (`DrawerStack`), as `aria-expanded` does for Mapbox's own list.
  const lookupLine =
    dismissed || !value.trim()
      ? null
      : lookup === 'searching'
        ? t('search.chrome.searching')
        : lookup === 'nothing'
          ? t('errors.page.not_found_region')
          : lookup === 'rows'
            ? (elsewhere ?? null)
            : null
  // The caller's note outranks it: that answers a pick, which is later and more specific than
  // "nothing matches what you typed".
  const answer = note ?? lookupLine
  // The band in the list shows these words, so here they are for a screen reader alone.
  const heardOnly = !note && lookup === 'rows'

  return (
    // The Geocoder permanently reserves ~40px of right padding for its
    // "action" slot. The only thing that ever occupies it is the Clear (×)
    // button, which Mapbox itself hides (`display: none`) while the field is
    // empty. This returns that space to the placeholder whenever the field
    // is empty. `:placeholder-shown` stops matching the moment the user
    // types and the × appears, so the text never runs under it. (The
    // generated `mbx…--Input` class carries a per-build hash, so this
    // targets the element, not the class.)
    //
    // The geocoder's own input takes the same `field-size` floor `fieldChrome` carries
    // (#322), reached from out here because that input inherits its size from a container
    // `themes.ts` sizes with `unit` — the control's whole spacing scale, which also
    // drives the suggestion list and its `padding: 1em`.
    <div
      ref={field}
      // ⚠ The min-height is the 44px tap floor reaching the geocoder's OWN input (#432), the
      // same way `field-size` reaches it: that element is the library's, so a class cannot be
      // put on it, and an `<input>` renders no `::after` for `touch-target` to use. Its 20px
      // clear × can, so it takes the tap area and the focus outline, found by the suffix the
      // library seeds its class names with.
      // ⚠ Literal px, never a spacing step: the geocoder declares its own `--spacing` (0.75em),
      // which every step inside it multiplies, so `min-h-11` drew a 132px field on touch.
      className="relative [&_[class$='--ClearBtn']]:touch-target [&_[class$='--ClearBtn']]:relative [&_[class$='--ClearBtn']]:focus-ring [&_input]:field-size [&_input]:pointer-coarse:min-h-[44px] [&_input:placeholder-shown]:!pe-[12px]"
      data-sy-search-open={!!answer || undefined}
      onBlur={(event) => {
        if (event.currentTarget.contains(event.relatedTarget as Node | null)) return
        setDismissed(true)
        onNoteDismiss?.()
        setFocused(false)
      }}
      onFocus={() => {
        setDismissed(false)
        setFocused(true)
        setEscaped(false)
      }}
    >
      <GeocoderBoundary
        fallback={
          <input
            aria-label={fieldLabel}
            className="w-full rounded-lg border border-divider bg-gray-2 px-3 py-2 field-size text-foreground placeholder:text-gray-11"
            placeholder={fieldLabel}
            type="search"
            value={value}
            onChange={(event) => onChange(event.target.value)}
          />
        }
      >
        {/* No `map`: bound to one, the element flies the camera itself on a pick, ahead of the
            framing the pick navigates to, and rewrites `proximity` by its own zoom rule on every
            camera stop. The camera is `MapController`'s, and the bias is `searchBias`'s. */}
        <Geocoder
          accessToken={import.meta.env.VITE_MAPBOX_ACCESSTOKEN}
          componentOptions={componentOptions}
          interceptSearch={interceptSearch}
          options={optionsFor(value)}
          placeholder={fieldLabel}
          theme={THEMES[inline ? 'inline' : 'floating'][isInvalid ? 'invalid' : 'valid']}
          value={value}
          onChange={(text: string) => {
            onChange(text)
            setDismissed(false)
            setElsewhere(undefined)
            // Rows on screen stay until this text's own answer replaces them.
            setLookup((was) => (!text.trim() ? undefined : was === 'rows' ? was : 'searching'))
            onNoteDismiss?.()
          }}
          onRetrieve={onSelect}
          onSuggest={onSuggest}
          onSuggestError={() => setLookup(undefined)}
        />
      </GeocoderBoundary>
      {/* Without this a place that doesn't exist left the list as it was, with no answer at all.
          It is drawn as the suggestion list is (`.Results` in themes.ts): its border, corner and
          row padding, 1px inside the field and 9px under it, over the panel with the list's
          shadow, or in the page under an inline field. The region stays mounted, so a screen
          reader announces the text when it arrives. */}
      <p
        className={
          heardOnly
            ? 'sr-only'
            : clsx(
                'mx-px rounded-lg border border-gray-7 bg-background p-[14px] text-sm leading-[1.2] text-gray-12 empty:hidden',
                inline
                  ? 'mt-[9px]'
                  : 'absolute inset-x-0 top-[calc(100%+9px)] z-10 shadow-[0_0_0_1px_hsl(var(--background)),0_8px_24px_rgb(0_0_0/0.16)]',
              )
        }
        role="status"
      >
        {answer}
      </p>
      {offerShown && (
        <div
          ref={offer}
          className="absolute inset-x-0 top-[calc(100%+10px)] z-10 overflow-clip rounded-lg bg-background shadow-[0_0_0_1px_hsl(var(--background)),0_8px_24px_rgb(0_0_0/0.16)]"
        >
          {whenEmpty}
        </div>
      )}
    </div>
  )
}
