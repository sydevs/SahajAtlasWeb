import { useLayoutEffect, useMemo, useState } from 'react'

import { useBrandPalette } from '@/config/theme/brand-palette'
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

/**
 * Whether the inline widget can show the host's page through: what the page paints behind it,
 * and whether that is a gentle step from the widget's own white or black. Kept apart from `host-page.ts`, whose reads are
 * about the host's layout, not its colours. ⚠ Every read is guarded, as every host-DOM read is.
 */

type Rgba = [number, number, number, number]

// A computed colour in sRGB, as `getComputedStyle` writes one: `rgb(1, 2, 3)`, `rgba(1, 2, 3, 0.5)`
// or the space-separated form.
const RGB = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:\s*[,/]\s*([\d.]+)(%?))?\s*\)$/

/**
 * Any CSS colour the browser resolves, as sRGB channels (0–255) and an alpha (0–1). The common
 * `rgb()` is parsed; anything else (`oklch()`, `color()`) is painted onto a canvas made only then,
 * which costs the page's first 2D context.
 */
function toRgba(color: string, paint: () => CanvasRenderingContext2D | null): Rgba | null {
  const rgb = RGB.exec(color)

  if (rgb) {
    const alpha = rgb[4] === undefined ? 1 : Number(rgb[4]) / (rgb[5] ? 100 : 1)

    return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3]), alpha]
  }

  const canvas = paint()

  if (!canvas) return null
  canvas.clearRect(0, 0, 1, 1)
  canvas.fillStyle = '#000'
  canvas.fillStyle = color
  canvas.fillRect(0, 0, 1, 1)
  const [r, g, b, a] = canvas.getImageData(0, 0, 1, 1).data

  return [r, g, b, a / 255]
}

/** `top` laid over `bottom`, as the page paints a translucent background over what is behind it. */
const over = (top: Rgba, bottom: Rgba): Rgba => {
  const mix = (i: number) => Math.round(top[i] * top[3] + bottom[i] * (1 - top[3]))

  return [mix(0), mix(1), mix(2), 1]
}

const css = ([r, g, b]: Rgba) => `rgb(${r} ${g} ${b})`

/** The element's parent, stepping out of a shadow root to its host. */
const parentAcross = (element: Element): Element | null => {
  if (element.parentElement) return element.parentElement
  const root = element.getRootNode()

  return root instanceof ShadowRoot ? root.host : null
}

/**
 * The colour the page shows behind `element`: every ancestor's background, out through the shadow
 * root to the host's page, laid over the next, down to the first opaque one, or over white, a
 * canvas's default. `null` where it cannot be known: an image or a gradient behind the widget has
 * no one colour to read on.
 */
function backgroundBehind(
  element: Element,
  paint: () => CanvasRenderingContext2D | null,
): Rgba | null {
  const layers: Rgba[] = []

  for (let at = parentAcross(element); at; at = parentAcross(at)) {
    const style = getComputedStyle(at)

    if (style.backgroundImage !== 'none') return null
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

        setSurface(behind && nearOwnBackground(css(behind), theme) ? css(behind) : undefined)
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

    // Every ancestor, out through the shadow root: a site's dark mode restyles its root, and a
    // section or a page builder repaints the element the widget sits in.
    for (let at = parentAcross(box); at; at = parentAcross(at))
      observer.observe(at, { attributeFilter: ['class', 'style', 'data-theme'] })
    const scheme = win.matchMedia?.('(prefers-color-scheme: dark)')

    scheme?.addEventListener('change', reread)

    return () => {
      win.cancelAnimationFrame(frame)
      observer.disconnect()
      scheme?.removeEventListener('change', reread)
    }
  }, [box, theme])

  return surface
}
