import { describe, expect, it } from 'vitest'

import { readRepoSource } from '@/test-support/repo-source'

/**
 * The widget must not name itself in front of a visitor (#156): the atlas reads as the host's own
 * events feature, and one stray "Sahaj Atlas" undoes that on whatever screen carries it. The
 * enumeration IS the enforcement, as `href.test.ts` is for the app's JSX anchors — and the pattern
 * takes whitespace-or-nothing between the words, so a hyphenated identifier never matches.
 */
const BRAND = /sahaj\s*atlas|we\s?meditate/i

/**
 * The key declaration: every key's English, and the copy the widget boots with (#198, #559).
 *
 * ⚠ **One locale where it used to check ten** — the nine others live in the CMS, and English is the
 * source they translate from. ⚠ **The root `$comment` is dropped first, and only it**: it names the
 * repositories as a cross-repo sync pointer, which in scope would fail this check.
 */
const DECLARATION = 'src/config/translations/schema.json'

const declarationCopy = () => {
  const declared = JSON.parse(readRepoSource(DECLARATION))

  delete declared.$comment

  return JSON.stringify(declared)
}

/**
 * Source files that carry user-visible copy — a named list, because a walk of `src/**` would sweep
 * up console diagnostics, docblocks and the generated `wemeditate-web` enums until the noise got
 * the check disabled. ⚠ **Every entry stays a quoted repo-relative literal**, since
 * `scripts/select-unit-specs.mjs` resolves quoted specifiers to select this spec per edit (#289).
 */
const COPY_FILES = [
  'index.html',
  'src/App.tsx',
  'src/lib/ics.ts',
  'src/styles/fonts.ts',
  'src/components/organisms/Fallbacks/ErrorFallback.tsx',
  'src/components/organisms/Fallbacks/FallbackActions.tsx',
  'src/components/organisms/Fallbacks/FallbackAlert.tsx',
  'src/components/organisms/Fallbacks/FallbackRegion.tsx',
  'src/components/organisms/Fallbacks/policy.ts',
  'src/components/organisms/EventMetadata/EventMetadata.tsx',
  // The inline form's page heading and its expand control sit on the host's own page, which
  // makes them the easiest copy in the app to name after the product by accident.
  'src/views/InlineEmbedView/InlineEmbedView.tsx',
]

describe('no brand names reach a visitor', () => {
  it(DECLARATION, () => {
    expect(declarationCopy()).not.toMatch(BRAND)
  })

  it.each(COPY_FILES)('%s', (file) => {
    expect(readRepoSource(file)).not.toMatch(BRAND)
  })

  // Guards the guard: a pattern that matched nothing would pass every case above forever.
  it('would catch a reintroduced brand string', () => {
    expect('Sahaj Atlas — free meditation classes').toMatch(BRAND)
    expect('on Sahaj Atlas').toMatch(BRAND)
    expect('We Meditate').toMatch(BRAND)
    expect('wemeditate.com').toMatch(BRAND)
  })

  // …and does not fire on the identifiers that are a published contract.
  it.each(['sahaj-atlas', 'sahaj-atlas-style', 'sy-atlas', 'atlas.sydevelopers.com'])(
    'leaves the identifier %s alone',
    (identifier) => {
      expect(identifier).not.toMatch(BRAND)
    },
  )
})
