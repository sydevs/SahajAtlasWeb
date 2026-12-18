import { useEffect, useState } from 'react'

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
    // A report says a box left the screen, not which way, so each one reads where both boxes are:
    // a map below the screen has not been reached yet, and the list grows as it loads.
    const update = () =>
      setAway(
        map.getBoundingClientRect().bottom <= headerTop &&
          end.getBoundingClientRect().top >= window.innerHeight,
      )
    const observer = new IntersectionObserver(update, {
      rootMargin: `-${Math.round(headerTop)}px 0px 0px 0px`,
    })

    observer.observe(map)
    observer.observe(end)

    return () => observer.disconnect()
  }, [map, end, headerTop, enabled])

  return away
}
