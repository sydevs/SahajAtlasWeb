import type { GeocodingFeature } from '@mapbox/search-js-core'

/**
 * ⚠ `handleSuggest` is the listbox element's own method, the one the geocoder renders every answer
 * through (read off `@mapbox/search-js-web@1.6.0`), and called inside the `suggest` event it
 * replaces the element's rows before a frame paints. `customSearch` cannot do this job: its rows
 * always come first, and it is never shown the answer it would have to remove duplicates from.
 */
type Listbox = HTMLElement & { handleSuggest?: (rows: GeocodingFeature[] | null) => void }

/** On the band itself, valued `top` or `mid` by whether it heads the list. `themes.ts` skins it. */
export const BAND = 'data-sy-band'

/** On the row holding the band; `themes.ts` wraps such a row so the band takes its own line. */
export const BANDED = 'data-sy-banded'

const listboxIn = (scope: HTMLElement | null) =>
  scope?.querySelector<Listbox>('mapbox-search-listbox') ?? null

/** Puts these rows in the list, in this order, in place of the ones the element drew. */
export function showRows(scope: HTMLElement | null, rows: GeocodingFeature[]) {
  listboxIn(scope)?.handleSuggest?.(rows)
}

/**
 * Heads the row at `index` with `text`, drawn as a band across the list that is not a row of its
 * own: pressing it picks nothing, and a screen reader hears it from the field's status line
 * instead. Hovering it highlights the row it heads, as the rest of that row does. No index takes
 * any band away.
 */
export function headRow(scope: HTMLElement | null, index?: number, text?: string) {
  const listbox = listboxIn(scope)

  if (!listbox) return
  // ⚠ The listbox refills the rows it already drew, so a band left in one would head the next
  // answer's row there.
  listbox.querySelectorAll(`[${BAND}]`).forEach((band) => band.remove())
  listbox.querySelectorAll(`[${BANDED}]`).forEach((row) => row.removeAttribute(BANDED))

  const row = index === undefined ? undefined : listbox.querySelectorAll('[role="option"]')[index]

  if (!row || !text) return

  const band = document.createElement('div')

  // The skin is `themes.ts`'s, beside the row's own: the band reaches past the row's padding to
  // the list's edges, which only the geocoder's `--padding` knows.
  band.setAttribute(BAND, index ? 'mid' : 'top')
  band.setAttribute('aria-hidden', 'true')
  band.textContent = text
  // Pressing it must neither blur the field nor reach the row's own click, which picks it.
  band.addEventListener('mousedown', (event) => event.preventDefault())
  band.addEventListener('click', (event) => event.stopPropagation())
  // ⚠ A node inside a row, never a child of the list: the listbox takes the list's nth child for
  // its nth row, so a node of ours there would be filled, and clicked, as a row.
  row.setAttribute(BANDED, '')
  row.prepend(band)
}
