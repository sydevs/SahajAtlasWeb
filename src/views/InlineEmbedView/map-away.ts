import { useEffect, useState } from 'react'

// Past any page: each observer's root runs on this far beyond one edge of the screen.
const FAR = '100000px'

/**
 * Whether the inline map has scrolled up out of view while the list's foot (`end`) is still below
 * the screen: what "Show map" waits for. The host's header covers the top `headerTop` px, so a map
 * under it counts as gone. Both at once leave more than a screen of list between them, so it never
 * shows on a list that ends within a screen of its map, which is a flick away. Off while `enabled`
 * is false.
 */
export function useMapScrolledAway(
  map: HTMLElement | null,
  end: HTMLElement | null,
  headerTop: number,
  enabled: boolean,
) {
  const [away, setAway] = useState(false)

  useEffect(() => {
    if (!enabled || !map || !end || typeof IntersectionObserver === 'undefined') {
      setAway(false)

      return
    }
    // Each box is held against one line, its root running on past the other edge, so it reports
    // the moment it crosses that line, from either side: a map below the screen has not gone, and
    // a scroll that jumps the whole strip at once still crosses the line.
    const state = { gone: false, below: false }
    const watch = (target: Element, rootMargin: string, read: (shown: boolean) => void) => {
      const observer = new IntersectionObserver(
        ([entry]) => {
          read(entry.isIntersecting)
          setAway(state.gone && state.below)
        },
        { root: target.ownerDocument, rootMargin },
      )

      observer.observe(target)

      return observer
    }
    const observers = [
      watch(map, `-${Math.round(headerTop)}px 0px ${FAR} 0px`, (shown) => (state.gone = !shown)),
      watch(end, `${FAR} 0px 0px 0px`, (shown) => (state.below = !shown)),
    ]

    return () => observers.forEach((observer) => observer.disconnect())
  }, [map, end, headerTop, enabled])

  return away
}
