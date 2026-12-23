import { type ReactNode, createContext, useContext } from 'react'
import * as DropdownMenu from '@radix-ui/react-dropdown-menu'
import { Check } from 'lucide-react'

import { type VariantProps, tv } from '@/styles/tv'
import { frameCollision, overlayContainer } from '@/lib/overlay'

/**
 * The skin the app's Radix dropdown menus share, read by the parts below and by nothing else.
 *
 * Each menu used to spell the whole pair of strings itself, which made an intended difference
 * and an accidental one look identical — so the copies could diverge with every gate green
 * (#367). Naming each difference as a variant is what tells them apart, as `fieldChrome` does for
 * the field controls.
 */
export const menuChrome = tv({
  slots: {
    surface:
      'z-above-host rounded-2xl border border-divider bg-background p-1 text-foreground shadow-xl',
    row: 'flex cursor-pointer rounded-lg py-2 text-sm outline-none select-none data-[highlighted]:bg-primary-3',
    /** A caption over the rows, such as the person a Contact menu reaches. */
    label: 'px-2 pt-1 pb-1.5 text-xs text-gray-11',
  },
  variants: {
    rows: {
      inline: { surface: 'min-w-44', row: 'items-center gap-2 px-2' },
      /** A label over a sub-label, which needs the extra width and padding. */
      stacked: { surface: 'min-w-56', row: 'flex-col items-start px-3' },
    },
  },
  defaultVariants: { rows: 'inline' },
})

type MenuRows = NonNullable<VariantProps<typeof menuChrome>['rows']>

// The root publishes its variants and the parts read them, so no caller repeats a variant and no
// part can be given one that disagrees with its siblings. `ToggleGroupContext` is the same seam.
const MenuContext = createContext<{ rows: MenuRows }>({ rows: 'inline' })

const useMenuChrome = () => menuChrome(useContext(MenuContext))

export type MenuProps = DropdownMenu.DropdownMenuProps & {
  rows?: MenuRows
}

/**
 * A Radix dropdown menu. The root carries the skin for its parts and forwards everything else to
 * Radix untouched. ⚠ `modal` defaults to `false`, against Radix's `true`, because every menu here
 * opens inside a vaul drawer, where Radix's scroll-lock and body pointer-events trap fight the
 * sheet's own drag and scroll — only a browser shows it, so one outside a sheet asks by name.
 */
function MenuRoot({ rows = 'inline', modal = false, children, ...root }: MenuProps) {
  return (
    <MenuContext.Provider value={{ rows }}>
      <DropdownMenu.Root modal={modal} {...root}>
        {children}
      </DropdownMenu.Root>
    </MenuContext.Provider>
  )
}

/**
 * Radix's trigger, where the press that opens the menu leaves focus in it. ⚠ Radix cancels its
 * `pointerdown`, but Safari on iOS 27 still sends the touch's `mousedown`, which focused the host's
 * nearest focusable wrapper — Wix's `<main tabindex="-1">` — so Radix closed the menu at once. Only
 * while open: cancelling the closing press too leaves focus on `<body>`.
 *
 * shortcut: a guard for one engine's bug. It has nothing left to do once a Radix release opens
 * the menu on `click` for touch (`radix-ui/primitives` PR 4232) — publish `DropdownMenu.Trigger`
 * itself again then.
 */
function MenuTrigger(props: Omit<DropdownMenu.DropdownMenuTriggerProps, 'onMouseDown'>) {
  return (
    <DropdownMenu.Trigger
      {...props}
      onMouseDown={(event) => {
        if (event.currentTarget.dataset.state === 'open') event.preventDefault()
      }}
    />
  )
}

type MenuContentProps = {
  /** Which edge of the trigger the surface lines up with. */
  align?: DropdownMenu.DropdownMenuContentProps['align']
  /** Which side of the trigger the surface opens toward. */
  side?: DropdownMenu.DropdownMenuContentProps['side']
  children: ReactNode
}

/**
 * The menu's surface: the portal into the theme root, the skin, the offset and the collision
 * boundary. Radix's popper defaults to an empty boundary, which Floating UI reads as the viewport,
 * so a menu near the bottom of a contained map placed itself in window space the frame's
 * `overflow-clip` then erased (#169) — owning it here keeps every surface bounded alike.
 */
function MenuContent({ align, side, children }: MenuContentProps) {
  const { surface } = useMenuChrome()

  return (
    <DropdownMenu.Portal container={overlayContainer()}>
      <DropdownMenu.Content
        align={align}
        className={surface()}
        side={side}
        sideOffset={8}
        {...frameCollision()}
      >
        {children}
      </DropdownMenu.Content>
    </DropdownMenu.Portal>
  )
}

function MenuItem({ className, ...props }: DropdownMenu.DropdownMenuItemProps) {
  const { row } = useMenuChrome()

  return <DropdownMenu.Item className={row({ className })} {...props} />
}

/**
 * One choice of several, as a radio row: its check is drawn at the start, and Radix names it
 * `menuitemradio` with `aria-checked`, so a screen reader hears which one is on.
 */
function MenuRadioItem({ className, children, ...props }: DropdownMenu.DropdownMenuRadioItemProps) {
  const { row } = useMenuChrome()

  return (
    <DropdownMenu.RadioItem className={row({ className })} {...props}>
      <span aria-hidden className="flex w-4 shrink-0 justify-center">
        <DropdownMenu.ItemIndicator>
          <Check size={16} />
        </DropdownMenu.ItemIndicator>
      </span>
      {children}
    </DropdownMenu.RadioItem>
  )
}

function MenuLabel({ className, ...props }: DropdownMenu.DropdownMenuLabelProps) {
  const { label } = useMenuChrome()

  return <DropdownMenu.Label className={label({ className })} {...props} />
}

/**
 * The menu, as one compound: `Menu` plus every part it is built from. Publishing them all is what
 * lets a menu compose Radix freely while importing one name — a call site that reaches for the
 * package directly is reaching past the surface, the rows and the trigger's focus rule this atom
 * exists to own.
 */
export const Menu = Object.assign(MenuRoot, {
  Trigger: MenuTrigger,
  Content: MenuContent,
  Item: MenuItem,
  RadioGroup: DropdownMenu.RadioGroup,
  RadioItem: MenuRadioItem,
  Label: MenuLabel,
})
