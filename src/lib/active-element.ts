/**
 * The focused element, found through shadow roots (#236).
 *
 * ⚠ **`document.activeElement` returns the shadow HOST — `<sahaj-atlas>` — for anything
 * focused inside.** Both of this app's return-focus captures read it, so closing a surface
 * would otherwise put a keyboard user somewhere in the host's page.
 *
 * ⚠ **Not every `activeElement` read wants this.** `FallbackRegion` asks the opposite —
 * "has the HOST page got focus somewhere?" — where resolving through the boundary would
 * make a widget that already holds focus look unfocused, and steal focus back.
 *
 * `focus-lock` carries this walk verbatim and does not export it (`src/components/AGENTS.md`).
 */
export function deepActiveElement(): Element | null {
  if (typeof document === 'undefined') return null

  let active = document.activeElement

  while (active?.shadowRoot?.activeElement) {
    active = active.shadowRoot.activeElement
  }

  return active
}
