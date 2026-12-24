import { type ComponentProps, type MouseEvent, type ReactNode } from 'react'
import { Link as RouterLink, useLocation } from 'react-router'
import { ArrowUpRight } from 'lucide-react'

import { tv, type VariantProps } from '@/styles/tv'
import { rememberCamera } from '@/config/store'
import { atlasError, reportInternalError } from '@/lib/report'
import { atlasPushState, hasAllowedScheme, isSafeHref } from '@/lib/shape'

const link = tv({
  // `touch-target` is what gives a line of link text a 44px tap area on a touch screen,
  // without changing where it sits in the line (#432).
  base: 'touch-target relative inline-flex items-center gap-1 rounded-lg focus-ring transition-opacity hover:opacity-hover',
  variants: {
    // ⚠ Step 11, the ramp's readable TEXT step, never the bare token, which is step 9 — a
    // solid-background colour. `text-contrast` measured 3.22:1 on the light background (#432).
    color: {
      primary: 'text-primary-11',
      neutral: 'text-inherit',
    },
    // No `size` variant: a link sizes with the text it sits in. Callers that need
    // a different size set it on the surrounding block.
  },
})

type LinkVariants = VariantProps<typeof link>

type LinkColor = {
  /** Whether it takes the primary text colour or the surrounding text's. */
  color?: LinkVariants['color']
}

export type LinkProps = Omit<ComponentProps<'a'>, 'color' | 'href'> &
  LinkVariants &
  LinkColor & {
    /** The destination: a site path, or a full URL. */
    href: string
    /** Forces a plain anchor that opens in a new tab. */
    isExternal?: boolean
    /** Adds a trailing arrow glyph. */
    showAnchorIcon?: boolean
    children?: ReactNode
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

// Link takes a ref because it serves as a whole-card hit target (EventListItem,
// ListItem). It is the only atom rendering an interactive element that a caller
// could not otherwise reach, for example to scroll a highlighted card into view.
/**
 * The app's link. A site path routes client-side through react-router; an external URL, or
 * anything with `target="_blank"`, renders a plain anchor with a safe `rel`. An unsafe `href`
 * is refused and drawn as text. `neutral` takes the colour of the text around it, `primary` stands out. For a call to
 * action that looks like a button, use `Button` with an `href` instead.
 */
export function Link({
  href,
  color = 'neutral',
  isExternal,
  showAnchorIcon,
  className,
  target,
  rel,
  children,
  ref,
  ...props
}: LinkProps) {
  const classes = link({ color, className })
  const icon = showAnchorIcon ? <ArrowUpRight className="inline-block h-[1em] w-[1em]" /> : null
  // One name means "the caller asked for the external treatment". So the
  // three places that consult it cannot drift into subtly different
  // spellings.
  const wantsNewTab = isExternal || target === '_blank'

  // The shared gate, `isSafeHref` (`lib/shape/href.ts`), matters especially here because BOTH
  // branches below put the string on a plain anchor — react-router renders an absolute `to`
  // verbatim, so a `javascript:` string would execute in the HOST page's realm. **The href alone
  // decides it, before any flag**: in one expression with the scheme test, either flag skipped it.
  if (!isSafeHref(href)) {
    // `atlasError`, not a bare `Error`: `classifyError` guesses at an unclassified failure and
    // ends on `navigator.onLine`, so an offline viewer's refusal classified as `offline`, which
    // `REPORTED_KINDS` withholds from the reporter. It has nothing to do with connectivity.
    reportInternalError(atlasError('unknown', `Refusing to link to ${href}`), 'Link')

    return <span className={classes}>{children}</span>
  }

  // A scheme URL cannot be client-routed, so it takes the plain anchor. This
  // is a RENDERING question, asked of the shared module, so the atom keeps
  // no second copy of the scheme list.
  if (hasAllowedScheme(href) || wantsNewTab) {
    return (
      <a
        ref={ref}
        className={classes}
        href={href}
        rel={rel ?? (wantsNewTab ? 'noopener noreferrer' : undefined)}
        target={target ?? (wantsNewTab ? '_blank' : undefined)}
        {...props}
      >
        {children}
        {icon}
      </a>
    )
  }

  return (
    <InternalLink ref={ref} className={classes} href={href} rel={rel} target={target} {...props}>
      {children}
      {icon}
    </InternalLink>
  )
}
