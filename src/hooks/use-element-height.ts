import { useLayoutEffect, useState } from 'react'

/**
 * An element's height, kept current: 0 while it is absent or not laid out (`display: none`). Read
 * in a layout effect, so the first paint already has it.
 */
export function useElementHeight(element: HTMLElement | null): number {
  const [height, setHeight] = useState(0)

  useLayoutEffect(() => {
    if (!element) return setHeight(0)
    const read = () => setHeight(Math.round(element.getBoundingClientRect().height))

    read()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(read)

    observer.observe(element)

    return () => observer.disconnect()
  }, [element])

  return height
}
