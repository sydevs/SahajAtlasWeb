import { type ComponentProps, type ReactNode } from 'react'

import { tv, type VariantProps } from '@/styles/tv'
import { type ColorRole, type IconType } from '@/components/atoms/props'
import { Glyph, SpinnerGlyph } from '@/components/atoms/Icons'
import { Tooltip } from '@/components/atoms/Tooltip'

/**
 * The shared control surface. It holds the colour × variant matrix, the size
 * scale, the corner radius, and the icon-only sizing. It is exported because it
 * skins more than one component: Button applies it to its own root, and `Link` applies it when
 * it looks like a button. Sharing one recipe keeps
 * `color`, `variant`, `size`, and `radius` meaning the same thing everywhere.
 *
 * The matrix uses literal classes, not classes built at runtime. Tailwind's
 * scanner can only see literal classes.
 */
export const controlSurface = tv({
  base: 'inline-flex items-center justify-center gap-2 font-medium whitespace-nowrap transition-[background,color,opacity]',
  variants: {
    color: { primary: '', secondary: '', contrast: '', neutral: '', current: '' },
    variant: {
      solid: '',
      flat: '',
      bordered: 'border bg-transparent',
      /** No surface shows until hovered. Toolbar and header controls must recede. */
      ghost: 'bg-transparent',
      /**
       * A control over the map or the page — "Expand map", "Close map": the app's own opaque
       * surface, and a shadow lifting it off whatever moves behind it.
       */
      floating: 'border bg-background shadow-lg',
      /** Text that reads as a link, in a line of copy or a short stack of ways out. */
      link: 'bg-transparent hover:underline',
    },
    /**
     * ⚠ `sm` and `md` are drawn at 44px on a touch screen, the tap floor (#432) — a real
     * height, not the base's invisible `touch-target` area, because controls of this size sit
     * in rows (a header's four, the calendar's nav pair at a 2px gap) and two invisible areas
     * that meet take each other's pixels, leaving both short. `lg` is already past the floor.
     */
    size: {
      /** The small dismiss control: no box of its own, only the glyph and its 44px tap area. */
      xs: '',
      sm: 'h-8 px-3 text-sm pointer-coarse:h-11',
      md: 'h-10 px-4 text-sm pointer-coarse:h-11',
      lg: 'h-12 px-6 text-base',
    },
    /**
     * Corner radius. It matches the Chip atom's vocabulary. `sm` is the 8px corner every
     * control inside the panel shares. `full` is fully round. This is independent of the
     * content, so a label button can be a pill, and an icon-only button can be a circle.
     */
    radius: {
      sm: 'rounded-lg',
      full: 'rounded-full',
    },
    /**
     * For a control whose whole content is a glyph: no horizontal padding, width squared
     * against the size scale. `shrink-0` because these sit in flex header rows beside long
     * titles, where the default flex-shrink squashes the square and the hover surface with
     * it. Independent of `radius` — a square icon button asks for `radius: 'sm'`.
     */
    iconOnly: { true: 'shrink-0 px-0', false: '' },
  },
  compoundVariants: [
    // solid: a dark brand background with WHITE text in light mode — even a pale secondary
    // seed still reads against white. `floating` shares this row: primary is the one call to
    // action over a map, so it is filled rather than bordered, and `border-transparent` is
    // inert on `solid`, which draws no border.
    {
      color: 'primary',
      variant: ['solid', 'floating'],
      class:
        'border-transparent bg-primary-12 text-white hover:bg-primary-11 dark:bg-primary-9 dark:text-primary-foreground dark:hover:bg-primary-10',
    },
    {
      color: 'secondary',
      variant: 'solid',
      class:
        'bg-secondary-12 text-white hover:bg-secondary-11 dark:bg-secondary-9 dark:text-secondary-foreground dark:hover:bg-secondary-10',
    },
    {
      color: 'contrast',
      variant: 'solid',
      class:
        'bg-contrast-12 text-white hover:bg-contrast-11 dark:bg-contrast-9 dark:text-contrast-foreground dark:hover:bg-contrast-10',
    },
    // ⚠ `gray-12`, not `gray-9`: a mid grey carries its own `gray-1` label at 3.24:1 in light
    // and 3.7:1 in dark, both under the floor. This is also what the three brand solids above
    // already do — step 12 in light, with the ramp's own on-colour (#432).
    { color: 'neutral', variant: 'solid', class: 'bg-gray-12 text-gray-1 hover:bg-gray-11' },
    // flat (soft tint)
    {
      color: 'primary',
      variant: 'flat',
      class: 'bg-primary-3 text-primary-11 hover:bg-primary-4 active:bg-primary-5',
    },
    {
      color: 'secondary',
      variant: 'flat',
      class: 'bg-secondary-3 text-secondary-11 hover:bg-secondary-4 active:bg-secondary-5',
    },
    {
      color: 'contrast',
      variant: 'flat',
      class: 'bg-contrast-3 text-contrast-11 hover:bg-contrast-4 active:bg-contrast-5',
    },
    {
      color: 'neutral',
      variant: 'flat',
      class: 'bg-gray-3 text-gray-12 hover:bg-gray-4 active:bg-gray-5',
    },
    // bordered (outline): a colour's border matches its icon and text, at the ramp's readable
    // step. Neutral takes the light border step instead: a row of neutral outlines (the filter
    // toolbar) read as heavy at step 12, beside text that keeps it.
    {
      color: 'primary',
      variant: 'bordered',
      class: 'border-primary-11 text-primary-11 hover:bg-primary-3',
    },
    {
      color: 'secondary',
      variant: 'bordered',
      class: 'border-secondary-11 text-secondary-11 hover:bg-secondary-3',
    },
    {
      color: 'contrast',
      variant: 'bordered',
      class: 'border-contrast-11 text-contrast-11 hover:bg-contrast-3',
    },
    { color: 'neutral', variant: 'bordered', class: 'border-gray-6 text-gray-12 hover:bg-gray-3' },
    // floating: the app's surface, with the ramp's border step (7) rather than its text step,
    // since the surface and the shadow already set these apart; neutral takes the divider every
    // other app border uses. `primary` is filled instead, in the solid row above.
    {
      color: 'secondary',
      variant: 'floating',
      class: 'border-secondary-7 text-secondary-11 hover:bg-secondary-3',
    },
    {
      color: 'contrast',
      variant: 'floating',
      class: 'border-contrast-7 text-contrast-11 hover:bg-contrast-3',
    },
    // ⚠ The glyph rests at step 11 and darkens on hover, the same pair the `ghost` row below
    // uses. The two are one set of neutral controls, so a step of their own here would rest the
    // same kind of control at two different weights.
    {
      color: 'neutral',
      variant: 'floating',
      class: 'border-divider text-gray-11 hover:bg-gray-3 hover:text-foreground',
    },
    // ghost (surface only on hover)
    { color: 'primary', variant: 'ghost', class: 'text-primary-11 hover:bg-primary-3' },
    { color: 'secondary', variant: 'ghost', class: 'text-secondary-11 hover:bg-secondary-3' },
    { color: 'contrast', variant: 'ghost', class: 'text-contrast-11 hover:bg-contrast-3' },
    // The drawer header's controls stay subtle until hovered, then reach full
    // contrast. This makes close, list-toggle, and filter read as one set.
    {
      color: 'neutral',
      variant: 'ghost',
      class: 'text-gray-11 hover:bg-primary-3 hover:text-foreground',
    },
    { color: 'primary', variant: 'link', class: 'text-primary-11' },
    { color: 'secondary', variant: 'link', class: 'text-secondary-11' },
    { color: 'contrast', variant: 'link', class: 'text-contrast-11' },
    { color: 'neutral', variant: 'link', class: 'text-foreground' },
    // ⚠ Dimmed only as far as 3:1 allows on a tinted fill: 3.2:1 at 80% in light mode, 2.3:1 at
    // 60% (#432). Opacity is also what hover does, so the `focus-ring` is what tells a keyboard
    // user where they are (#102).
    {
      color: 'current',
      class: 'bg-transparent opacity-80 hover:opacity-100 focus-visible:opacity-100',
    },
    // A link has no surface to size, so it sits on the line like text. The base's `touch-target`
    // still gives it the 44px tap area on a touch screen.
    { variant: 'link', class: 'h-auto px-0 pointer-coarse:h-auto' },
    // Icon-only controls are square. The width tracks the height from the size
    // scale. So the control stays square, and the circle stays round, at every size.
    { iconOnly: true, size: 'sm', class: 'w-8 pointer-coarse:w-11' },
    { iconOnly: true, size: 'md', class: 'w-10 pointer-coarse:w-11' },
    { iconOnly: true, size: 'lg', class: 'w-12' },
    // Icon-only bordered controls keep a slightly heavier 1.5px outline. A 1px
    // hairline looks like a rendering artifact around a small circle. Labelled
    // bordered buttons stay at 1px.
    { iconOnly: true, variant: 'bordered', class: 'border-[1.5px]' },
  ],
  // eslint-disable-next-line no-restricted-syntax -- a recipe several components share has no signature of its own to hold a default
  defaultVariants: {
    color: 'neutral',
    variant: 'solid',
    size: 'md',
    radius: 'sm',
    iconOnly: false,
  },
})

