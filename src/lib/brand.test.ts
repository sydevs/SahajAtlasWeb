import { describe, expect, it } from 'vitest'

import { readRepoSource } from '@/test-support/repo-source'

/**
 * The widget must not name itself in front of a visitor (#156).
 *
 * The point of white-labelling is that the atlas reads as the host's own events feature, and a
 * single stray "Sahaj Atlas" undoes that on whatever screen carries it. Copy is the easiest thing
 * in this repo to reintroduce by accident: a new locale key, a new fallback sentence, a title
 * attribute added for clarity.
 *
 * So the enumeration IS the enforcement, the same arrangement `href.test.ts` uses for the app's
 * JSX anchors and `responsive.test.ts` uses for its viewport call sites. A brand string
 * reappearing turns the unit lane red with instructions, rather than shipping.
 *
 * **What this deliberately does NOT catch**, because none of it is visitor-facing:
 *
 * - `sahaj-atlas`, `sahaj-atlas-style`, `sy-atlas` — DOM identifiers, and a documented public
 *   contract hosts key off. The pattern requires whitespace-or-nothing between the two words, so a
 *   hyphen does not match.
 * - `sahajatlas.com` / `atlas.sydevelopers.com` — origins. Real infrastructure, and the ICS `UID`
 *   in particular must never change (it is a calendar dedupe key). Only the files listed below are
 *   scanned, and none of them is where an origin belongs.
 * - `src/types/payload/**` — generated from the CMS, and its enums genuinely contain
 *   `wemeditate-web`.
 */
const BRAND = /sahaj\s*atlas|we\s?meditate/i

/**
 * The key declaration: every key's English, and the copy the widget boots with (#198, #559).
 *
 * ⚠ **This checks one locale where it used to check ten, and that is a real narrowing.** The nine
 * other languages live in the CMS, where nothing here can read them — a brand name typed into the
 * French copy is caught by a SahajCloud-side gate or not at all. What this still holds is the
 * direction that matters most: English is the source every translator works from, so a brand name
 * reaches the other nine through it. It also reads the translator notes, which a translator does.
 *
 * ⚠ **The root `$comment` is dropped first, and only it.** That key is the cross-repo sync
 * pointer, so it names the repositories by name — nothing renders it to anybody, and leaving it
 * in scope would fail this check for saying where the file goes.
 */
const DECLARATION = 'src/config/translations/schema.json'

const declarationCopy = () => {
  const declared = JSON.parse(readRepoSource(DECLARATION))

  delete declared.$comment

  return JSON.stringify(declared)
}

/**
 * Source files that carry user-visible copy.
 *
 * A named list rather than a walk of `src/**`, and the difference matters: a walk would sweep up
 * console diagnostics, docblocks and the element name, and the noise would get the whole check
 * disabled the first time somebody hit a false positive. Add a file here when it starts carrying
 * a string a visitor can read.
 *
 * ⚠ **Every entry stays a quoted repo-relative literal.** `scripts/select-unit-specs.mjs`
 * resolves quoted specifiers, so this list is how an edit to one of these files selects this
 * spec per edit — composing a path would drop each lane source here from that selection (#289).
 */
const COPY_FILES = [
  'index.html',
  'src/App.tsx',
  'src/lib/ics.ts',
  'src/styles/fonts.ts',
  'src/components/molecules/Fallbacks/Fallbacks.tsx',
  'src/components/molecules/Fallbacks/FallbackActions.tsx',
  'src/components/molecules/Fallbacks/FallbackPanel.tsx',
  'src/components/molecules/Fallbacks/FallbackRegion.tsx',
  'src/components/molecules/Fallbacks/policy.ts',
  'src/components/molecules/EventMetadata/EventMetadata.tsx',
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
