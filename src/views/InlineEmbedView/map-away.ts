import { useEffect, useState } from 'react'

/**
 * Whether the inline map has scrolled out of view above the list while the list's foot (`end`)
 * is still below the screen: what "Show map" waits for. The host's header covers the top
 * `headerTop` px, so a map under it counts as gone. The button goes once the foot comes on
 * screen, and never shows on a list that ends within a screen of its map, which is a flick away.
 * A screen means the part the header leaves, as it does for the observer. Off while `enabled` is
 * false.
 */
export function useMapScrolledAway(
  map: HTMLElement | null,
  list: HTMLElement | null,
  end: HTMLElement | null,
  headerTop: number,
  enabled: boolean,
) {
  const [away, setAway] = useState(false)

  useEffect(() => {
    if (!enabled || !map || !list || !end || typeof IntersectionObserver === 'undefined') {
      setAway(false)

      return
    }
    const seen = new Map<Element, boolean>()
    const update = (entries: IntersectionObserverEntry[]) => {
      for (const entry of entries) seen.set(entry.target, entry.isIntersecting)
      // Measured on each report, since the list grows as it loads. A distance between two of our
      // own boxes, so it reads the same wherever the page is scrolled. The screen it is measured
      // against is the one the observer reports on — the host's header takes the rest.
      const long =
        end.getBoundingClientRect().top - map.getBoundingClientRect().bottom >
        window.innerHeight - headerTop

      setAway(long && seen.get(map) === false && seen.get(list) === true && seen.get(end) === false)
    }
    const observer = new IntersectionObserver(update, {
      rootMargin: `-${Math.round(headerTop)}px 0px 0px 0px`,
    })

    observer.observe(map)
    observer.observe(list)
    observer.observe(end)

    return () => observer.disconnect()
  }, [map, list, end, headerTop, enabled])

  return away
}
