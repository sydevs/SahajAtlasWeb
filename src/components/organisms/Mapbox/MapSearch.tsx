import React, { Component, type ReactNode } from 'react'
import { Geocoder } from '@mapbox/search-js-react'
import clsx from 'clsx'
import { type GeocodingResponse, GeocodingFeature, type LngLatLike } from '@mapbox/search-js-core'
import { useLocation, useSearchParams } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { repairGeocoderDom } from './geocoder-dom'
import { controlTheme, inlineControlTheme } from './themes'

import { RESULTS_BAND } from '@/components/atoms/Drawer'
import { clientQuery } from '@/config/api'
import { useBrowsedCountry } from '@/config/store'
import atlasAuth from '@/config/api/auth'
import { useLocale } from '@/hooks/use-locale'
import { useMapbox } from '@/hooks/use-mapbox'
import { buildingStreetAddress, buildingSuggestions, isBuildingFeature } from '@/lib/geocode'
import {
  type ReleasedScope,
  SEARCH_COUNTRY_PARAM,
  isoCountryCode,
  searchCountryScope,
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
   * Ask Mapbox for a result that may be stored. Its terms allow keeping an id
   * only when the lookup that produced it carried this, and such lookups bill
   * separately — so only a mount whose answer is submitted to SahajCloud sets it.
   */
  permanent?: boolean
  /**
   * Also offer buildings a visitor would name the venue by — "Vancouver Central Library" — which
   * Geocoding v6 has none of at any `types`. They come from the Search Box API, whose answers may
   * not be stored, so picking one looks the address up again permanently and submits only that
   * (`docs/rules/mapbox.md`). Set it on a mount that asks for a street address, and no other.
   */
  buildings?: boolean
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

// Long enough to span a typing pause, short enough to answer a finished query promptly.
const NOT_FOUND_SETTLE_MS = 300

/**
 * The geocoder custom element, as far as this file reaches into it. `componentOptions` is the
 * element's own documented hook for suggestions of ours beside its API's — it merges them into
 * the one listbox, so they keep its keyboard navigation, its Escape and its inline look — and
 * `@mapbox/search-js-react` forwards no prop for it, which is why it is set on the element.
 */
type GeocoderElement = Element & {
  componentOptions?: {
    customSearch?: (text: string) => Promise<GeocodingFeature[]>
    flyTo?: boolean
  }
}

const geocoderElement = (field: HTMLElement | null) =>
  field?.querySelector<GeocoderElement>('mapbox-geocoder') ?? null

/**
 * Keeps the geocoder from flying a bound map to the picked feature, for this pick alone.
 *
 * A building suggestion carries no coordinates — only the pick's own lookup learns where it is —
 * so the element's `flyTo` would carry the camera to null island. The element reads that option
 * synchronously, just after the `retrieve` event this is called from, and a microtask cannot run
 * until that work is done: so the restore below lands after the flight it skipped, and an
 * ordinary address pick still flies.
 */
const suppressFly = (node: GeocoderElement | null) => {
  if (!node) return

  const options = node.componentOptions ?? {}

  node.componentOptions = { ...options, flyTo: false }
  queueMicrotask(() => {
    node.componentOptions = options
  })
}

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
  permanent,
  buildings,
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
  // client comes from the bootstrap's cache; the field never fetches it.
  const browsed = useBrowsedCountry((s) => s.code)
  const { data: client } = useQuery({ ...clientQuery(atlasAuth.apiKey), enabled: false })
  const home = client?.region && typeof client.region === 'object' ? client.region : null
  const country =
    isoCountryCode(pathname.split('/')[1]) ??
    isoCountryCode(searchParams.get(SEARCH_COUNTRY_PARAM)) ??
    browsed ??
    isoCountryCode(home?.webPath?.split('/').filter(Boolean)[0])
  const [released, setReleased] = React.useState<ReleasedScope>()
  const scope = searchCountryScope(country, value, released)
  const [foundNothing, setFoundNothing] = React.useState(false)
  // Declared only once typing has settled on that answer: each keystroke's response would
  // otherwise toggle it on and off under the field.
  const [settledNothing, setSettledNothing] = React.useState(false)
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
  // A picked building whose street address Geocoding does not know. Nothing is picked then, so
  // the field stays, and this says why under it.
  const [noStreetAddress, setNoStreetAddress] = React.useState(false)
  // The options a building search needs, read fresh by a callback the element keeps.
  const search = React.useRef({ locale, country, proximity })

  search.current = { locale, country, proximity }

  // Search Box bills per session, so one token covers every keystroke from a focus to the pick
  // that ends it. Minted on the first search rather than on focus: a visitor who never types
  // starts no session.
  const session = React.useRef<string | undefined>(undefined)
  // Which building lookup is the live one, so a quick second pick cannot be answered by the
  // first's slower reply.
  const pick = React.useRef(0)

  const offerBuildings = React.useCallback(async (text: string) => {
    session.current ??= crypto.randomUUID()

    return buildingSuggestions(text, { ...search.current, sessionToken: session.current })
  }, [])

  // The element is the library's, so its `componentOptions` is set here rather than through a
  // prop the React wrapper does not carry. The boundary's plain-input fallback has no element,
  // and then this is simply not wired.
  React.useEffect(() => {
    const node = geocoderElement(field.current)

    if (!buildings || !node) return undefined

    node.componentOptions = { customSearch: offerBuildings }

    return () => {
      node.componentOptions = {}
    }
  }, [buildings, offerBuildings])

  const retrieve = (feature: GeocodingFeature) => {
    if (!isBuildingFeature(feature)) return onSelect(feature)

    suppressFly(geocoderElement(field.current))
    // The pick ends the billable session; the next search opens a new one.
    session.current = undefined
    setNoStreetAddress(false)

    const ticket = (pick.current += 1)
    const { locale: language, country: within } = search.current

    void buildingStreetAddress(feature, { locale: language, country: within }).then((address) => {
      if (ticket !== pick.current) return
      if (address) onSelect(address)
      else setNoStreetAddress(true)
    })
  }

  React.useEffect(() => {
    if (!foundNothing) return setSettledNothing(false)

    const timer = setTimeout(() => setSettledNothing(true), NOT_FOUND_SETTLE_MS)

    return () => clearTimeout(timer)
  }, [foundNothing])

  React.useEffect(() => {
    const node = field.current

    if (!node) return undefined

    return repairGeocoderDom(node)
  }, [])

  // A native listener: the key lands on the geocoder's own input, and a handler on this wrapper
  // would make it a static element with a key interaction.
  React.useEffect(() => {
    const node = field.current
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      setDismissed(true)
      setNoStreetAddress(false)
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

  const onSuggest = (response: GeocodingResponse) => {
    const none = response.features.length === 0

    if (none && scope) {
      setReleased({ country: scope, query: value })
      setFoundNothing(false)
      // The geocoder searches on input, so wait for it to take the wider options, then repeat the
      // query.
      requestAnimationFrame(() => {
        field.current?.querySelector('input')?.dispatchEvent(new Event('input', { bubbles: true }))
      })

      return
    }

    setFoundNothing(none)
  }

  // ⚠ While it shows, `data-sy-search-open` tells the add-a-class panel that Escape is this
  // field's first (`DrawerStack`), as `aria-expanded` does for Mapbox's own list.
  const nothing = settledNothing && !dismissed && value.trim() !== ''
  // The building answer outranks the not-found line: it answers a pick, which is later and more
  // specific than "nothing matches what you typed".
  const answer = noStreetAddress
    ? t('common.errors.no_street_address')
    : nothing
      ? t('common.errors.not_found_region')
      : null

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
        setNoStreetAddress(false)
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
        {/* @ts-expect-error: @mapbox/search-js-react's `Geocoder` is typed against its own React types, so TS rejects it as a JSX component. */}
        <Geocoder
          accessToken={import.meta.env.VITE_MAPBOX_ACCESSTOKEN}
          map={mapbox?.getMap()}
          options={{
            // Follows a locale switch: this object is rebuilt every render, and the React wrapper
            // re-applies `options` to the element whenever it changes.
            language: locale,
            // `country` is left out rather than undefined: the geocoder serializes what it's
            // given. ⚠ A spread's keys escape the excess-property check, so a misspelled one
            // here is not caught by the compiler.
            ...(scope ? { country: scope } : {}),
            ...(permanent ? { permanent } : {}),
            proximity: proximity ?? searchBias(mapbox?.getZoom(), mapbox?.getCenter()),
            types: types ?? PLACE_TYPES,
          }}
          placeholder={fieldLabel}
          theme={THEMES[inline ? 'inline' : 'floating'][isInvalid ? 'invalid' : 'valid']}
          value={value}
          onChange={(text: string) => {
            onChange(text)
            setDismissed(false)
            // Pending until this text's own answer arrives.
            setFoundNothing(false)
            setNoStreetAddress(false)
          }}
          onRetrieve={retrieve}
          onSuggest={onSuggest}
        />
      </GeocoderBoundary>
      {/* Without this a place that doesn't exist left the list as it was, with no answer at all.
          It is drawn as the suggestion list is (`.Results` in themes.ts): its border, corner and
          row padding, 1px inside the field and 9px under it, over the panel with the list's
          shadow, or in the page under an inline field. The region stays mounted, so a screen
          reader announces the text when it arrives. */}
      <p
        className={clsx(
          'mx-px rounded-lg border border-gray-7 bg-background p-[14px] text-sm leading-[1.2] text-gray-12 empty:hidden',
          inline
            ? 'mt-[9px]'
            : 'absolute inset-x-0 top-[calc(100%+9px)] z-10 shadow-[0_0_0_1px_hsl(var(--background)),0_8px_24px_rgb(0_0_0/0.16)]',
        )}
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
