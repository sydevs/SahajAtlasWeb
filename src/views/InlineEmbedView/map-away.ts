import { useEffect, useState } from 'react'

/**
 * Whether the inline map has scrolled out of view above the list while the list is still on
 * screen: what "Show map" waits for. The host's header covers the top `headerTop` px, so a map
 * under it counts as gone. Off while `enabled` is false.
 */
export function useMapScrolledAway(
  map: HTMLElement | null,
  list: HTMLElement | null,
  headerTop: number,
  enabled: boolean,
) {
  const [away, setAway] = useState(false)

  useEffect(() => {
    if (!enabled || !map || !list || typeof IntersectionObserver === 'undefined') {
      setAway(false)

      return
    }
    const seen = new Map<Element, boolean>()
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) seen.set(entry.target, entry.isIntersecting)
        setAway(seen.get(map) === false && seen.get(list) === true)
      },
      { rootMargin: `-${Math.round(headerTop)}px 0px 0px 0px` },
    )

    observer.observe(map)
    observer.observe(list)

    return () => observer.disconnect()
  }, [map, list, headerTop, enabled])

  return away
}