const button = tv({
  extend: controlSurface,
  base: [
    'focus-ring',
    'disabled:pointer-events-none disabled:opacity-disabled',
    // ⚠ This covers WIDTH, and only width — the heights above are drawn, and `pointer-coarse:w-11`
    // reaches the icon-only pair alone. A short label is what is left: `sm` reading "sm" draws
    // 43px wide and measured 43 without this, so the gate caught its removal (#432).
    'touch-target relative',
  ],
})

type ButtonVariants = VariantProps<typeof button>

type ButtonLook = {
  /** The palette role that tints it. `current` is for an `Alert` or `Chip`'s dismiss button: it takes the text colour of the surface it sits on. */
  color?: ColorRole | 'current'
  /** How much surface it draws. */
  variant?: ButtonVariants['variant']
  /** Its height and padding. Every size is at least 44px tall on a touch screen. `xs` is for an `Alert` or `Chip`'s dismiss button. */
  size?: ButtonVariants['size']
  /** Its corners: the panel's shared 8px, or fully round. */
  radius?: ButtonVariants['radius']
}

/** Content: a label with an optional glyph before it, or the glyph alone with the label as its hint. */
type ButtonContent =
  | {
      /** The label. A string truncates with an ellipsis when the control is too narrow for it. */
      children: ReactNode
      /** A glyph drawn before the label, at the size that goes with `size`. */
      icon?: IconType
      /** Draws the glyph alone. The label becomes its tooltip and its screen-reader name. */
      iconOnly?: false
    }
  // The label is the name, so a second one could only contradict the hint a sighted viewer reads.
  | { children: string; icon: IconType; iconOnly: true; 'aria-label'?: never }

