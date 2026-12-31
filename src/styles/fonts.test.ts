import type { Config } from '@/types/payload/payload-types'

import { describe, expect, it } from 'vitest'

import { FONT_FAMILY, fontFaceCss } from './fonts'

// This is the one stylesheet of ours that reaches the host document WITHOUT passing through the
// build's scoping pass — assembled at runtime, so `assert-css-scoped` never sees it (issue #91),
// and `@font-face` carries no selector and so cannot be scoped. What has to hold instead is
// asserted here, so the single exemption from the invariant is mechanical.

/** The typefaces in play, by the stem fontsource puts in every one of its filenames. */
const TYPEFACES = ['rethink-sans', 'manrope', 'noto-sans-kannada'] as const

type Typeface = (typeof TYPEFACES)[number]

/**
 * Every locale SahajCloud defines, with a letter only its script writes and the typeface that must
 * draw it — `null` where none does and the fallback sans is accepted. Typed as `a11y.test.ts`'s own
 * set is, so a locale added upstream fails `pnpm typecheck` until somebody decides which it is.
 * `fi` and `kn` are named outright until `pnpm types:cms` brings them into `Config['locale']`.
 */
const SCRIPTS: Record<
  Exclude<Config['locale'], 'en-AU'> | 'fi' | 'kn',
  readonly [string, Typeface | null]
> = {
  bg: ['б', 'manrope'],
  cs: ['ě', 'rethink-sans'],
  de: ['ü', 'rethink-sans'],
  el: ['δ', 'manrope'],
  en: ['A', 'rethink-sans'],
  es: ['ñ', 'rethink-sans'],
  fa: ['ف', null],
  fi: ['ä', 'rethink-sans'],
  fr: ['é', 'rethink-sans'],
  hu: ['ő', 'rethink-sans'],
  hy: ['հ', null],
  it: ['à', 'rethink-sans'],
  kn: ['ಕ', 'noto-sans-kannada'],
  nl: ['e', 'rethink-sans'],
  pl: ['ł', 'rethink-sans'],
  'pt-BR': ['ã', 'rethink-sans'],
  ro: ['ș', 'rethink-sans'],
  ru: ['я', 'manrope'],
  tr: ['ı', 'rethink-sans'],
  uk: ['ї', 'manrope'],
}

/**
 * Which typeface ends up drawing each codepoint the family claims, by walking the blocks in order
 * and letting the last range win, as a browser does. `clashes` collects the codepoints two
 * different typefaces claimed on the way, and `malformed` any block with no range or no single
 * typeface — both of which would make every answer here vacuous.
 */
function faceClaims(blocks: string[]) {
  const claimed = new Map<number, Typeface>()
  const clashes: string[] = []
  const malformed: string[] = []

  for (const block of blocks) {
    const stems = TYPEFACES.filter((stem) => block.includes(stem))
    const range = block.match(/unicode-range:([^}]+)/)?.[1]

    if (stems.length !== 1 || !range) {
      malformed.push(block.slice(0, 80))
      continue
    }

    for (const token of range.split(',')) {
      const [from, to] = token.trim().replace(/^U\+/, '').split('-')

      for (let point = parseInt(from, 16); point <= parseInt(to ?? from, 16); point += 1) {
        const owner = claimed.get(point)

        if (owner && owner !== stems[0]) {
          clashes.push(`${owner} and ${stems[0]} both claim U+${point.toString(16).toUpperCase()}`)
        }

        claimed.set(point, stems[0])
      }
    }
  }

  return { claimed, clashes, malformed }
}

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
    // would override that face on a host page self-hosting the same typeface. Every typeface
    // here is affected: the Cyrillic and Greek faces must not ship as `Manrope` either.
    expect(FONT_FAMILY).toBe('Atlas Rethink Sans')
    expect(css.match(/font-family:'([^']+)'/g)).toEqual(
      Array(blocks.length).fill(`font-family:'${FONT_FAMILY}'`),
    )
  })

  // Rethink Sans has no Cyrillic subset, so bg/ru/uk would fall back to the visitor's system
  // sans without a second typeface. Manrope declares the identical range to the Raleway face it
  // retired, so Cyrillic and Greek cost one package between them rather than two (#763).
  it('serves Cyrillic from the face that serves Greek', () => {
    expect(blocks.find((block) => block.includes('U+0400-045F'))).toContain('manrope')
    // And the latin ranges come from Rethink Sans, which is the family's own typeface.
    expect(blocks.find((block) => block.includes('U+2212'))).toContain('rethink-sans')
  })

  // Every file's axis covers 400-800 and the widget asks for 400 to 700, so one range costs
  // nothing. Two is what costs: measured in Chromium, a face declaring Manrope's own 200-800
  // beside the others made the family match no face at all for latin text (issue #763).
  it('declares one weight range for the whole family', () => {
    expect(css.match(/font-weight:([^;]+);/g)).toEqual(
      Array(blocks.length).fill('font-weight:400 800;'),
    )
  })

  // Greek (el) and Kannada (kn) are in neither typeface above, so each gets a face of its own
  // under the same family name (issue #763). The Kannada range is the Kannada block and nothing
  // else: `fonts.ts` holds why every other codepoint Google's subset claims is dropped.
  it('serves Greek and Kannada, each from its own face', () => {
    expect(blocks.find((block) => block.includes('U+0370-0377'))).toContain('manrope')

    const kannada = blocks.find((block) => block.includes('noto-sans-kannada'))

    expect(kannada).toContain('unicode-range:U+0C80-0CF3}')
  })

  // The faces share one family name, so the LAST range claiming a codepoint wins. A codepoint two
  // typefaces claim is therefore drawn by whichever is declared later, and a page needing only the
  // other one still fetches it — which is how plain English would have pulled the 88 KB Kannada
  // face. Google claims a few in two of Rethink Sans's own subsets, and those are one typeface.
  it('lets no two typefaces claim the same codepoint', () => {
    const { clashes, malformed } = faceClaims(blocks)

    expect(malformed).toEqual([])
    expect(clashes).toEqual([])
  })

  // The prose warning this replaces named Greek, and Greek then shipped unserved for weeks
  // (#763). What an operator OFFERS is not readable here; what SahajCloud defines is.
  it('serves every locale SahajCloud defines, or records it as unserved', () => {
    const { claimed, malformed } = faceClaims(blocks)

    expect(malformed).toEqual([])
    expect(
      Object.entries(SCRIPTS)
        .filter(([, [letter, face]]) => (claimed.get(letter.codePointAt(0) ?? -1) ?? null) !== face)
        .map(([locale, [letter]]) => `${locale} (${letter})`),
    ).toEqual([])
  })

  it('subsets each face by unicode-range so only what is rendered is fetched', () => {
    expect(css.match(/unicode-range:/g)).toHaveLength(blocks.length)
    // Beyond plain latin: latin-ext (cs/hu/pl/ro diacritics), cyrillic (bg/ru/uk), greek (el)
    // and kannada (kn). `SCRIPTS` above is what holds that set against SahajCloud's locales.
    expect(css).toContain('U+0400-045F')
    expect(css).toContain('U+1E00-1E9F')
  })

  it('asks for no third-party origin', () => {
    expect(css).not.toContain('fonts.googleapis.com')
    expect(css).not.toContain('fonts.gstatic.com')
  })
})
