/**
 * Whether an event can have moved the bottom sheet's top edge, and so should re-arm the
 * `--sy-sheet-top` mirror loop.
 *
 * ⚠ **`event.target` stopped answering this the moment the widget gained a shadow root
 * (#236).** The pointer listener sits on the host's `document`, which sees everything from
 * inside the root retargeted to `<sahaj-atlas>` — the sheet's own *ancestor*. So
 * `sheet.contains(target)` is false for the very drag that moves the sheet, the
 * loop stays parked after `IDLE_FRAMES` of stillness, and the sticky Register bar and
 * `FallbackRegion`'s max-height keep a stale offset until something resizes the window.
 * The composed path carries the real nodes, so it is what the tests below ask.
 *
 * `resize` has no Node target and must still wake the loop, which is why the pointer gate
 * is the target's TYPE rather than its position in the path.
 */
export function wakesSheetLoop(event: Event | undefined, sheet: HTMLElement | null): boolean {
  if (!event) return true

  const path = event.composedPath?.() ?? []

  // Only the sheet's OWN transition moves the top edge — vaul animates that element.
  // Every `transition-colors` hover on a button inside it would otherwise re-arm 30
  // frames of layout reads for a colour change.
  if (event.type === 'transitionrun') return path[0] === sheet

  if (event.target instanceof Node && sheet) return path.includes(sheet)

  return true
}

/**
 * Arms `wake` for the three ways the sheet's top edge moves: a drag (vaul writes the transform per
 * pointer event, with no transition), a snap animation, and a viewport resize. `inside` is any
 * node in the tree the sheet renders in. Returns the teardown.
 *
 * ⚠ **A browser dispatches `transitionrun` uncomposed, so it never leaves the shadow root**, and
 * a listener on the host's document never hears it. A snap started from outside the sheet — a pin
 * tapped on the map — then moves the sheet while the loop stays parked, and the class keeps the
 * old stop's peek (an empty panel under "Show more") or its Register-bar offset (the bar over the
 * class's actions).
 */
export function listenForSheetMoves(inside: Node, wake: (event?: Event) => void): () => void {
  // The widget's shadow root when embedded, the document when standalone.
  const root = inside.getRootNode()

  document.addEventListener('pointerdown', wake, true)
  window.addEventListener('resize', wake)
  root.addEventListener('transitionrun', wake, true)

  return () => {
    document.removeEventListener('pointerdown', wake, true)
    window.removeEventListener('resize', wake)
    root.removeEventListener('transitionrun', wake, true)
  }
}
