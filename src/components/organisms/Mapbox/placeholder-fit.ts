/**
 * The placeholder's size in px where `width` of it at `size` overflows `room`: the largest half
 * pixel that fits, down to 12px, below which the words stop reading and truncate instead.
 * `undefined` where it fits at the field's own size.
 */
export function fittedSize(width: number, room: number, size: number): number | undefined {
  if (width <= room || width <= 0) return undefined

  return Math.max(12, Math.floor(((size * room) / width) * 2) / 2)
}

let measuring: CanvasRenderingContext2D | null | undefined

/**
 * Sizes the placeholder of the geocoder in `scope` to fit its field whole on one line
 * (`--sy-placeholder-size`): Kannada's runs 268px at 16px, past a narrow phone's field. Only the
 * placeholder shrinks — the typed text keeps the field's 16px, which holds iOS's focus zoom off
 * (#322). Read while the placeholder shows, since the Clear button's room replaces its padding once
 * there is text.
 */
export function fitPlaceholder(scope: HTMLElement) {
  const input = scope.querySelector('input')

  // Unlaid out (jsdom included), there is no room to fit.
  if (!input?.offsetWidth || !input.matches(':placeholder-shown')) return
  measuring ??= scope.ownerDocument.createElement('canvas').getContext('2d')
  if (!measuring) return
  const style = getComputedStyle(input)

  measuring.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
  const size = fittedSize(
    measuring.measureText(input.placeholder).width,
    // ⚠ Not `clientWidth`: Chromium leaves an input's padding out of it.
    input.offsetWidth -
      parseFloat(style.paddingLeft) -
      parseFloat(style.paddingRight) -
      parseFloat(style.borderLeftWidth) -
      parseFloat(style.borderRightWidth),
    parseFloat(style.fontSize),
  )

  scope.style.setProperty('--sy-placeholder-size', size === undefined ? '' : `${size}px`)
}
