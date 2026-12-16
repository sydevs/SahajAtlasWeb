/**
 * One copy of the href gate, for every JSX `<a>` the app renders. Safety used to be asserted per
 * CALLER — the `Link` atom and the `Button` atom's href form each by provenance, which the next
 * component does not inherit — so the `Link` atom's own guard was lost and restored twice, and
 * #100 found `//evil.com` walking through an `href.startsWith('/')` test that read as correct.
 * `href.test.ts` pins the anchor inventory, so another cannot be added without meeting the gate.
 */

import { safePath } from './path'

/**
 * The only schemes allowed to reach an `<a href>`, case-INSENSITIVE: RFC 3986 and the WHATWG
 * parser read a scheme that way, and a case-sensitive test would degrade a `HTTPS://…` that
 * `SafeUrlSchema` (`types/event.ts`) or `validateWebUrl` (`lib/url.ts`) already passed. ⚠ That is
 * the `i` flag's argument, not a second gate — `webcal:` is an address we build (`lib/ics.ts`).
 */
const ALLOWED_SCHEME = /^(?:https?|mailto|tel|webcal):/i

/**
 * True when `href` names a scheme rather than a route. This is a RENDERING question, not a
 * safety one: it is what tells the `Link` atom to emit a plain `<a>` instead of routing the
 * string through react-router. Safety is `isSafeHref` — never substitute this for it, since
 * on its own it says nothing about a site-relative path.
 *
 * A protocol handler (`webcal:`) is one of these: the browser hands it to the operating
 * system, so react-router must never see it.
 */
export const hasAllowedScheme = (href: unknown): boolean =>
  typeof href === 'string' && ALLOWED_SCHEME.test(href)

/**
 * **The gate every href on a JSX `<a>` passes through**: true only for a safe site-relative route
 * — **`safePath`**, never a fresh leading-slash check, since a second definition is how a weaker
 * one gets born — or one of the four allowed schemes. Two things it deliberately does NOT promise:
 *
 * - **It judges the scheme, not the payload.** `tel:${event.contactPhone}` passes whatever the CMS
 *   put after the colon: no `tel:` or `mailto:` body executes or crosses an origin, so that is
 *   sound, but it is no reason to retire an upstream check on the value being concatenated.
 * - **Safe is not routable.** `/gb` passes at every anchor, but only `Link` routes it; on a
 *   `Button` it navigates the host document away (see `molecules/Fallbacks/FallbackPanel.tsx`).
 */
export const isSafeHref = (href: unknown): boolean =>
  typeof href === 'string' && (safePath(href) !== undefined || hasAllowedScheme(href))

/**
 * A dial link for a phone number as people write it. RFC 3966 allows no spaces in a `tel:` URI
 * and some dialers fail on them, so they go from the link and stay in the visible label.
 */
export const telHref = (phone: string): string => `tel:${phone.replace(/\s+/g, '')}`

/**
 * A WhatsApp chat link for a phone number as people write it, or undefined where the number is
 * not international: `wa.me` takes the country code and digits only, so a local number would
 * open a chat with somebody else. An extension (`x12`, `ext. 12`) is dropped, `00` reads as `+`,
 * and a bracketed trunk zero (`+44 (0)20`) goes, as it is never dialled from abroad.
 */
export const whatsappHref = (phone: string): string | undefined => {
  const number = phone
    .split(/\s*(?:x|ext\.?|#|;|,)\s*\d*\s*$/i)[0]
    .replace(/\(0\)/g, '')
    .trim()
    .replace(/^00/, '+')

  if (!number.startsWith('+')) return undefined

  const digits = number.replace(/\D/g, '')

  return digits.length >= 8 ? `https://wa.me/${digits}` : undefined
}
