import { describe, expect, it } from 'vitest'

import { readSourceWithoutComments as read, sourceFiles } from '@/test-support/source-tree'

/**
 * Every box the fixed interface resolves against CLIPS — it never hides (#326), as a CLOSED list.
 * ⚠ **The list is named rather than derived**: `contain: layout` re-parents the fixed layer onto
 * the expanded dialog and the inline map's box, but a box can take the containing block another
 * way — `DrawerStack`'s map-less container once did, through `position: relative`.
 */

// Comment-stripped, so a docblock quoting a class list cannot satisfy or break the scan.
const SOURCE_FILES = sourceFiles()

/** The Tailwind arbitrary property that re-parents the fixed layer onto an element. */
const CONTAINING_BLOCK = '[contain:layout]'

/**
 * Each box, the marker that locates its class string in its own file, and why it is here — so a
 * removal is a decision rather than an accident.
 */
const BOXES: Record<string, { marker: string; why: string }> = {
  'views/InlineEmbedView/InlineEmbedView.tsx': {
    marker: CONTAINING_BLOCK,
    why: "the expanded map's dialog, and the inline map's own box",
  },
  'views/story-harness.tsx': {
    marker: CONTAINING_BLOCK,
    why: "the view stories' stand-in for the expanded map's dialog",
  },
}

/**
 * The class TOKENS of each quoted string carrying `marker`, template holes and all.
 *
 * ⚠ Tokens, never a substring of the whole list: prettier-plugin-tailwindcss once ate the leading
 * space of a template literal and shipped `text-foregroundh-full`, a class in the DOM matching no
 * rule with every gate green — and a substring assertion passes on that.
 */
const classListsCarrying = (source: string, marker: string) => {
  const quoted = new RegExp(`(['"\`])([^'"\`]*${marker.replace(/[[\]]/g, '\\$&')}[^'"\`]*)\\1`, 'g')

  return [...source.matchAll(quoted)].map((match) => match[2].split(/\s+/).filter(Boolean))
}

describe('the fixed layer is clipped, never hidden', () => {
  it('is a real scan — it still finds the modules it polices', () => {
    // Guards the scan itself: a rename that emptied this list would make every assertion below
    // pass by vacuum, which is what a source scan fails at.
    expect(SOURCE_FILES).toContain('views/InlineEmbedView/InlineEmbedView.tsx')
    expect(SOURCE_FILES.length).toBeGreaterThan(50)
  })

  it('names every box that takes the containing block with contain:layout', () => {
    const owners = SOURCE_FILES.filter((relative) => read(relative).includes(CONTAINING_BLOCK))

    expect(owners.sort()).toEqual(
      Object.entries(BOXES)
        .filter(([, box]) => box.marker === CONTAINING_BLOCK)
        .map(([relative]) => relative)
        .sort(),
    )
  })

  it('clips each of them', () => {
    for (const [relative, { marker }] of Object.entries(BOXES)) {
      const lists = classListsCarrying(read(relative), marker)

      // Fails loudly if a marker stops matching, which is how this case would otherwise pass by
      // vacuum.
      expect(lists, `no class string in ${relative} carries \`${marker}\``).not.toHaveLength(0)

      for (const tokens of lists) {
        expect(tokens, relative).toContain('overflow-clip')
        expect(tokens, relative).not.toContain('overflow-hidden')
      }
    }
  })
})