export type ButtonProps = ButtonLook &
  ButtonContent & {
    /** Shows a spinner while the action it started runs. It takes the icon's place. */
    loading?: boolean
    /** Fills a toolbar control that holds an answer, such as a filter with one chosen. It says nothing to a screen reader: a toggle still sets `aria-pressed` itself. */
    selected?: boolean
  } & Omit<ComponentProps<'button'>, 'color' | 'children'>

/** Where a row of toolbar controls sits: in a view's toolbar, or floating over the map. */
export type ToolbarVariant = 'inline' | 'floating'

const TOOLBAR_LOOK = {
  floating: { variant: 'floating', size: 'md', radius: 'full' },
  inline: { variant: 'bordered', size: 'sm', radius: 'full' },
  header: { variant: 'ghost', size: 'sm' },
} as const

/**
 * A toolbar control's look on each surface: a pill lifted off the map, a smaller, unlifted one
 * beside a toolbar's own controls, or a drawer header's quiet icon.
 */
export const toolbarButton = <Surface extends keyof typeof TOOLBAR_LOOK>(surface: Surface) =>
  TOOLBAR_LOOK[surface]

// The glyph's font size, which is its edge: one per `size`, a step larger when no label sits
// beside it. A call site changes one glyph with `icon:text-[Npx]` on the control's `className`.
const GLYPH_SIZE = {
  labelled: { xs: 'text-[14px]', sm: 'text-[18px]', md: 'text-[18px]', lg: 'text-[20px]' },
  only: { xs: 'text-[14px]', sm: 'text-[20px]', md: 'text-[20px]', lg: 'text-[24px]' },
} as const
const SPINNER_SIZE = {
  xs: 'text-[14px]',
  sm: 'text-[20px]',
  md: 'text-[20px]',
  lg: 'text-[32px]',
} as const

