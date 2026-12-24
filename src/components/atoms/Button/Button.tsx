import { type ComponentProps, type ReactNode } from 'react'

import { tv, type VariantProps } from '@/styles/tv'
import { Spinner } from '@/components/atoms/Spinner/Spinner'
import { atlasError, reportInternalError } from '@/lib/report'
import { isSafeHref } from '@/lib/shape'

/**
 * The shared control surface. It holds the colour × variant matrix, the size
 * scale, the corner radius, and the icon-only sizing. It is exported because it
 * skins more than one component: Button applies it to its own root, and the
 * Fallbacks contact row skins a `Link` with it. Sharing one recipe keeps
 * `color`, `variant`, `size`, and `radius` meaning the same thing everywhere.
 *
 * The matrix uses literal classes, not classes built at runtime. Tailwind's
 * scanner can only see literal classes.
 */
export const controlSurface = tv({
  base: 'inline-flex items-center justify-center gap-2 font-medium whitespace-nowrap transition-[background,color,opacity]',
  variants: {
    color: { primary: '', secondary: '', contrast: '', neutral: '' },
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
    isIconOnly: { true: 'shrink-0 px-0', false: '' },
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
    // bordered (outline): the border matches the icon and text colour, at its
    // ramp's readable step. It is not a lighter divider tint.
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
    { color: 'neutral', variant: 'bordered', class: 'border-gray-12 text-gray-12 hover:bg-gray-3' },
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
    // A link has no surface to size, so it sits on the line like text. The base's `touch-target`
    // still gives it the 44px tap area on a touch screen.
    { variant: 'link', class: 'h-auto px-0 pointer-coarse:h-auto' },
    // Icon-only controls are square. The width tracks the height from the size
    // scale. So the control stays square, and the circle stays round, at every size.
    { isIconOnly: true, size: 'sm', class: 'w-8 pointer-coarse:w-11' },
    { isIconOnly: true, size: 'md', class: 'w-10 pointer-coarse:w-11' },
    { isIconOnly: true, size: 'lg', class: 'w-12' },
    // Icon-only bordered controls keep a slightly heavier 1.5px outline. A 1px
    // hairline looks like a rendering artifact around a small circle. Labelled
    // bordered buttons stay at 1px.
    { isIconOnly: true, variant: 'bordered', class: 'border-[1.5px]' },
  ],
  defaultVariants: {
    color: 'neutral',
    variant: 'solid',
    size: 'md',
    radius: 'sm',
    isIconOnly: false,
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

type ButtonOwnProps = ButtonVariants & {
  /** The palette role that tints it. */
  color?: ButtonVariants['color']
  /** How much surface it draws. */
  variant?: ButtonVariants['variant']
  /** Its height and padding. Every size is at least 44px tall on a touch screen. */
  size?: ButtonVariants['size']
  /** Its corners: the panel's shared 8px, or fully round. */
  radius?: ButtonVariants['radius']
  /** For a glyph with no label: squares the control. Needs an `aria-label`. */
  isIconOnly?: ButtonVariants['isIconOnly']
  /** Shows a spinner while the action it started runs. It replaces an icon-only glyph. */
  isLoading?: boolean
  children?: ReactNode
  className?: string
}

// This renders a real <button> by default, or an <a> when given an `href`. Each
// arm carries its own element props and keyboard semantics. `disabled` is
// omitted from the anchor arm on purpose. An <a> has no disabled state.
// Accepting the prop would still typecheck, but it would ship a fully clickable
// link, since the attribute is inert on an anchor. A disabled link-button should
// render as a <button> instead.
export type ButtonProps =
  | (ButtonOwnProps & Omit<ComponentProps<'button'>, 'color'>)
  | (ButtonOwnProps & {
      /** Makes it an `<a>`, for something that navigates. */
      href: string
    } & Omit<ComponentProps<'a'>, 'color' | 'disabled'>)

const SPINNER_SIZE = { sm: 'sm', md: 'sm', lg: 'md' } as const

// Button takes a ref so Radix `asChild` slots (Dialog.Trigger / Dialog.Close) and floating-ui
// popover triggers can attach theirs to the underlying element — it rides in each arm's own props,
// so no cast picks between the two elements. Both arms carry `data-vaul-no-drag`: vaul reads a tap
// with any movement as a drag and swallows the click.
// ⚠ The defaults are written here, where the Docs page reads them, and repeat
// `controlSurface`'s own `defaultVariants`, which its other callers still rely on.
/**
 * The app's one control: a `<button>`, or an `<a>` when given an `href`. `solid` is a screen's
 * main action, `flat` and `bordered` are secondary, `ghost` is for toolbars and headers,
 * `floating` sits over the map, and `link` reads as text. For a link in a line of copy, use the
 * `Link` atom.
 */
export function Button({
  color = 'neutral',
  variant = 'solid',
  size = 'md',
  radius = 'sm',
  isIconOnly = false,
  isLoading = false,
  children,
  className,
  ...props
}: ButtonProps) {
  const classes = button({ color, variant, size, radius, isIconOnly, className })
  const content = (
    <>
      {isLoading && <Spinner decorative color="current" size={SPINNER_SIZE[size]} />}
      {/* A glyph-only control has room for one glyph, so the spinner takes its place. */}
      {!(isLoading && isIconOnly) && children}
    </>
  )

  if ('href' in props && props.href != null) {
    const { href, target, rel, ...anchorProps } = props as { href: string } & ComponentProps<'a'>

    // The shared gate, `lib/shape/href.ts`, with the `Link` atom's failure mode rather than
    // a second one of its own. The `.ics` download never comes through here — `downloadIcs`
    // (`AddToCalendar`) builds its own `blob:` URL on a detached anchor — so keeping `blob:`
    // out of the allowed set costs it nothing.
    if (!isSafeHref(href)) {
      reportInternalError(atlasError('unknown', `Refusing to link to ${href}`), 'Button')

      // Like `Link`'s span, this one takes NO props: `aria-label`, `id` and `onClick` go the
      // way of `target` and `rel`, so an `isIconOnly` Button degrades to unnamed content.
      // Accepted because a refusal is a developer error, found in the report, not a state
      // the app must design around.
      return <span className={classes}>{content}</span>
    }

    return (
      <a
        data-vaul-no-drag
        aria-busy={isLoading || undefined}
        className={classes}
        href={href}
        rel={rel ?? (target === '_blank' ? 'noopener noreferrer' : undefined)}
        target={target}
        {...anchorProps}
      >
        {content}
      </a>
    )
  }

  const { disabled, type = 'button', ...buttonProps } = props as ComponentProps<'button'>

  return (
    <button
      data-vaul-no-drag
      aria-busy={isLoading || undefined}
      className={classes}
      disabled={disabled || isLoading}
      type={type}
      {...buttonProps}
    >
      {content}
    </button>
  )
}
