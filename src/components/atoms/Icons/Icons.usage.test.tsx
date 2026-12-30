import { describe, expect, it } from 'vitest'

import { readSource, sourceFiles } from '@/test-support/source-tree'

/**
 * The Icons story's gallery shows the app's USAGE, not a catalogue: Lucide ships ~2,000 glyphs and
 * this app renders two dozen, so the story lists what the app imports and links out for the rest.
 * ⚠ Stories and tests are deliberately excluded — counting `Chip.stories.tsx`'s `Video` and
 * `Calendar` would re-grow exactly the rows this spec exists to keep out.
 */

const STORY = 'storybook/icons.ts'

// The gallery's own table imports every glyph it lists, so it cannot count as a use.
const APP_FILES = sourceFiles({ includeDeclarations: false }).filter((path) => path !== STORY)

/** The icon names a file imports from lucide-react, ignoring the `LucideIcon` type. */
function lucideImports(source: string): string[] {
  const names: string[] = []

  for (const match of source.matchAll(
    /import\s+(?:type\s+)?\{([^}]*)\}\s+from\s+'lucide-react'/g,
  )) {
    for (const raw of match[1].split(',')) {
      const name = raw.replace(/\btype\b/, '').trim()

      // `LucideIcon` is the prop TYPE for an icon slot (EventFacts), not a glyph.
      if (name && name !== 'LucideIcon') names.push(name)
    }
  }

  return names
}

describe('the Icons story gallery matches what the app actually renders', () => {
  const used = new Set(APP_FILES.flatMap((path) => lucideImports(readSource(path))))

  // The gallery's own list: the ICONS table, which ends where the icons that are ours begin.
  const story = readSource(STORY).split('export const OUR_ICONS')[0]
  const gallery = new Set(
    [...story.matchAll(/\{ name: '([A-Za-z]+)', Icon: [A-Za-z]+ \}/g)].map((m) => m[1]),
  )

  // This guards both sets. An empty one would make every assertion below
  // vacuously true. That is precisely how a walker that silently stops
  // matching reports a clean bill of health.
  it('finds both inventories', () => {
    expect(used.size).toBeGreaterThan(10)
    expect(gallery.size).toBeGreaterThan(10)
  })

  it('lists every icon the app uses', () => {
    expect([...used].filter((name) => !gallery.has(name)).sort()).toEqual([])
  })

  it('lists nothing the app has stopped using', () => {
    expect([...gallery].filter((name) => !used.has(name)).sort()).toEqual([])
  })
})
