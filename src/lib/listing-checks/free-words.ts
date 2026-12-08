/**
 * The translated list of words for "free of charge", from the one comma-separated string a
 * translator writes (`submit.misplaced.free_words`). Most locales write ", " between words, so each
 * word is trimmed and an empty one dropped.
 *
 * ⚠ Its own file, not `detect.ts`: the form reads it eagerly, and the checks load lazily.
 */
export const parseFreeWords = (list: string): string[] =>
  list
    .split(',')
    .map((word) => word.trim())
    .filter(Boolean)
