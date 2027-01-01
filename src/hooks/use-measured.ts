import { useLayoutEffect, useState } from 'react'

/**
 * A value measured off an element, kept current: `initial` while there is no element. Read in a
 * layout effect, so the first paint already has it, and again whenever the element resizes or
 * its own window does — the window the element's document names, which is the frame's where a
 * component library renders a story into one. A `read` answering `undefined` cannot tell just now,
 * and the last answer stands.
 *
 * ⚠ `read` and `initial` are dependencies, so both must be stable: a reader declared beside the
 * hook that calls this, never an arrow in a render body, which would re-observe every render.
 */
export function useMeasured<T>(
  element: HTMLElement | null,
  read: (element: HTMLElement) => T,
  initial: T,
): T {
  const [value, setValue] = useState(initial)

  useLayoutEffect(() => {
    if (!element) return setValue(initial)
    const measure = () => {
      const next = read(element)

      if (next !== undefined) setValue(next)
    }
    const win = element.ownerDocument.defaultView ?? window

    measure()
    win.addEventListener('resize', measure)
    const observer = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(measure)

    observer?.observe(element)

    return () => {
      win.removeEventListener('resize', measure)
      observer?.disconnect()
    }
  }, [element, read, initial])

  return value
}

const heightOf = (element: HTMLElement) => Math.round(element.getBoundingClientRect().height)

/** An element's height, kept current: 0 while it is absent or not laid out (`display: none`). */
export function useElementHeight(element: HTMLElement | null): number {
  return useMeasured(element, heightOf, 0)
}
