/**
 * The parameters of a `Matrix` story: two settings crossed into one sheet, with nothing to change
 * (STORYBOOK.md).
 *
 * ⚠ The story also carries `tags: ['!manifest']`, written out in each file, which keeps the sheet
 * out of what agents read: Storybook reads tags from the source text, and does not follow a
 * spread or an import to find them.
 */
export const MATRIX_SHEET = { layout: 'padded', controls: { disable: true } } as const
