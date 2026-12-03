import { canScroll } from './sheet-touch'

import { WIDGET_SCOPE_CLASS } from '@/lib/scope'

/** The nearest scroll container inside the widget, or none. */
function scrollParent(element: HTMLElement): HTMLElement | null {
  for (let node = element.parentElement; node; node = node.parentElement) {
    if (node.classList.contains(WIDGET_SCOPE_CLASS)) return null
    if (canScroll(node)) return node
  }

  return null
}

/**
 * Scrolls `element`'s scroll container — never the page around the widget, which
 * `scrollIntoView` would move too — so the element shows: its top at the container's top
 * (`start`), or just far enough to show its end (`end`), keeping its top in view if it is taller
 * than the container. `gap` keeps that edge off the container's own edge.
 */
export function reveal(
  element: HTMLElement,
  { edge = 'end', smooth, gap = 0 }: { edge?: 'start' | 'end'; smooth: boolean; gap?: number },
) {
  const container = scrollParent(element)

  if (!container) return

  const box = element.getBoundingClientRect()
  const view = container.getBoundingClientRect()
  const top = box.top - view.top - gap
  const below = box.bottom - view.bottom + gap

  if (edge === 'end' && below <= 0) return
  container.scrollBy({
    top: edge === 'start' ? top : Math.min(below, top),
    behavior: smooth ? 'smooth' : 'auto',
  })
}
