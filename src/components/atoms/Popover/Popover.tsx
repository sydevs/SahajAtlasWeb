import { type HTMLAttributes, type ReactNode } from 'react'
import { FloatingPortal, FloatingFocusManager, type Placement } from '@floating-ui/react'

import { popoverPanel } from './panel'

import { FieldEnd } from '@/components/atoms/field-context'
import { tv } from '@/styles/tv'
import { overlayContainer } from '@/lib/overlay'
import { usePopover } from '@/hooks/use-popover'

/** Alignment of the panel along the bottom edge of the trigger. */
type PopoverAlign = 'start' | 'end'

/** What a render-function trigger spreads onto its own focusable element. */
type PopoverTriggerProps = HTMLAttributes<HTMLElement> & {
  ref: (node: HTMLElement | null) => void
}

export interface PopoverProps {
  children: ReactNode
  /** The element that opens the panel. A function spreads the given props onto its own `Button`. */
  trigger: ReactNode | ((props: PopoverTriggerProps) => ReactNode)
  /** Which end of the trigger the panel lines up with. */
  align?: PopoverAlign
  /** Stretches the trigger to its container and sizes the panel to it, for a field-like trigger. */
  fullWidth?: boolean
  /** Caps the panel to the room below the trigger, so a long panel scrolls inside itself. */
  fitHeight?: boolean
  /** The panel's accessible name, so the popover is announced. */
  'aria-label'?: string
}

const popoverTrigger = tv({
  base: '',
  variants: { fullWidth: { true: 'w-full', false: 'inline-block' } },
})

/** Map `align` to a Floating UI placement under the trigger. */
function toPlacement(align: PopoverAlign): Placement {
  return `bottom-${align}`
}

/**
 * A panel of arbitrary content anchored to a trigger, such as the filters' checkboxes. It opens
 * below the trigger, flips where there is no room, shifts to stay on screen, and portals out of
 * any clipping ancestor. Click-outside or Escape dismisses it.
 *
 * This is a popover shell, not a menu. For a list of actions use `Menu`, whose Radix parts bring
 * roving focus and typeahead; for a blocking dialog use `Modal`.
 *
 * @example
 * <Popover aria-label={t('filters.chrome.title')} trigger={<FilterButton />}>
 *   <FilterCheckboxes />
 * </Popover>
 */
export function Popover({
  children,
  trigger,
  align = 'start',
  fullWidth = false,
  fitHeight = false,
  'aria-label': ariaLabel,
}: PopoverProps) {
  const { isOpen, refs, floatingStyles, context, getReferenceProps, getFloatingProps } = usePopover(
    {
      placement: toPlacement(align),
      role: 'dialog',
      matchTriggerWidth: fullWidth,
      fitHeight,
    },
  )

  return (
    <>
      {typeof trigger === 'function' ? (
        trigger({ ref: refs.setReference, ...(getReferenceProps() as HTMLAttributes<HTMLElement>) })
      ) : (
        <div
          ref={refs.setReference}
          // The wrapper is the focusable button, so callers may keep their inner
          // control out of the tab order.
          {...getReferenceProps({ role: 'button', tabIndex: 0 })}
          className={popoverTrigger({ fullWidth })}
        >
          {trigger}
        </div>
      )}

      {isOpen && (
        <FloatingPortal root={overlayContainer()}>
          <FloatingFocusManager
            context={context}
            // This is non-modal, so the background stays interactive.
            // `initialFocus={-1}` means opening never pulls focus into the panel.
            // The panel's own controls, such as the filter checkboxes, are
            // reached by tabbing instead.
            initialFocus={-1}
            modal={false}
            returnFocus={true}
          >
            <div
              ref={refs.setFloating}
              style={floatingStyles}
              {...getFloatingProps({ 'aria-label': ariaLabel })}
              className={popoverPanel({ width: fullWidth ? 'full' : 'md', fitHeight })}
            >
              <FieldEnd>{children}</FieldEnd>
            </div>
          </FloatingFocusManager>
        </FloatingPortal>
      )}
    </>
  )
}
