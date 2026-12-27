import { useCallback, useState } from 'react'

/**
 * This publishes this component's element to a module singleton that render bodies read, and tells
 * the caller when it may render its children. Three singletons need exactly this: the widget's
 * FRAME (`setFrame`), the box the fixed layer resolves against, taken by `InlineEmbedView`'s
 * expanded dialog (#161, #169), the THEME ROOT (`setThemeRoot`), and the overlay LAYER
 * (`publishLayer`) inside it, where every portal lands when no frame is live. Never hand-copy it — copies have drifted twice, and `Widget.theme-root.test.tsx` pins it.
 *
 * ⚠ **The node is STATE, not a ref, it is published from the callback ref, and the children wait
 * for it.** A callback ref publishes during the layout phase and the re-render flushes before
 * paint, so the render BODIES reading `overlayContainer()` never see the unpublished state.
 *
 * @param publish A stable module function that stores the node, or `null` on release.
 * @returns `node` (render `{node && children}`) and `adopt`, for the element's `ref`.
 */
export function usePublishedNode<T extends HTMLElement>(
  publish: (element: T | null) => void,
): {
  node: T | null
  adopt: (element: T | null) => void
} {
  // A node published in any child's EFFECT arrives after that child's first render, and a parent's
  // ref attaches only after its children's layout effects run, so reading a ref there is later
  // still. The callback ref below is the earliest publication there is.
  const [node, setNode] = useState<T | null>(null)
  // Release needs no effect: React invokes a callback ref with `null` on unmount, and ref detach
  // runs ahead of passive-effect cleanup, so `publish(null)` is always the release — an unmount
  // effect beside it could only clear a singleton that by then belongs to somebody else. `adopt`
  // stays stable as long as `publish` does, or every render would release and re-adopt.
  const adopt = useCallback(
    (element: T | null) => {
      publish(element)
      setNode(element)
    },
    [publish],
  )

  return { node, adopt }
}
