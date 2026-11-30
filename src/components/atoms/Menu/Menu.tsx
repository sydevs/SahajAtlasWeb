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
    surface: 'z-50 rounded-2xl border border-divider bg-background p-1 text-foreground shadow-xl',
    row: 'flex cursor-pointer rounded-lg py-2 text-sm outline-none select-none data-[highlighted]:bg-primary-3',
    /** A caption over the rows, such as the person a Contact menu reaches. */
    label: 'px-2 pt-1 pb-1.5 text-xs text-gray-11',
    separator: 'my-1 h-px bg-divider',
  },
  variants: {
    rows: {
      inline: { surface: 'min-w-44', row: 'items-center gap-2 px-2' },
      /** A label over a sub-label, which needs the extra width and padding. */
      stacked: { surface: 'min-w-56', row: 'flex-col items-start px-3' },
    },
    /** A SubTrigger row stays tinted while its submenu is open. */
    submenus: { true: { row: 'data-[state=open]:bg-primary-3' } },
  },
  defaultVariants: { rows: 'inline' },
})

type MenuRows = NonNullable<VariantProps<typeof menuChrome>['rows']>

// The root publishes its variants and the parts read them, so no caller repeats a variant and no
// part can be given one that disagrees with its siblings. `ToggleGroupContext` is the same seam.
const MenuContext = createContext<{ rows: MenuRows; submenus: boolean }>({
  rows: 'inline',
  submenus: false,
})

const useMenuChrome = () => menuChrome(useContext(MenuContext))

export type MenuProps = DropdownMenu.DropdownMenuProps & {
  rows?: MenuRows
  submenus?: boolean
}

/**
 * A Radix dropdown menu. The root carries the skin for its parts and forwards everything else —
 * `modal`, `open`, `onOpenChange` — to Radix untouched.
 *
 * ⚠ `modal` is deliberately not defaulted either way. A menu opening inside a vaul drawer passes
 * `modal={false}`, because Radix's scroll-lock and body pointer-events trap fight the sheet's own
 * drag and scroll; the settings cog is not in a sheet and keeps Radix's `true`.
 */
function MenuRoot({ rows = 'inline', submenus = false, children, ...root }: MenuProps) {
  return (
    <MenuContext.Provider value={{ rows, submenus }}>
      <DropdownMenu.Root {...root}>{children}</DropdownMenu.Root>
    </MenuContext.Provider>
  )
}

export type MenuContentProps = {
  /** Which edge of the trigger the surface lines up with. */
  align?: DropdownMenu.DropdownMenuContentProps['align']
  /** Which side of the trigger the surface opens toward. */
  side?: DropdownMenu.DropdownMenuContentProps['side']
  children: ReactNode
}

/**
 * The menu's surface: the portal into the theme root, the skin, the offset and the collision
 * boundary.
 *
 * Radix's popper defaults to an empty boundary, which Floating UI reads as the viewport — so a
 * menu opened near the bottom of a contained map would place itself in window space the frame's
 * `overflow-clip` then erases (#169). Owning it here is what stops one surface being bounded and
 * its sibling not.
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

/** A submenu's surface, set closer to its trigger row than a root menu is to the control. */
function MenuSubContent({ children }: { children: ReactNode }) {
  const { surface } = useMenuChrome()

  return (
    <DropdownMenu.Portal container={overlayContainer()}>
      <DropdownMenu.SubContent className={surface()} sideOffset={4} {...frameCollision()}>
        {children}
      </DropdownMenu.SubContent>
    </DropdownMenu.Portal>
  )
}

function MenuItem({ className, ...props }: DropdownMenu.DropdownMenuItemProps) {
  const { row } = useMenuChrome()

  return <DropdownMenu.Item className={row({ className })} {...props} />
}

/**
 * A radio row. The checkmark sits in a fixed-width slot, so labels line up whether or not the row
 * is the current choice.
 */
function MenuRadioItem({ className, children, ...props }: DropdownMenu.DropdownMenuRadioItemProps) {
  const { row } = useMenuChrome()

  return (
    <DropdownMenu.RadioItem className={row({ className })} {...props}>
      <span className="flex w-4 shrink-0 justify-center">
        <DropdownMenu.ItemIndicator>
          <Check className="text-primary" size={16} />
        </DropdownMenu.ItemIndicator>
      </span>
      {children}
    </DropdownMenu.RadioItem>
  )
}

function MenuSubTrigger({ className, ...props }: DropdownMenu.DropdownMenuSubTriggerProps) {
  const { row } = useMenuChrome()

  return <DropdownMenu.SubTrigger className={row({ className })} {...props} />
}

function MenuLabel({ className, ...props }: DropdownMenu.DropdownMenuLabelProps) {
  const { label } = useMenuChrome()

  return <DropdownMenu.Label className={label({ className })} {...props} />
}

/** A rule between sections. It belongs to the section above it: a trailing one reads as a
 *  section that lost its contents. */
function MenuSeparator() {
  const { separator } = useMenuChrome()

  return <DropdownMenu.Separator className={separator()} />
}

/**
 * The menu, as one compound: `Menu` plus every part it is built from.
 *
 * `Trigger`, `Sub` and `RadioGroup` are Radix's own, published here rather than wrapped — each
 * is pure behaviour with no skin to carry, and a wrapper that only renamed its props would be
 * the pass-through `DESIGN_SYSTEM.md` refuses. Publishing them is what lets a menu compose Radix
 * freely while importing one name: a call site that reaches for the package directly is reaching
 * past the surface and the rows this atom exists to own.
 */
export const Menu = Object.assign(MenuRoot, {
  Trigger: DropdownMenu.Trigger,
  Content: MenuContent,
  Sub: DropdownMenu.Sub,
  SubTrigger: MenuSubTrigger,
  SubContent: MenuSubContent,
  Item: MenuItem,
  RadioGroup: DropdownMenu.RadioGroup,
  RadioItem: MenuRadioItem,
  Label: MenuLabel,
  Separator: MenuSeparator,
})
