import { type ReactNode, createContext, useContext } from 'react'
import * as DropdownMenu from '@radix-ui/react-dropdown-menu'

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
const menuChrome = tv({
  slots: {
    surface: 'z-50 rounded-2xl border border-divider bg-background p-1 text-foreground shadow-xl',
    row: 'flex cursor-pointer rounded-lg py-2 text-sm outline-none select-none data-[highlighted]:bg-primary-3 pointer-coarse:py-3.5',
    /** A caption over the rows, such as the person a Contact menu reaches. */
    label: 'px-2 pt-1 pb-1.5 text-xs text-gray-11',
  },
  variants: {
    /** `inline` is a single line per row; `stacked` takes a label over a sub-label. */
    rows: {
      inline: { surface: 'min-w-44', row: 'items-center gap-2 px-2' },
      stacked: { surface: 'min-w-56', row: 'flex-col items-start px-3' },
    },
  },
})

type MenuRows = NonNullable<VariantProps<typeof menuChrome>['rows']>

// The root publishes its variants and the parts read them, so no caller repeats a variant and no
// part can be given one that disagrees with its siblings. `ToggleGroupContext` is the same seam.
const MenuContext = createContext<{ rows: MenuRows }>({ rows: 'inline' })

const useMenuChrome = () => menuChrome(useContext(MenuContext))

export type MenuProps = DropdownMenu.DropdownMenuProps & {
  /** Whether a row is one line or a label over a sub-label. */
  rows?: MenuRows
}

// ⚠ `modal` defaults to `false`, against Radix's `true`, because every menu here opens inside a
// vaul drawer, where Radix's scroll-lock and body pointer-events trap fight the sheet's own
// drag and scroll — only a browser shows it, so one outside a sheet asks by name.
/**
 * The dropdown menu for a short list of actions or link-outs, such as the directions and
 * add-to-calendar menus. Compose `Menu.Trigger`, `Menu.Content`, `Menu.Item` and `Menu.Label`
 * inside it; `stacked` rows carry a sub-label, as the calendar menu's do. For choosing a value in a form use `Select`, and for a panel of arbitrary content
 * use `Popover`.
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
 * The menu's surface: the portal into `overlayContainer()`, the skin, the offset and the collision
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
  Label: MenuLabel,
})
