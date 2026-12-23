import { useCallback, useEffect, useEffectEvent, useRef } from 'react'

/**
 * Hands focus on when a press takes the pressed control away: "Show map" lowers the sheet it sits
 * on, "Show more" opens the list the button ended. Either would leave focus on a removed element.
 * Call the returned `arm` with the pressed control; once `shown` goes false, focus moves to
 * `next()`. Only a focused press arms it, so a tap that focused nothing moves nothing.
 */
export function useFocusOnHide(shown: boolean, next: () => HTMLElement | null | undefined) {
  const armed = useRef(false)
  const handOff = useEffectEvent(() => next()?.focus())

  useEffect(() => {
    if (shown || !armed.current) return
    armed.current = false
    handOff()
  }, [shown])

  return useCallback((button: HTMLElement) => {
    armed.current = button.matches(':focus')
  }, [])
}
