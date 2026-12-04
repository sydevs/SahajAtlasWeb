// What a host page paints behind the widget's element, and which of our two themes sits nearest
// to it. Eager on purpose, and so free of colord: the embed picks its theme from this before its
// first paint (`use-theme.ts`). The inline box's finer reading, which rebuilds the colour ramps on
// the same colour, shares the walk below (`views/InlineEmbedView/host-surface.ts`).
// ⚠ Every read is guarded by its callers, as every host-DOM read is.

/** sRGB channels (0–255) and an alpha (0–1). */
export type Rgba = [number, number, number, number]

/** A computed colour as sRGB channels and an alpha, or `null` where it cannot be read. */
export type ColorReader = (color: string) => Rgba | null

/**
 * `top` laid over `bottom`, as the page paints a translucent background over what is behind it.
 * ⚠ Not colord's `mix`, which interpolates in LAB and answers a colour between the two rather
 * than the one the compositor paints.
 */
export const over = (top: Rgba, bottom: Rgba): Rgba => {
  const mix = (i: number) => Math.round(top[i] * top[3] + bottom[i] * (1 - top[3]))

  return [mix(0), mix(1), mix(2), 1]
}

/** The element's parent, stepping out of a shadow root to its host. */
const parentAcross = (element: Element): Element | null => {
  if (element.parentElement) return element.parentElement
  const root = element.getRootNode()

  return root instanceof ShadowRoot ? root.host : null
}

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
 * The colour the page shows behind `element`: what is painted under it, laid over the next, down
 * to the first opaque one, or over white, a canvas's default. `null` where it cannot be known: an
 * image or a gradient behind the widget has no one colour to read on.
 */
export function backgroundBehind(element: Element, read: ColorReader): Rgba | null {
  const layers: Rgba[] = []

  for (const at of layersUnder(element) ?? ancestors(element)) {
    const style = getComputedStyle(at)

    // A backdrop painted by an element of its own, rather than as a background.
    if (style.backgroundImage !== 'none' || at.matches('img, video, canvas')) return null
    const layer = read(style.backgroundColor)

    if (!layer) return null
    if (layer[3] === 0) continue
    layers.push(layer)
    if (layer[3] === 1) break
  }

  return layers.reduceRight<Rgba>((under, layer) => over(layer, under), [255, 255, 255, 1])
}

const RGB = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:\s*[,/]\s*([\d.]+)(%?))?\s*\)$/

/**
 * A computed colour, read without colord: the `rgb()` forms a browser computes almost every
 * colour to, and anything else (`oklch()`, `color()`) painted onto a 1×1 canvas made only then.
 */
export function readComputedColor(
  color: string,
  paint: () => CanvasRenderingContext2D | null,
): Rgba | null {
  const match = RGB.exec(color.trim())

  if (match) {
    const [, r, g, b, alpha, percent] = match
    const a = alpha === undefined ? 1 : Number(alpha) / (percent ? 100 : 1)

    return [Number(r), Number(g), Number(b), a]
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

/** CIELAB lightness (0–100) of an sRGB colour. */
export function lightness([r, g, b]: Rgba): number {
  const linear = (channel: number) => {
    const c = channel / 255

    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  const y = 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b)

  return y > 216 / 24389 ? 116 * Math.cbrt(y) - 16 : (24389 / 27) * y
}

// The lightness of our own step-1 backgrounds, Radix sand-1 #fdfdfc and sand-1 dark #111110
// (`STEP_1` in `palette.ts`). A page nearer the dark one gets the dark theme.
const OWN_LIGHTNESS = { light: 99.2, dark: 5.1 } as const

/** Which of our two themes sits nearest to `page`. */
export const nearestTheme = (page: Rgba): 'light' | 'dark' => {
  const l = lightness(page)

  return Math.abs(l - OWN_LIGHTNESS.dark) < Math.abs(l - OWN_LIGHTNESS.light) ? 'dark' : 'light'
}

/**
 * The theme nearest to what the host page paints behind `element`, or `null` where it cannot be
 * read — an image or a gradient behind it, or no DOM — and the visitor's system setting decides.
 */
export function hostTheme(element: Element): 'light' | 'dark' | null {
  try {
    const doc = element.ownerDocument
    let canvas: CanvasRenderingContext2D | null | undefined
    const paint = () =>
      (canvas ??= doc.createElement('canvas').getContext('2d', { willReadFrequently: true }))
    const behind = backgroundBehind(element, (color) => readComputedColor(color, paint))

    return behind ? nearestTheme(behind) : null
  } catch {
    return null
  }
}
