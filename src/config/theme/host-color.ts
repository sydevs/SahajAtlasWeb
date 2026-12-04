import { colord, extend } from 'colord'
import oklchPlugin from 'colord/plugins/oklch'

// `oklch` is the one modern colour function a host's computed background is likely to be, since
// Tailwind 4 writes every colour as `oklch()`. Without it colord calls such a value invalid and
// the canvas below carries the whole load. `palette.ts` extends the same colord for the brand
// ladder; each call site registers what it reads.
extend([oklchPlugin])

/** sRGB channels (0–255) and an alpha (0–1). */
export type Rgba = [number, number, number, number]

/**
 * Any CSS colour the browser resolves, as sRGB channels and an alpha. colord reads the `rgb()`
 * forms and `oklch()`; anything else (`color()`, `lab()`) is painted onto a canvas made only then,
 * which costs the page its first 2D context.
 */
export function toRgba(color: string, paint: () => CanvasRenderingContext2D | null): Rgba | null {
  const parsed = colord(color)

  if (parsed.isValid()) {
    const { r, g, b, a } = parsed.toRgb()

    return [r, g, b, a]
  }

  const canvas = paint()

  if (!canvas) return null
  canvas.clearRect(0, 0, 1, 1)
  // `#000` is the sentinel an unreadable value leaves standing: an invalid assignment to
  // `fillStyle` is ignored rather than thrown.
  canvas.fillStyle = '#000'
  canvas.fillStyle = color
  canvas.fillRect(0, 0, 1, 1)
  const [r, g, b, a] = canvas.getImageData(0, 0, 1, 1).data

  return [r, g, b, a / 255]
}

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
