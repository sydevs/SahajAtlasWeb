import { type ComponentProps, type ReactElement, type FocusEvent, useEffect } from 'react'
import { Slot } from '@radix-ui/react-slot'
import * as RadixTooltip from '@radix-ui/react-tooltip'

import { tv } from '@/styles/tv'
import { frameCollision, overlayContainer } from '@/lib/overlay'

// The skin of a hint: the app's own surface at the size of a caption, like the menus' but
// lighter. It fades in through `starting:`, which `motion-reduce` turns off.
const tooltip = tv({
  base: 'pointer-events-none z-50 rounded-lg border border-divider bg-background px-3 py-1.5 text-xs whitespace-nowrap text-gray-11 shadow-lg transition-opacity motion-reduce:transition-none starting:opacity-0',
})

let lastInputWasKey = false
let mounted = 0

const keyDown = () => (lastInputWasKey = true)
const pointerDown = () => (lastInputWasKey = false)

// Page-wide listeners on a host's document, so they leave with the last tooltip that needs them.
function trackInput() {
  if (mounted++ === 0) {
    document.addEventListener('keydown', keyDown, true)
    document.addEventListener('pointerdown', pointerDown, true)
  }

  return () => {
    if (--mounted === 0) {
      document.removeEventListener('keydown', keyDown, true)
      document.removeEventListener('pointerdown', pointerDown, true)
    }
  }
}

// ⚠ Radix opens a tooltip on ANY focus that did not follow a pointer press, and a menu or dialog
// that closes hands focus back to its trigger that way, which Chrome calls `:focus-visible` even
// after a mouse click. So a focus opens it only when the last input was a key. Radix skips its own
// handler when ours calls `preventDefault`.
function guardFocus(event: FocusEvent<HTMLElement>) {
  if (!(lastInputWasKey && event.target.matches(':focus-visible'))) event.preventDefault()
}

// The hint is the control's name already. Radix also links it as the description while it shows,
// and a screen reader then says the name twice, so the trigger's props pass through without it.
function Undescribed(props: ComponentProps<typeof Slot>) {
  return <Slot {...props} aria-describedby={undefined} />
}

export type TooltipProps = {
  /** The hint, as one short line of text. */
  text: string
  /** The one control it labels, which must take a ref and event props. */
  children: ReactElement
}

/**
 * The hint an `iconOnly` Button shows on mouse hover and keyboard focus, never on a touch tap,
 * where a hint that opened first would read as the control not answering. Radix places it above
 * the control, or wherever it fits.
 */
export function Tooltip({ text, children }: TooltipProps) {
  useEffect(trackInput, [])

  return (
    // ⚠ One provider per hint, not one for the whole widget: Radix's scoped context has no
    // default, so a hoisted one would throw for every Button rendered outside `Providers`, which
    // is most of the unit lane. The cost is that `skipDelayDuration` never groups a row of hints.
    <RadixTooltip.Provider delayDuration={400}>
      <RadixTooltip.Root>
        <RadixTooltip.Trigger asChild onFocus={guardFocus}>
          <Undescribed>{children}</Undescribed>
        </RadixTooltip.Trigger>
        <RadixTooltip.Portal container={overlayContainer()}>
          <RadixTooltip.Content className={tooltip()} sideOffset={8} {...frameCollision()}>
            {text}
          </RadixTooltip.Content>
        </RadixTooltip.Portal>
      </RadixTooltip.Root>
    </RadixTooltip.Provider>
  )
}
