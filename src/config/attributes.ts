/**
 * How the widget reads a boolean setting, wherever it comes from. Its own module because it is not
 * about privacy and never was: `map`, `intro` and `collapse` are the callers left, and all three are
 * layout choices (#149).
 *
 * **A setting that changes the host's page is opt-in; one the host relies on is opt-out.** So the
 * two readers are not each other's negation, and `docs/embedding.md` states each for hosts.
 *
 * The loader carries its own copy of `attributeEnabled`, in `src/loader/config.ts`, because it must
 * not import from the widget at runtime; `src/loader/literals.test.ts` pins the two together.
 */

/**
 * **Only the exact strings `false` and `0` switch something off.** Anything else — absent, empty,
 * `true`, `no`, `FALSE` — leaves the feature ON, because a setting nobody wrote must never silently
 * disable a flow the host relies on.
 */
export const attributeEnabled = (value?: string | null): boolean =>
  value !== 'false' && value !== '0'

/**
 * **Only the exact strings `true` and `1` switch something on**, the reverse of `attributeEnabled`
 * and for the same reason read the other way: what the widget changes on the host's page (`intro`'s
 * line, `collapse`'s short lists) is theirs to ask for, so a misspelt value leaves it as it was.
 */
export const optedIn = (value?: string | null): boolean => value === 'true' || value === '1'
