import type { TranslationTree } from '@/types'

/**
 * A translation tree as `[dotted key, text]` pairs.
 *
 * ⚠ **One walk, because the conventions it encodes are easy to get subtly different** — how a leaf
 * is coerced, how the trailing dot is trimmed, whether a `null` node recurses. Two specs read it:
 * `config/translations.test.ts` over the boot English, `config/a11y/a11y.test.ts` over each
 * screen-reader locale file.
 */
export const flattenCopy = (node: unknown, prefix = ''): [string, string][] =>
  typeof node === 'object' && node !== null
    ? Object.entries(node as TranslationTree).flatMap(([key, child]) =>
        flattenCopy(child, `${prefix}${key}.`),
      )
    : [[prefix.slice(0, -1), String(node)]]

/**
 * The `%{…}` names one string interpolates, in order, sorted.
 *
 * ⚠ **Ruby-style delimiters, because SahajCloud stores the copy in that form** — i18next's own
 * `{{…}}` resolves to nothing here (`docs/rules/i18n-and-state.md`). Repeats are kept, so a
 * translation naming one placeholder more often than its English does still fails `a11y.test.ts`.
 */
export const placeholderNames = (text: string): string[] =>
  [...text.matchAll(/%\{(\w+)\}/g)].map((match) => match[1]).sort()
