/**
 * The two repairs the geocoder's own DOM needs, in one observer (#236, #432). Both reach the same
 * subtree for the same reason — the node is in ours, so our code can fix it with no `patches/`
 * entry of its own — and both have to run again whenever the geocoder rewrites its children.
 *
 * ⚠ **Patching a bundled dependency is the last resort, and the four in `patches/` are not a
 * licence to reach for another.** Each of those fixes behaviour our own code cannot reach; these
 * two have a seam, and a patch pins an exact version a bump forces to be re-derived.
 *
 * ⚠ `patches/@mapbox__search-js-web@1.6.0.patch` covers the telemetry timer alone (#487); the three
 * `activeElement` comparisons `docs/rules/mapbox.md` records are open rather than settled.
 */

/** The library's own id suffix (`ARIA_DESCRIPTION_ID`), seeded per geocoder instance. */
const DESCRIPTION_ID = '--search-listbox__description'

const REGION = `[id$="${DESCRIPTION_ID}"]`

/** A geocoder input that has no `aria-expanded` yet — the only one this module writes to. */
const UNSEEDED = 'input[role="combobox"]:not([aria-expanded])'

/**
 * The geocoder looks its live region up with `document.body.querySelector`, which a shadow root
 * hides from it: `createAriaLiveElement` inserts the region beside its own `<input>`, inside our
 * root. The read is guarded, so the failure is silent — every count, every "no results" and the
 * selected-suggestion message stop reaching a screen reader, and nothing throws.
 */
function hoist(scope: HTMLElement): Element | null {
  const region = scope.querySelector(REGION)?.closest('[aria-live]')

  // `closest` walks past `scope` to the root, so a library version that stopped wrapping
  // its description would match one of OUR ancestors instead — and moving that to the
  // host's body would take a chunk of the widget with it, teardown deleting it after.
  if (!region || region === scope || !scope.contains(region)) return null

  // Moved to where the library looks for it. A live region works anywhere in the document, and
  // this one carries its own inline styles, so it travels intact. Its price is accepted: a
  // `querySelector` on every keystroke, and a permanent node in the host's `<body>` (the fifth
  // `docs/embedding.md` exception).
  document.body.append(region)

  return region
}

/**
 * The input claims `role="combobox"` and starts without `aria-expanded`. ARIA makes the attribute
 * required on the role, and the cost is not the axe violation: a screen reader meeting a combobox
 * that does not say whether it is expanded is never told that suggestions appeared under the field,
 * which is the one thing the role exists to announce.
 */
function seedExpanded(scope: HTMLElement): void {
  // ⚠ **`@mapbox/search-js-web@1.6.0` maintains the value itself, and this module must not.** Read
  // off the installed bundle: `hideResults()` writes `"false"` and the show path `"true"`, but
  // neither before the first of them, so the gap is the INITIAL state alone. A second writer would
  // overwrite a correct `"false"` as soon as anything else inside the wrapper mutated.
  for (const input of scope.querySelectorAll(UNSEEDED)) {
    // `false`, because a field that has only just rendered has nothing under it.
    input.setAttribute('aria-expanded', 'false')
  }
}

/**
 * Applies both repairs to the geocoder in `scope`, now and on every later mutation of it, and runs
 * `onChange` after them. Returns the teardown.
 *
 * Every region this has moved is removed on teardown, not just the last: each geocoder seeds its
 * own id, so one left behind would never be read again. ⚠ A geocoder that remounts *inside* a
 * living `MapSearch` therefore leaves its predecessor in the host's body until `MapSearch`
 * itself unmounts — hidden and empty, but there.
 */
export function repairGeocoderDom(scope: HTMLElement, onChange?: () => void): () => void {
  const hoisted = new Set<Element>()
  const repair = () => {
    const region = hoist(scope)

    if (region) hoisted.add(region)

    seedExpanded(scope)
    onChange?.()
  }

  repair()

  // ⚠ An observer, not a read after mount: the geocoder's nodes appear when the custom element
  // connects, which is not ordered against this component's effects, and they reappear if the
  // geocoder remounts.
  const observer = new MutationObserver(repair)

  // ⚠ Children, never attributes. `seedExpanded` writes an attribute itself, and an attribute
  // observer would see that write and run again, for ever.
  observer.observe(scope, { childList: true, subtree: true })

  return () => {
    observer.disconnect()
    hoisted.forEach((region) => region.remove())
  }
}
