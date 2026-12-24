// What a host page paints behind the widget's element, and when to read it again. Two readers share
// it: the embed's `auto` theme (`use-theme.ts`), before its first paint, and the inline box's
// surface (`views/InlineEmbedView/host-surface.ts`), which rebuilds the colour ramps on it.
// ⚠ Every host-DOM read here is guarded, as every host-DOM read is.

import { colord, extend } from 'colord'
import labPlugin from 'colord/plugins/lab'
import oklchPlugin from 'colord/plugins/oklch'

import { nearestTheme, type ThemeMode } from './palette'

import { DARK_SCHEME_QUERY, watchMedia } from '@/config/responsive'

// `oklch()` is the form a host's computed background is most likely to be, since Tailwind 4 writes
// every colour as one. `palette.ts` extends the same colord for the brand ladder; each call site
// registers what it reads — ⚠ including `lab`, which `palette.ts` also extends, so that what
// `readColor` answers for is a property of this module rather than of the import graph.
extend([oklchPlugin, labPlugin])

/** sRGB channels (0–255) and an alpha (0–1). */
export type Rgba = [number, number, number, number]

/**
 * `top` laid over `bottom`, as the page paints a translucent background over what is behind it.
 * ⚠ Not colord's `mix`, which interpolates in LAB and answers a colour between the two rather
 * than the one the compositor paints.
 */
export const over = (top: Rgba, bottom: Rgba): Rgba => {
  const mix = (i: number) => Math.round(top[i] * top[3] + bottom[i] * (1 - top[3]))

  return [mix(0), mix(1), mix(2), 1]
}

/** The opaque form `nearOwnBackground` and `hostRamps` read back. */
export const cssRgb = ([r, g, b]: Rgba) => `rgb(${r} ${g} ${b})`

/** The element's parent, stepping out of a shadow root to its host. */
const parentAcross = (element: Element): Element | null => {
  if (element.parentElement) return element.parentElement
  const root = element.getRootNode()

  return root instanceof ShadowRoot ? root.host : null
}

/** `element`'s ancestors, nearest first, through every shadow root to `<html>`. */
export function ancestors(element: Element): Element[] {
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

/**
 * A computed colour as sRGB channels and an alpha: the `rgb()` forms a browser computes almost
 * every colour to, plus `oklch()` and `lab()`. `null` for anything else (`color()`), so an
 * unreadable colour leaves the theme unknown and the visitor's system setting decides.
 * ⚠ There is no format allowlist here — the set is whatever colord parses with the plugins
 * extended above, which is why adding one widens what a host background can be read from.
 * ⚠ Never a guess: painting the value onto a canvas instead reads an ignored `fillStyle` back as
 * black, and black resolves to dark on a light page.
 */
export function readColor(color: string): Rgba | null {
  const parsed = colord(color)

  if (!parsed.isValid()) return null
  const { r, g, b, a } = parsed.toRgb()

  return [r, g, b, a]
}

/**
 * The colour the page shows behind `element`: what is painted under it, laid over the next, down
 * to the first opaque one, or over white, a canvas's default. `null` where it cannot be known: an
 * image or a gradient behind the widget has no one colour to read on.
 */
export function hostBackground(element: Element): Rgba | null {
  try {
    const layers: Rgba[] = []

    for (const at of layersUnder(element) ?? ancestors(element)) {
      const style = getComputedStyle(at)

      // A backdrop painted by an element of its own, rather than as a background.
      if (style.backgroundImage !== 'none' || at.matches('img, video, canvas')) return null
      const layer = readColor(style.backgroundColor)

      if (!layer) return null
      if (layer[3] === 0) continue
      layers.push(layer)
      if (layer[3] === 1) break
    }

    return layers.reduceRight<Rgba>((under, layer) => over(layer, under), [255, 255, 255, 1])
  } catch {
    return null
  }
}

/**
 * The theme nearest to what the host page paints behind `element`, or `null` where it cannot be
 * read, and the visitor's system setting decides.
 */
export function hostTheme(element: Element): ThemeMode | null {
  const behind = hostBackground(element)

  return behind && nearestTheme(cssRgb(behind))
}

// The attributes a site's own dark mode toggles on its root, beside `class` and `style`: daisyUI's
// `data-theme`, Bootstrap's `data-bs-theme`, and the two spellings other kits use.
const RESTYLES = ['class', 'style', 'data-theme', 'data-bs-theme', 'data-color-scheme', 'data-mode']

/**
 * Calls `onChange`, once a frame at most, whenever what `hostBackground(element)` answers may
 * have moved: the host restyling any element the widget sits in, the operating system's scheme
 * flipping (a host's own `prefers-color-scheme` rules), and the element's top first coming on
 * screen, where the layers beside it become readable. Answers the teardown.
 */
export function watchHostBackground(element: Element, onChange: () => void): () => void {
  const win = element.ownerDocument.defaultView ?? window
  let frame = 0
  const changed = () => {
    if (!frame) frame = win.requestAnimationFrame(() => ((frame = 0), onChange()))
  }
  const restyled = new win.MutationObserver(changed)
  const sighted =
    typeof win.IntersectionObserver === 'undefined'
      ? undefined
      : new win.IntersectionObserver(
          (entries) => {
            if (entries.some((entry) => entry.isIntersecting)) changed()
          },
          { rootMargin: '0px 0px -8px 0px' },
        )

  for (const at of ancestors(element)) restyled.observe(at, { attributeFilter: RESTYLES })
  sighted?.observe(element)

  const unwatchScheme = watchMedia(DARK_SCHEME_QUERY, changed, win)

  return () => {
    win.cancelAnimationFrame(frame)
    restyled.disconnect()
    sighted?.disconnect()
    unwatchScheme()
  }
}
