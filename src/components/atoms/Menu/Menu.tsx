import { type ReactNode } from 'react'
import * as DropdownMenu from '@radix-ui/react-dropdown-menu'
import { Check } from 'lucide-react'

import { tv } from '@/styles/tv'
import { Glyph } from '@/components/atoms/Icons'
import { LinkAnchor } from '@/components/atoms/Link'
import { type IconType, type ValueProps } from '@/components/atoms/props'
import { frameCollision, overlayContainer } from '@/lib/overlay'

// The skin the app's Radix dropdown menus share, read by the parts below and by nothing else, so
// two menus cannot drift apart (#367).
const menuChrome = tv({
  slots: {
    surface:
      'z-50 min-w-44 rounded-2xl border border-divider bg-background p-1 text-foreground shadow-xl',
    row: 'flex cursor-pointer items-center gap-2 rounded-lg px-2 py-2 text-sm outline-none select-none data-[highlighted]:bg-primary-3 pointer-coarse:py-3.5',
    /** A caption over the rows, such as the person a Contact menu reaches. */
    label: 'px-2 pt-1 pb-1.5 text-xs text-gray-11',
  },
})

export type MenuProps = Omit<DropdownMenu.DropdownMenuProps, 'modal'>

// ⚠ Never modal, against Radix's default, because every menu here opens inside a vaul drawer,
// where Radix's scroll-lock and body pointer-events trap fight the sheet's own drag and scroll —
// only a browser shows it.
/**
 * The dropdown menu for a short list of actions or link-outs, such as the directions and
 * add-to-calendar menus. Compose `Menu.Trigger`, `Menu.Content`, `Menu.Item` and `Menu.Label`
 * inside it; give a `Menu.Item` an `href` for a link-out and an `icon` to lead its label. A choice
 * of one that applies at once, such as the atlas's own language, is `Menu.RadioItem` rows in a
 * `Menu.RadioGroup`. For choosing a value in a form use `Select`, and for a panel of arbitrary
 * content use `Popover`.
 */
function MenuRoot({ children, ...root }: MenuProps) {
  return (
    <DropdownMenu.Root modal={false} {...root}>
      {children}
    </DropdownMenu.Root>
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
  return (
    <DropdownMenu.Portal container={overlayContainer()}>
      <DropdownMenu.Content
        align={align}
        className={menuChrome().surface()}
        side={side}
        sideOffset={8}
        {...frameCollision()}
      >
        {children}
      </DropdownMenu.Content>
    </DropdownMenu.Portal>
  )
}

type MenuItemProps = {
  /** A glyph drawn before the label, at 16px. */
  icon?: IconType
} & (
  | (DropdownMenu.DropdownMenuItemProps & { href?: undefined; external?: undefined })
  | (Omit<DropdownMenu.DropdownMenuItemProps, 'asChild'> & {
      /** Makes the row a link, for a destination. It draws no arrow, even when it leaves the site. */
      href: string
      /** Opens the link in a new tab, with a safe `rel`. */
      external?: boolean
    })
)

function MenuItem({ className, icon, href, external, children, ...props }: MenuItemProps) {
  const { row } = menuChrome()
  const content = (
    <>
      {icon && <Glyph className="text-[16px]" icon={icon} />}
      {children}
    </>
  )

  if (href != null)
    return (
      <DropdownMenu.Item asChild className={row({ className })} {...props}>
        <LinkAnchor external={external} href={href}>
          {content}
        </LinkAnchor>
      </DropdownMenu.Item>
    )

  return (
    <DropdownMenu.Item className={row({ className })} {...props}>
      {content}
    </DropdownMenu.Item>
  )
}

type MenuRadioGroupProps = { children: ReactNode } & Pick<ValueProps<string>, 'value' | 'onChange'>

/** The rows of one choice: its `Menu.RadioItem`s share `value`, and a pick reports the new one. */
function MenuRadioGroup({ children, value, onChange }: MenuRadioGroupProps) {
  return (
    <DropdownMenu.RadioGroup value={value} onValueChange={onChange}>
      {children}
    </DropdownMenu.RadioGroup>
  )
}

/**
 * One choice of several, as a radio row: its check is drawn at the start, and Radix names it
 * `menuitemradio` with `aria-checked`, so a screen reader hears which one is on.
 */
function MenuRadioItem({ className, children, ...props }: DropdownMenu.DropdownMenuRadioItemProps) {
  const { row } = menuChrome()

  return (
    <DropdownMenu.RadioItem className={row({ className })} {...props}>
      <span aria-hidden className="flex w-4 shrink-0 justify-center">
        <DropdownMenu.ItemIndicator>
          <Glyph className="text-[16px]" icon={Check} />
        </DropdownMenu.ItemIndicator>
      </span>
      {children}
    </DropdownMenu.RadioItem>
  )
}

function MenuLabel({ className, ...props }: DropdownMenu.DropdownMenuLabelProps) {
  const { label } = menuChrome()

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
  RadioGroup: MenuRadioGroup,
  RadioItem: MenuRadioItem,
  Label: MenuLabel,
})
