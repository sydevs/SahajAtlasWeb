import { tv } from '@/styles/tv'

/**
 * The skin every floating surface in the app shares but the dropdown menus. Each reader spelled
 * the whole run itself, so an accidental difference read exactly like an intended one — the
 * defect `menuChrome` was built against for the menus (#367).
 *
 * Apart from `Popover.tsx`, and apart for the reason `Drawer/drawer-style.ts` is: `atoms/Select`
 * rides in the eager shell, so reading this from the component module would put
 * `@floating-ui/react` in the payload (`Widget.standalone.test.ts`).
 */
export const popoverPanel = tv({
  base: 'z-50 rounded-lg border border-gray-6 shadow-xl',
  variants: {
    /** The two backgrounds both ship, and nothing settles which is right. `subtle` is the atom's. */
    surface: { subtle: 'bg-gray-2', background: 'bg-background' },
    // The capped panel lays its one child out as a column, so the child can scroll in what is left.
    fitHeight: { true: 'flex flex-col', false: '' },
    /** For a panel that holds its content directly; the atom's callers pad their own child. */
    padded: { true: 'p-3' },
    /**
     * ⚠ `100vw` over-promises inside a frame, which clips the panel to itself rather than to the
     * window (`Modal.tsx`). Nothing caps a panel's WIDTH to the room it has — `usePopover` sizes
     * only height and the trigger's width — so a new panel needs that option, not this class.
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
  // eslint-disable-next-line no-restricted-syntax -- a recipe several components share has no signature of its own to hold a default
  defaultVariants: { surface: 'subtle' },
})
