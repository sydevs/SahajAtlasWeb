import { useLayoutEffect, useMemo, useState } from 'react'

import { useBrandPalette } from '@/config/theme/brand-palette'
import { cssRgb, over, type Rgba, toRgba } from '@/config/theme/host-color'
import { hostRamps } from '@/config/theme/host-ramps'
import { nearOwnBackground } from '@/config/theme/palette'
import { useTheme } from '@/hooks/use-theme'

/**
 * The widget's colour ramps rebuilt on `surface`, the host's page colour behind the inline box, as
 * properties for the box's style; `undefined` where the widget paints its own background.
 */
export function useHostRamps(surface: string | undefined): Record<string, string> | undefined {
  const { theme } = useTheme()
  const palette = useBrandPalette()

  return useMemo(
    () => (surface ? hostRamps(surface, palette, theme) : undefined),
    [surface, palette, theme],
  )
}

// What the host's page paints behind the inline box. Kept apart from `host-page.ts`, whose reads
// are about the host's layout, not its colours; the colour maths itself is `theme/host-color.ts`,
// where colord lives. ⚠ Every read is guarded, as every host-DOM read is.

/** The element's parent, stepping out of a shadow root to its host. */
const parentAcross = (element: Element): Element | null => {
  if (element.parentElement) return element.parentElement
  const root = element.getRootNode()

  return root instanceof ShadowRoot ? root.host : null
}

function ancestors(element: Element): Element[] {
  const found: Element[] = []

  for (let at = parentAcross(element); at; at = parentAcross(at)) found.push(at)

  return found
}

/**
 * What the page paints under `element`, topmost first, from its shadow host down: its
 * ancestors, and the layers beside them a site builder paints its backgrounds in, which no ancestor
 * walk reaches (Wix's `<wix-bg-image>`). `null` while its top is off screen. A layer that takes no
 * pointer events is not in the stack.
 */
function layersUnder(element: Element): Element[] | null {
  const root = element.getRootNode()
  const outer = root instanceof ShadowRoot ? root.host : element
  const { left, right, top } = element.getBoundingClientRect()
  // Empty where the point is off screen.
  const stack = outer.ownerDocument.elementsFromPoint((left + right) / 2, Math.max(top, 0) + 2)
  const at = stack.indexOf(outer)

  // ⚠ Never the element's own background, which is what the answer paints.
  return at < 0 ? null : stack.slice(outer === element ? at + 1 : at)
}

// A backdrop painted by an element of its own, rather than as a background.
const MEDIA = 'img, video, canvas'

/**
 * The colour the page shows behind `element`: what is painted under it, laid over the next, down
 * to the first opaque one, or over white, a canvas's default. `null` where it cannot be known: an
 * image or a gradient behind the widget has no one colour to read on.
 */
function backgroundBehind(
  element: Element,
  paint: () => CanvasRenderingContext2D | null,
): Rgba | null {
  const layers: Rgba[] = []

  for (const at of layersUnder(element) ?? ancestors(element)) {
    const style = getComputedStyle(at)

    if (style.backgroundImage !== 'none' || at.matches(MEDIA)) return null
    const layer = toRgba(style.backgroundColor, paint)

    if (!layer) return null
    if (layer[3] === 0) continue
    layers.push(layer)
    if (layer[3] === 1) break
  }

  return layers.reduceRight<Rgba>((under, layer) => over(layer, under), [255, 255, 255, 1])
}

/**
 * The host's background behind the inline box, where it is a gentle step from the widget's own
 * white or black (`nearOwnBackground`): the colour for what must cover the rows scrolling under it
 * to paint in, and the colour `useHostRamps` rebuilds the ramps on.
 * `undefined` anywhere else, or where it cannot be read, and the widget takes its own background.
 *
 * Read again when the widget's theme changes (white becomes black), when the host restyles any
 * element the widget sits in (a class or style on it, as a site's own dark mode does on its root),
 * and when the operating system's colour scheme flips (a host's own `prefers-color-scheme` rules).
 */
export function useHostSurface(box: HTMLElement | null): string | undefined {
  const { theme } = useTheme()
  const [surface, setSurface] = useState<string | undefined>()

  useLayoutEffect(() => {
    if (!box) return setSurface(undefined)

    const doc = box.ownerDocument
    const win = doc.defaultView ?? window
    let canvas: CanvasRenderingContext2D | null | undefined
    const paint = () =>
      (canvas ??= doc.createElement('canvas').getContext('2d', { willReadFrequently: true }))
    const read = () => {
      try {
        const behind = backgroundBehind(box, paint)

        setSurface(behind && nearOwnBackground(cssRgb(behind), theme) ? cssRgb(behind) : undefined)
      } catch {
        setSurface(undefined)
      }
    }

    read()

    let frame = 0
    const reread = () => {
      if (!frame) frame = win.requestAnimationFrame(() => ((frame = 0), read()))
    }
    const observer = new win.MutationObserver(reread)
    // Read again once the box's top is on screen: off it, only its ancestors could be read.
    const sighted =
      typeof win.IntersectionObserver === 'undefined'
        ? undefined
        : new win.IntersectionObserver(
            (entries) => {
              if (entries.some((entry) => entry.isIntersecting)) reread()
            },
            { rootMargin: '0px 0px -8px 0px' },
          )

    sighted?.observe(box)

    // Every ancestor, out through the shadow root: a site's dark mode restyles its root, and a
    // section or a page builder repaints the element the widget sits in.
    for (const at of ancestors(box))
      observer.observe(at, { attributeFilter: ['class', 'style', 'data-theme'] })
    const scheme = win.matchMedia?.('(prefers-color-scheme: dark)')

    scheme?.addEventListener('change', reread)

    return () => {
      win.cancelAnimationFrame(frame)
      observer.disconnect()
      sighted?.disconnect()
      scheme?.removeEventListener('change', reread)
    }
  }, [box, theme])

  return surface
}
