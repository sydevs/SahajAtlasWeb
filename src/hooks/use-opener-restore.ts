import { useCallback, useEffect, useRef } from 'react'

import { deepActiveElement } from '@/lib/active-element'
import { widgetOverlayContainer } from '@/lib/overlay'

/**
 * Who a dialog gives focus back to when it closes (#432). **Radix restores focus to a
 * `Dialog.Trigger`, and neither of this app's dialogs has one** — every opener sits in another
 * subtree — so closing dropped a keyboard viewer on the HOST page's `<body>`. `FocusScope` does
 * hold the right node (#236's patch reads it across the shadow boundary), but `DialogContent`
 * focuses the absent trigger after the caller's handler, so that record is unreachable.
 *
 * ⚠ **Three properties are load-bearing, each for a measured failure, and they are why this is one
 * hook rather than a shape copied per dialog**: the opener is recorded while CLOSED, the listener
 * is scoped to the widget's root and never `document`, and the panel itself is never recorded.
 *
 * @param open Whether the dialog is open. The recorder runs only while it is not.
 */
export function useOpenerRestore<T extends HTMLElement = HTMLElement>(
  open: boolean,
): {
  /** A ref callback for the dialog's own panel, so the recorder can tell it from the opener. */
  adoptContent: (node: T | null) => void
  /**
   * Pass as `onCloseAutoFocus`. It stands down when there is nowhere to send focus.
   *
   * ⚠ An opener that UNMOUNTS is the one case the recorder cannot see: the inline embed's
   * "Show map" goes as the page scrolls back to the map strip, so the expanded map falls back to
   * the page heading when this stands down (`ExpandedDialog`).
   */
  restoreFocus: (event: Event) => void
} {
  const opener = useRef<HTMLElement | null>(null)
  const content = useRef<HTMLElement | null>(null)
  const opened = useRef(false)

  // ⚠ A ref callback that KEEPS the last panel rather than an ordinary ref, because React clears
  // an ordinary one on unmount — and that is exactly the moment the recorder below needs it, with
  // the × that closed the dialog still focused and still inside the root. A detached panel still
  // contains its own descendants, which is all the test needs.
  const adoptContent = useCallback((node: T | null) => {
    if (node) content.current = node
  }, [])

  // ⚠ Recorded while the dialog is CLOSED: by the time an effect could run on open, Radix has moved
  // focus inside, a child's effects running before its parent's. Reading focus during the dialog's
  // own render is worse still — React repeats a render freely, and the repeat reads it after the
  // trap has moved it, which made a first attempt pass one run in three.
  useEffect(() => {
    const root = widgetOverlayContainer()

    if (open) {
      opened.current = true

      return
    }

    if (!root) return

    const remember = () => {
      const active = deepActiveElement() as HTMLElement | null

      if (!active || !root.contains(active) || content.current?.contains(active)) return

      opener.current = active
    }

    // ⚠ The immediate read is for the FIRST pass only. This effect also re-runs as the dialog
    // CLOSES, when what has focus is the × on its way out; recording that makes the restore
    // focus a node that is gone by then, which lands on `<body>` — the outcome this hook
    // exists to prevent. It reached that state about one run in six before this guard.
    if (!opened.current) remember()

    // ⚠ Scoped to the widget's root, never `document`: Safari and Firefox on macOS focus no
    // `<button>` on click, so the opening control fires no `focusin` at all, and a document-wide
    // listener would leave this pointing at whatever the HOST page had focused — a search box, a
    // login field — which closing would then focus, scrolling their page.
    root.addEventListener('focusin', remember)

    return () => root.removeEventListener('focusin', remember)
  }, [open])

  // ⚠ `preventDefault()` only where there is somewhere to send focus: unconditionally it would also
  // suppress Radix's own restore, and `opener` is legitimately empty on two real paths — a dialog
  // open on its first render, and the Safari/Firefox click above. ⚠ A caller with a better answer
  // passes `onCloseAutoFocus`, which `ModalContent` runs first, so the two chain, never duplicate.
  const restoreFocus = (event: Event) => {
    const root = widgetOverlayContainer()
    const opening = opener.current

    if (!opening || !root?.contains(opening)) return

    event.preventDefault()
    opening.focus()
  }

  return { adoptContent, restoreFocus }
}
