/**
 * How the widget reads a boolean setting, wherever it comes from. Its own module because it is not
 * about privacy and never was: `map` is the only caller left, and it is a layout choice (#149).
 *
 * **The rule: only the exact strings `false` and `0` switch something off.** Anything else —
 * absent, empty, `true`, `no`, `FALSE` — leaves the feature ON, because a setting nobody wrote
 * must never silently disable a flow the host relies on. `docs/embedding.md` states it for hosts.
 *
 * The loader carries its own copy, in `src/loader/config.ts`, because it must not import from the
 * widget at runtime; `src/loader/literals.test.ts` pins the two together.
 */
export const attributeEnabled = (value?: string | null): boolean =>
  value !== 'false' && value !== '0'
