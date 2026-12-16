import createDOMPurify from 'dompurify'

/**
 * The only tags CMS-authored event prose may render as. Must stay a superset of
 * what `lexicalToHtml` (`@/lib/shape`) emits. All six heading levels, because the
 * serializer passes any `h1` through `h6`; `b` and `i`, because the CMS's own
 * editor offers them though the serializer does not emit them.
 */
const ALLOWED_TAGS = [
  'p',
  'b',
  'i',
  'em',
  'strong',
  'a',
  'ul',
  'ol',
  'li',
  'del',
  'br',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
]

const DOMPurify = createDOMPurify(window)

// `target` survives the allowlist (ADD_ATTR below), so this hook decides what a
// host-authored one may mean. Forcing the safe rel on `_blank` stops prose reverse-
// tabnabbing through `window.opener`; dropping every other value matters most for
// `_top` and `_parent`, which aim at the frame containing us — `noopener` does not.
DOMPurify.addHook('afterSanitizeAttributes', (node) => {
  if (node.tagName !== 'A' || !node.hasAttribute('target')) return

  if (node.getAttribute('target')?.toLowerCase() === '_blank') {
    node.setAttribute('target', '_blank')
    node.setAttribute('rel', 'noopener noreferrer')
  } else {
    node.removeAttribute('target')
  }
})

/**
 * Sanitize one event description for `dangerouslySetInnerHTML`.
 *
 * The config is an allowlist, and nothing else. It once also passed
 * `USE_PROFILES: { html: true }`, which **replaces** `ALLOWED_TAGS` rather than
 * narrowing it, so the effective policy was the full HTML profile and the list
 * above did nothing. Re-verified against dompurify 3.4.16; the precedence has
 * not changed between 3.2.x and 3.4.x, so removing the option is the fix.
 */
export function sanitizeDescription(html: string): string {
  return DOMPurify.sanitize(html, {
    ALLOWED_TAGS,
    ALLOWED_ATTR: ['href'],
    // Adds to `ALLOWED_ATTR` instead of replacing it, and applies to every allowed
    // tag — the hook above is what makes it anchor-only, so keep its `tagName` guard.
    // `target` is not a URI attribute, so a `javascript:` href is still rejected, and
    // the string-array form is not the predicate form GHSA-cjmm-f4jc-qw8r reported.
    ADD_ATTR: ['target'],
    // Both default to **true** and are independent of `ALLOWED_ATTR`, so each must be
    // named off. `data-vaul-*` drives the drawer this prose renders in, and
    // `aria-live="assertive"` on a host page can hijack announcements the host owns.
    ALLOW_DATA_ATTR: false,
    ALLOW_ARIA_ATTR: false,
  })
}
