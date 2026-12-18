import { type RefObject, useLayoutEffect, useState } from 'react'

/** The smallest the placeholder goes. Below it the words would stop reading, so they truncate. */
export const MIN_PLACEHOLDER_PX = 12

/**
 * The placeholder's size in px where `width` of it at `size` overflows `room`: the largest half
 * pixel that fits, down to `MIN_PLACEHOLDER_PX`. `undefined` where it fits at the field's own size.
 */
export function fittedSize(width: number, room: number, size: number): number | undefined {
  if (width <= room || width <= 0) return undefined

  return Math.max(MIN_PLACEHOLDER_PX, Math.floor(((size * room) / width) * 2) / 2)
}

/**
 * The size that fits the search field's placeholder whole on one line, measured against the field
 * the geocoder drew inside `field`: a narrow phone field cut "Enter your city or postcode" short,
 * and Kannada's runs 268px at 16px. Only the placeholder shrinks — the typed text keeps the field's
 * 16px, which is what holds iOS's focus zoom off (#322). Read while the placeholder shows, since
 * the Clear button's room replaces its padding once there is text.
 */
export function usePlaceholderFit(
  field: RefObject<HTMLElement | null>,
  text: string,
): number | undefined {
  const [size, setSize] = useState<number>()

  useLayoutEffect(() => {
    const scope = field.current
    const win = scope?.ownerDocument.defaultView

    // jsdom has no observer and draws no canvas, so the field keeps its own size there.
    if (!scope || !win?.ResizeObserver) return undefined
    const context = scope.ownerDocument.createElement('canvas').getContext('2d')

    if (!context) return undefined

    const measure = () => {
      const input = scope.querySelector('input')

      if (!input?.matches(':placeholder-shown')) return
      const style = win.getComputedStyle(input)
      const room =
        input.offsetWidth -
        parseFloat(style.paddingLeft) -
        parseFloat(style.paddingRight) -
        parseFloat(style.borderLeftWidth) -
        parseFloat(style.borderRightWidth)

      context.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
      setSize(fittedSize(context.measureText(text).width, room, parseFloat(style.fontSize)))
    }

    measure()
    // The geocoder's input arrives when its element connects, and its face when the font loads.
    const resize = new win.ResizeObserver(measure)
    const children = new win.MutationObserver(measure)
    const fonts = scope.ownerDocument.fonts

    resize.observe(scope)
    children.observe(scope, { childList: true, subtree: true })
    fonts?.addEventListener('loadingdone', measure)

    return () => {
      resize.disconnect()
      children.disconnect()
      fonts?.removeEventListener('loadingdone', measure)
    }
  }, [field, text])

  return size
}