type ControlContentProps = {
  children?: ReactNode
  icon?: IconType
  size: NonNullable<ButtonVariants['size']>
  /** Draws the spinner where the glyph goes, and before a label that has none. */
  loading?: boolean
}

/**
 * What a control draws inside: its glyph at the size that goes with `size`, or the spinner in its
 * place, then the label. A string label is wrapped so it truncates without clipping the control's
 * touch target. Shared with `Link`, which can look like a button.
 */
export function ControlContent({
  children,
  icon: Icon,
  size,
  loading = false,
}: ControlContentProps) {
  const iconOnly = Icon != null && (children == null || children === false)
  const glyph = Icon && (
    <Glyph className={GLYPH_SIZE[iconOnly ? 'only' : 'labelled'][size]} icon={Icon} />
  )

  return (
    <>
      {/* The spinner takes the glyph's place, and precedes a label that has none. */}
      {loading ? <Glyph className={SPINNER_SIZE[size]} icon={SpinnerGlyph} /> : glyph}
      {typeof children === 'string' ? (
        <span className="min-w-0 truncate literal-count">{children}</span>
      ) : (
        children
      )}
    </>
  )
}

// Button takes a ref so Radix `asChild` slots and floating-ui popover triggers can attach theirs.
// It carries `data-vaul-no-drag`: vaul reads a tap with any movement as a drag and swallows the
// click. ⚠ The defaults are written here, where the Docs page reads them, and repeat
// `controlSurface`'s own `defaultVariants`, which its other callers still rely on.
/**
 * The app's one control, a `<button>`: it runs an action. `solid` is a screen's main action,
 * `flat` and `bordered` are secondary, `ghost` is for toolbars and headers, `floating` sits over
 * the map, and `link` reads as text. For anything that navigates, use `Link`, which takes the same
 * looks.
 */
export function Button({
  children,
  icon: Icon,
  color = 'neutral',
  variant = 'solid',
  size = 'md',
  radius = 'sm',
  iconOnly = false,
  loading = false,
  selected = false,
  disabled,
  type = 'button',
  className,
  ...props
}: ButtonProps) {
  // Holding an answer it fills in primary: an outline fills solid, the others take primary's row.
  const classes = button({
    color: selected ? 'primary' : color,
    variant: selected && variant === 'bordered' ? 'solid' : variant,
    size,
    radius,
    iconOnly,
    className,
  })
  // Alone, the glyph is named by the label it does not draw.
  const name = iconOnly && typeof children === 'string' ? children : undefined

  const control = (
    <button
      data-vaul-no-drag
      aria-busy={loading || undefined}
      aria-label={name}
      className={classes}
      disabled={disabled || loading}
      type={type}
      {...props}
    >
      <ControlContent icon={Icon} loading={loading} size={size}>
        {iconOnly ? undefined : children}
      </ControlContent>
    </button>
  )

  return name ? <Tooltip text={name}>{control}</Tooltip> : control
}
