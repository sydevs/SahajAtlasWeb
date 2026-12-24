import { type ComponentProps, useEffect, useRef, useState } from 'react'
import { type LucideIcon } from 'lucide-react'

import { tv } from '@/styles/tv'
import { Button, type ButtonProps } from '@/components/atoms/Button'
import { frameElement } from '@/lib/overlay'

// The opened shape of Mapbox's credits button beside it on the map: one pill with the control at
// its end, the button dropping its own outline and shadow while the pill is out so the two read
// as one shape. ⚠ Those fade on the pill's own timing: the Button recipe transitions background,
// colour and opacity only, so they otherwise vanished at once and the button showed bare.
const label = tv({
  slots: {
    root: 'relative inline-flex [&>button]:transition-[background,color,opacity,border-color,box-shadow] motion-reduce:[&>button]:transition-none',
    pill: 'pointer-events-none absolute inset-y-0 flex items-center rounded-full border border-divider bg-background text-xs whitespace-nowrap text-gray-11 opacity-0 shadow-lg transition-opacity motion-reduce:transition-none',
  },
  variants: {
    // The side the pill grows toward; the button sits at the other end.
    side: {
      left: { pill: 'right-0 pr-12 pl-4' },
      right: { pill: 'left-0 pr-4 pl-12' },
    },
    // ⚠ `z-[1]`: the pill grows over its neighbours, and a later one that is positioned (a
    // `touch-target` button is `relative`) would otherwise paint over it, text through text.
    open: {
      true: {
        root: 'z-[1] [&>button]:border-transparent [&>button]:shadow-none',
        pill: 'opacity-100',
      },
    },
  },
})

export type HoverLabelProps = {
  /** The label, and the button's accessible name, so the two never disagree. */
  text: string
  /** The Lucide glyph the button shows. */
  icon: LucideIcon
  /** The glyph's edge in px. */
  iconSize?: number
} & Pick<ButtonProps, 'color' | 'variant' | 'size'> &
  Omit<ComponentProps<'button'>, 'color' | 'children' | 'aria-label'>

let lastInputWasKey = false
let mounted = 0

const keyDown = () => (lastInputWasKey = true)
const pointerDown = () => (lastInputWasKey = false)

// Page-wide listeners on a host's document, so they leave with the last label that needs them.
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

/**
 * A round icon button whose name is drawn out of its right-hand end on hover and on keyboard focus — never on
 * touch, where a tap that showed the label first would read as the control not answering. It
 * grows leftward, for the map's right-hand column, and rightward where the frame (or the window)
 * leaves it no room on the left.
 *
 * ⚠ A focus opens it only when the last input was a key. A menu or dialog that closes hands focus
 * back to its trigger, and Chrome calls that returned focus `:focus-visible` even after a mouse
 * click, so a labelled trigger would otherwise light its label every time it closed something.
 */
export function HoverLabel({
  text,
  icon: Icon,
  iconSize = 20,
  variant = 'floating',
  ...button
}: HoverLabelProps) {
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState(false)
  const [side, setSide] = useState<'left' | 'right'>('left')
  const pillRef = useRef<HTMLSpanElement>(null)
  const open = hovered || focused
  const { root, pill } = label({ open, side })

  // Measured as it opens, never on render: the pill is in the DOM at zero opacity, so its width is
  // already known, and the button can move (a sheet drag, a resize) between one hover and the next.
  const placeBeside = (button: Element) => {
    const width = pillRef.current?.offsetWidth ?? 0
    const at = button.getBoundingClientRect()
    const bounds = frameElement()?.getBoundingClientRect() ?? { left: 0, right: window.innerWidth }
    const roomLeft = at.right - bounds.left
    const roomRight = bounds.right - at.left

    setSide(roomLeft >= width || roomLeft >= roomRight ? 'left' : 'right')
  }

  useEffect(trackInput, [])

  return (
    <span
      className={root()}
      onBlur={() => setFocused(false)}
      onFocus={(event) => {
        const show = lastInputWasKey && event.target.matches(':focus-visible')

        if (show) placeBeside(event.target)
        setFocused(show)
      }}
      // Per event, not `useHasRealPointer`: a touchscreen laptop or an iPad with a mouse has both.
      onPointerEnter={(event) => {
        if (event.pointerType !== 'mouse') return
        placeBeside(event.currentTarget)
        setHovered(true)
      }}
      onPointerLeave={() => setHovered(false)}
    >
      <span ref={pillRef} aria-hidden className={pill()}>
        {text}
      </span>
      <Button isIconOnly aria-label={text} radius="full" variant={variant} {...button}>
        <Icon aria-hidden size={iconSize} />
      </Button>
    </span>
  )
}
