import { describe, expect, it } from 'vitest'

import { FONT_FAMILY, fontFaceCss } from './fonts'

// This is the one stylesheet of ours that reaches the host document WITHOUT passing through the
// build's scoping pass — assembled at runtime, so `assert-css-scoped` never sees it (issue #91),
// and `@font-face` carries no selector and so cannot be scoped. What has to hold instead is
// asserted here, so the single exemption from the invariant is mechanical.
/** The typefaces in play, by the stem fontsource puts in every one of its filenames. */
const TYPEFACES = ['rethink-sans', 'raleway', 'manrope', 'noto-sans-kannada']

/** Each `U+` token of a block's `unicode-range`, as inclusive `[from, to]` codepoint pairs. */
const codepointRanges = (block: string) =>
  (block.match(/unicode-range:([^}]+)/)?.[1] ?? '').split(',').map((token) => {
    const [from, to] = token.trim().replace(/^U\+/, '').split('-')

    return [parseInt(from, 16), parseInt(to ?? from, 16)] as const
  })

describe('fontFaceCss', () => {
  const css = fontFaceCss()
  const blocks = css.split('@font-face').filter((part) => part.trim())

  it('emits nothing but @font-face blocks', () => {
    expect(blocks).toHaveLength(5)
    expect(css.trimStart().startsWith('@font-face')).toBe(true)
    // No selector anywhere: a rule here would land in the host page unscoped.
    expect(css).not.toMatch(/}\s*[^@{}\s][^{}]*\{/)
  })

  it('claims our own family, never a plain typeface name', () => {
    // @font-face is document-global and ours is registered last, so declaring a plain name
    // would override that face on a host page self-hosting the same typeface. Both
    // typefaces here are affected: the Cyrillic face must not ship as `Raleway` either.
    expect(FONT_FAMILY).toBe('Atlas Rethink Sans')
    expect(css.match(/font-family:'([^']+)'/g)).toEqual(
      Array(5).fill(`font-family:'${FONT_FAMILY}'`),
    )
  })

  // Rethink Sans has no Cyrillic subset, so ru/uk would fall back to the visitor's system
  // sans on a straight swap. Raleway's Cyrillic face is kept and claims that range under
  // the same family name, which is the whole reason two typefaces are in play.
  it('still serves Cyrillic, from the retained Raleway face', () => {
    const cyrillic = css.split('@font-face').find((block) => block.includes('U+0400-045F'))

    expect(cyrillic).toBeDefined()
    expect(cyrillic).toContain('raleway')
    // And the latin ranges come from the new typeface, not the old one.
    const latin = css.split('@font-face').find((block) => block.includes('U+2212'))

    expect(latin).toContain('rethink-sans')
  })

  // Rethink Sans is 400-800, Raleway and Noto Sans Kannada 100-900, Manrope 200-800. Declaring
  // a range a file does not have makes the browser synthesise the weight instead of
  // interpolating, which is why the weight is per-subset rather than one constant.
  it('declares each face its own weight axis', () => {
    const weights = css.match(/font-weight:([^;]+);/g)

    expect(weights).toEqual([
      'font-weight:400 800;',
      'font-weight:400 800;',
      'font-weight:100 900;',
      'font-weight:200 800;',
      'font-weight:100 900;',
    ])
  })

  // Greek (el) and Kannada (kn) are offered in production and are in neither typeface above,
  // so each gets a face of its own under the same family name (issue #763). The operator
  // publishes the language list, so nothing here fails when a script arrives unserved.
  it('serves Greek and Kannada, each from its own face', () => {
    expect(blocks.find((block) => block.includes('U+0370-0377'))).toContain('manrope')
    expect(blocks.find((block) => block.includes('U+0C80-0CF3'))).toContain('noto-sans-kannada')
  })

  // The faces share one family name, so the LAST range claiming a codepoint wins. Google's
  // Kannada subset also claims the zero-width joiners and the rupee sign, which the latin faces
  // already carry: left in, they would pull an 88 KB Kannada face onto a page of plain English.
  it('lets no two typefaces claim the same codepoint', () => {
    const faces = blocks.map((block) => ({
      typeface: TYPEFACES.find((stem) => block.includes(stem)),
      ranges: codepointRanges(block),
    }))

    // A face from some fifth typeface would otherwise be compared against nothing.
    expect(faces.filter(({ typeface }) => !typeface)).toEqual([])

    const shared = faces.flatMap((face, index) =>
      faces
        .slice(index + 1)
        .flatMap((other) =>
          face.typeface === other.typeface
            ? []
            : face.ranges.flatMap(([from, to]) =>
                other.ranges
                  .filter(([start, end]) => from <= end && start <= to)
                  .map(
                    ([start]) =>
                      `${face.typeface} and ${other.typeface} both claim U+${Math.max(from, start)
                        .toString(16)
                        .toUpperCase()}`,
                  ),
              ),
        ),
    )

    expect(shared).toEqual([])
  })

  it('subsets each face by unicode-range so only what is rendered is fetched', () => {
    expect(css.match(/unicode-range:/g)).toHaveLength(5)
    // Cyrillic (ru/uk) and latin-ext (cs/hu diacritics) are the two beyond plain latin
    // that the offered languages need. Which languages those are is the CMS's answer
    // since #198, not a directory listing here — see the warning in `fonts.ts`.
    expect(css).toContain('U+0400-045F')
    expect(css).toContain('U+1E00-1E9F')
  })

  it('asks for no third-party origin', () => {
    expect(css).not.toContain('fonts.googleapis.com')
    expect(css).not.toContain('fonts.gstatic.com')
  })
})
