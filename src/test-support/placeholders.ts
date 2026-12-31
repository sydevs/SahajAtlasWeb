/**
 * The `%{…}` names one string interpolates, sorted and deduplicated.
 *
 * ⚠ **Ruby-style delimiters, because SahajCloud stores the copy in that form** — i18next's own
 * `{{…}}` resolves to nothing here (`docs/rules/i18n-and-state.md`). Two specs hold a string's
 * names against another list: each translation against its English (`config/a11y/a11y.test.ts`),
 * and each declared default against what its `t()` call site passes (`config/translations.test.ts`).
 */
export const placeholderNames = (text: string): string[] =>
  [...new Set([...text.matchAll(/%\{(\w+)\}/g)].map((match) => match[1]))].sort()
