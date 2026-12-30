import { type ComponentProps, type MouseEvent, type ReactNode } from 'react'
import { Link as RouterLink, useLocation } from 'react-router'
import { ArrowUpRight } from 'lucide-react'

import { tv, type VariantProps } from '@/styles/tv'
import { ControlContent, controlSurface } from '@/components/atoms/Button'
import { type ColorRole, type IconType } from '@/components/atoms/props'
import { rememberCamera } from '@/config/store'
import { atlasError, reportInternalError } from '@/lib/report'
import { atlasPushState, hasAllowedScheme, isSafeHref } from '@/lib/shape'

// A link in a line of copy: it takes the text around it, or the primary text colour.
const textLink = tv({
  // `touch-target` is what gives a line of link text a 44px tap area on a touch screen,
  // without changing where it sits in the line (#432).
  base: 'touch-target relative inline-flex items-center gap-1 rounded-lg focus-ring transition-opacity hover:opacity-hover',
  variants: {
    // ⚠ Step 11, the ramp's readable TEXT step, never the bare token, which is step 9 — a
    // solid-background colour. `text-contrast` measured 3.22:1 on the light background (#432).
    color: {
      primary: 'text-primary-11',
      secondary: 'text-secondary-11',
      contrast: 'text-contrast-11',
      neutral: 'text-inherit',
    },
  },
})

// A link that looks like a Button: the shared control surface, with the Button's focus ring and
// its 44px tap area.
const buttonLink = tv({ extend: controlSurface, base: 'touch-target relative focus-ring' })

type LinkVariants = VariantProps<typeof buttonLink>

export type LinkProps = Omit<ComponentProps<'a'>, 'color' | 'href' | 'target'> & {
  /** The link's text. */
  children?: ReactNode
  /** A glyph drawn before the label, for a link with a `variant`. */
  icon?: IconType
  /** The destination: a site path, or a full URL. */
  href: string
  /** The palette role that tints it. `neutral` takes the surrounding text's colour. */
  color?: ColorRole
  /** Draws it as a Button of this look, for a call to action that navigates. */
  variant?: LinkVariants['variant']
  /** Its height and padding, as a Button's. Only with a `variant`. */
  size?: Exclude<LinkVariants['size'], 'xs'>
  /** Its corners, as a Button's. Only with a `variant`. */
  radius?: LinkVariants['radius']
  /** Opens a new tab, with a safe `rel` and a trailing arrow, for a destination off the site. */
  external?: boolean
  /** Leaves out the arrow of an `external` link, which still opens a new tab. */
  unmarked?: boolean
}

// The internal, client-routed branch, in its own component so its router hooks run only when the
// target is internal — an external Link is a plain <a> and needs no Router context. Every push
// stamps an incrementing `state.depth`, so the drawer stack's `dismiss` can go chronologically
// back, and remembers the current camera under the outgoing entry so back restores the viewport.
function InternalLink({
  href,
  onClick,
  children,
  ref,
  ...props
}: Omit<ComponentProps<'a'>, 'href'> & { href: string }) {
  const location = useLocation()

  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    rememberCamera(location.key)
    onClick?.(event)
  }

  return (
    <RouterLink
      ref={ref}
      state={atlasPushState(location)}
      to={href}
      onClick={handleClick}
      {...props}
    >
      {children}
    </RouterLink>
  )
}

const NEW_TAB = { target: '_blank', rel: 'noopener noreferrer' }

export type LinkAnchorProps = Omit<ComponentProps<'a'>, 'href' | 'target'> & {
  href: string
  /** Opens a new tab with a safe `rel`. */
  external?: boolean
}

/**
 * The anchor under `Link`, with no skin and no arrow: for a surface that draws its own, such as a
 * `Menu` row. A site path routes client-side through react-router; a scheme URL, or anything
 * `external`, is a plain anchor. An unsafe `href` is refused and drawn as text. Prefer `Link`.
 */
export function LinkAnchor({ href, external, rel, children, ref, ...props }: LinkAnchorProps) {
  // The shared gate, `isSafeHref` (`lib/shape/href.ts`), matters especially here because BOTH
  // branches below put the string on a plain anchor — react-router renders an absolute `to`
  // verbatim, so a `javascript:` string would execute in the HOST page's realm. **The href alone
  // decides it, before any flag**: in one expression with the scheme test, either flag skipped it.
  if (!isSafeHref(href)) {
    // `atlasError`, not a bare `Error`: `classifyError` guesses at an unclassified failure and
    // ends on `navigator.onLine`, so an offline viewer's refusal classified as `offline`, which
    // `REPORTED_KINDS` withholds from the reporter. It has nothing to do with connectivity.
    reportInternalError(atlasError('unknown', `Refusing to link to ${href}`), 'Link')

    return <span className={props.className}>{children}</span>
  }

  // A scheme URL cannot be client-routed, so it takes the plain anchor. This
  // is a RENDERING question, asked of the shared module, so the atom keeps
  // no second copy of the scheme list.
  if (hasAllowedScheme(href) || external) {
    return (
      <a ref={ref} href={href} {...(external ? NEW_TAB : { rel })} {...props}>
        {children}
      </a>
    )
  }

  return (
    <InternalLink ref={ref} href={href} rel={rel} {...props}>
      {children}
    </InternalLink>
  )
}

// Link takes a ref because it serves as a whole-card hit target (EventCard,
// ListItem). It is the only atom rendering an interactive element that a caller
// could not otherwise reach, for example to scroll a highlighted card into view.
// ⚠ The defaults are written here, where the Docs page reads them.
/**
 * Anything that navigates: a site path routes in the app, a full URL is a plain anchor, and an
 * unsafe `href` is drawn as text. A text link by default; a `variant` draws it as a Button, for
 * a call to action. For an action that does not navigate, use `Button`.
 */
export function Link({
  children,
  icon,
  color = 'neutral',
  variant,
  size = 'md',
  radius = 'sm',
  href,
  external = false,
  unmarked = false,
  className,
  ref,
  ...props
}: LinkProps) {
  const arrowGlyph = external && !unmarked && (
    <ArrowUpRight aria-hidden className="inline-block h-[1em] w-[1em] shrink-0" />
  )
  const classes = variant
    ? buttonLink({ color, variant, size, radius, className })
    : textLink({ color, className })

  return (
    <LinkAnchor ref={ref} className={classes} external={external} href={href} {...props}>
      {variant ? (
        <ControlContent icon={icon} size={size}>
          {arrowGlyph ? (
            // One box with the label, so a control that stacks its glyph over its label (an
            // event's action tiles) keeps the arrow on the label's line.
            <span className="flex min-w-0 items-center gap-1">
              <span className="min-w-0 truncate literal-count">{children}</span>
              {arrowGlyph}
            </span>
          ) : (
            children
          )}
        </ControlContent>
      ) : (
        <>
          {children}
          {arrowGlyph}
        </>
      )}
    </LinkAnchor>
  )
}
