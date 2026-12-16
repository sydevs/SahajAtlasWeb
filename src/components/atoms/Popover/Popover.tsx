import { type HTMLAttributes, type ReactNode } from 'react'
import { FloatingPortal, FloatingFocusManager, type Placement } from '@floating-ui/react'

import { tv } from '@/styles/tv'
import { overlayContainer } from '@/lib/overlay'
import { usePopover } from '@/hooks/use-popover'

/** Side of the trigger the panel opens on. */
type PopoverSide = 'top' | 'bottom' | 'left' | 'right'

/** Alignment of the panel along the chosen side. */
type PopoverAlign = 'start' | 'center' | 'end'

/** ARIA role applied to the panel (and wired into the trigger). */
type PopoverRole = 'menu' | 'dialog' | 'listbox'

/** What a render-function trigger spreads onto its own focusable element. */
type PopoverTriggerProps = HTMLAttributes<HTMLElement> & {
  ref: (node: HTMLElement | null) => void
}

export interface PopoverProps {
  /**
   * The trigger that opens and closes the panel. A node is wrapped in a focusable
   * `role="button"` element. A function renders the trigger itself, as a real `Button`, by
   * spreading the props it is given onto it, so no control nests inside another.
   */
  trigger: ReactNode | ((props: PopoverTriggerProps) => ReactNode)
  /** The content to display in the panel */
  children: ReactNode
  /**
   * Side of the trigger the panel opens on. The panel automatically flips to the
   * opposite side and shifts along the cross-axis to stay within the viewport.
   * @default 'bottom'
   */
  side?: PopoverSide
  /**
   * Alignment of the panel along `side`.
   * @default 'start'
   */
  align?: PopoverAlign
  /**
   * ARIA role for the panel. Use `'menu'` for action lists, `'listbox'` for
   * autocomplete results, and `'dialog'` for rich content panels.
   * @default 'menu'
   */
  role?: PopoverRole
  /**
   * Accessible name for the panel. This is recommended for `role="dialog"`
   * panels, so the popover is announced, for example "Audio settings".
   */
  'aria-label'?: string
  /** Size variant controlling the panel's minimum width */
  size?: 'sm' | 'md' | 'lg'
  /** Additional CSS classes for the trigger wrapper */
  className?: string
  /** Make the panel width match the trigger width */
  fullWidth?: boolean
  /**
   * Cap the panel to the room below the trigger, down to the frame's inset, so a long panel
   * scrolls inside itself and ends where a full-height side panel does.
   */
  fitHeight?: boolean
}

const popoverTrigger = tv({
  base: '',
  variants: { fullWidth: { true: 'w-full', false: 'inline-block' } },
  defaultVariants: { fullWidth: false },
})

/**
 * The skin the app's two Floating UI panels share: this atom's, and the Share button's fallback
 * networks (`molecules/ShareContent`), which renders its own portal and focus manager.
 *
 * Each spelled the whole run itself, so an accidental difference read exactly like an intended one
 * — the defect `menuChrome` was built against for the dropdown menus (#367). Each difference is a
 * variant instead. The menus' own run rounds to `2xl` on a different border, which
 * `DESIGN_SYSTEM.md` holds as the step for a panel rather than a popover, so the two are not one.
 */
export const popoverPanel = tv({
  base: 'z-50 rounded-lg border border-gray-6 shadow-xl',
  variants: {
    /** Both ship today and nothing settles which is right, so each panel names its own. */
    surface: { subtle: 'bg-gray-2', background: 'bg-background' },
    // The capped panel lays its one child out as a column, so the child can scroll in what is left.
    fitHeight: { true: 'flex flex-col', false: '' },
    /** For a panel that holds its content directly; this atom's callers pad their own child. */
    padded: { true: 'p-3' },
    /**
     * ⚠ `100vw` over-promises inside a frame, which clips the panel to itself rather than to the
     * window (`Modal.tsx`). A new panel takes `usePopover`'s size middleware instead.
     */
    fitViewport: { true: 'max-w-[calc(100vw-16px)]' },
    // `full` matches the trigger width via the floating-ui size middleware, so it
    // imposes no min-width of its own.
    width: {
      sm: 'min-w-56', // 224px (14rem)
      md: 'min-w-64', // 256px (16rem)
      lg: 'min-w-72', // 288px (18rem)
      full: '',
    },
  },
  defaultVariants: { surface: 'subtle' },
})

/** Map the friendly `side` and `align` props to a Floating UI placement. */
function toPlacement(side: PopoverSide, align: PopoverAlign): Placement {
  return align === 'center' ? side : (`${side}-${align}` as Placement)
}

/**
 * A generic popover, with viewport-aware placement, keyboard accessibility and click-outside or
 * Escape dismissal. Floating UI positions it: it opens on `side`, **flips** where there is no
 * room, **shifts** to stay on screen, and portals out of any clipping ancestor.
 *
 * This is a **popover shell**, not a menu: it frames arbitrary content and takes its ARIA role
 * from `role`. A menu takes the `Menu` atom, whose Radix parts bring roving focus and typeahead.
 *
 * @example
 * <Popover aria-label={t('filters.chrome.title')} role="dialog" trigger={<FilterButton />}>
 *   <FilterCheckboxes />
 * </Popover>
 */
export function Popover({
  trigger,
  children,
  side = 'bottom',
  align = 'start',
  role: roleProp = 'menu',
  'aria-label': ariaLabel,
  size: sizeVariant = 'md',
  className = '',
  fullWidth = false,
  fitHeight = false,
}: PopoverProps) {
  const { isOpen, refs, floatingStyles, context, getReferenceProps, getFloatingProps } = usePopover(
    {
      placement: toPlacement(side, align),
      role: roleProp,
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
          className={popoverTrigger({ fullWidth, className })}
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
              className={popoverPanel({ width: fullWidth ? 'full' : sizeVariant, fitHeight })}
            >
              {children}
            </div>
          </FloatingFocusManager>
        </FloatingPortal>
      )}
    </>
  )
}
