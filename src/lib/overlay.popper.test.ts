import { describe, expect, it } from 'vitest'

import {
  readSource as readRaw,
  readSourceWithoutComments as read,
  sourceFiles,
} from '@/test-support/source-tree'

/**
 * Every Radix popper surface is bounded by the frame (issue #169), as a CLOSED list.
 *
 * **Radix's popper defaults to an empty collision boundary, which Floating UI reads as the
 * viewport.** That was correct while the widget owned the viewport, and is wrong the moment a
 * frame contains it: a menu opened near the bottom of a contained map sees free browser window
 * below its trigger, places itself there, and the frame's `overflow-clip` erases it — a control
 * that appears to do nothing, with nothing in the console and every other gate green.
 *
 * It is asserted rather than written down because **this branch already made exactly that mistake
 * once**: the settings cog's offset was moved onto the measured signal in one place and left on a
 * viewport media query in another, 480 lines apart in the same file. So a new popper turns this
 * lane red with instructions instead of shipping unbounded.
 *
 * ⚠ **The count is per SURFACE, not per file.** A file-level `toMatch` passed while the cog's
 * Theme submenu carried no boundary and its Language sibling did — three surfaces in that file,
 * two of them bounded. A boundary bounds the one surface it is spread on, so the two counts have
 * to agree.
 *
 * Same shape as `href.test.ts` pinning the app's JSX anchors, and for the same reason.
 */

// Every scan reads comment-stripped source, so these assertions are about CODE. Without it the
// list is wrong in the most confusing way: `atoms/Dropdown` renders Floating UI and merely NAMES
// `@radix-ui/react-dropdown-menu` in a docblock recommending it for menus — which the first
// version of this spec read as a fifth popper. Same fix, same reason, as `responsive.test.ts`.

const SOURCE_FILES = sourceFiles()

/**
 * The Radix primitives that position a floating surface with the shared popper.
 *
 * Not every Radix package does — `Dialog`, `Checkbox` and the rest have no collision logic at
 * all — so this is the list that actually inherits the viewport default.
 */
const POPPER_PACKAGES =
  /@radix-ui\/react-(select|popover|dropdown-menu|tooltip|hover-card|context-menu)/

/** The Radix dropdown menus, which render the `Menu` atom's parts — the second block below. */
const MENUS: Record<string, string> = {
  'components/molecules/AddToCalendar/AddToCalendar.tsx': 'the add-to-calendar provider menu',
  'components/molecules/EventActions/EventActions.tsx': "an event's Directions and Contact menus",
  'components/molecules/SettingsMenu/SettingsMenu.tsx': 'the cog, and its language submenu',
  'components/molecules/SortMenu/SortMenu.tsx': 'the results-list sort menu',
}

/** Why each one is here, so a removal is a decision rather than an accident. */
const BOUNDED: Record<string, string> = {
  'components/atoms/Menu/Menu.tsx': "the dropdown menus' surface and submenu surface",
  'components/atoms/Select/Select.tsx': 'the list picker',
  ...MENUS,
}

/**
 * A rendered popper surface, by the Content parts every popper package names.
 *
 * ⚠ Narrower than the import test above, on purpose: importing a popper package and positioning
 * a surface are two different questions, and a menu answers only the first now that `atoms/Menu`
 * renders the surface. A surface spelled some other way — a destructured `Content` — falls out of
 * this scan, which is the blind spot `BOUNDED`'s closed list covers.
 */
const SURFACES = /<[A-Za-z]+\.(?:Sub)?Content\b/g

/** The files that position one, so a surface moving house is a decision rather than a drift. */
const POSITIONED = ['components/atoms/Menu/Menu.tsx', 'components/atoms/Select/Select.tsx']

describe('Radix poppers are bounded by the frame', () => {
  it('is a real scan — it still finds the modules it polices', () => {
    // Guards the scan itself: a rename that emptied this list would make the assertion below
    // pass by vacuum, which is the failure mode a source scan is most prone to.
    expect(SOURCE_FILES).toContain('components/atoms/Select/Select.tsx')
    expect(SOURCE_FILES.length).toBeGreaterThan(50)
  })

  it('names every component that renders one', () => {
    const importers = SOURCE_FILES.filter((relative) => POPPER_PACKAGES.test(read(relative)))

    expect(importers.sort()).toEqual(Object.keys(BOUNDED).sort())
  })

  it('is these files that position one', () => {
    // `match`, not `test`: a global regex carries `lastIndex` between `test` calls.
    const positions = Object.keys(BOUNDED).filter((relative) => read(relative).match(SURFACES))

    expect(positions.sort()).toEqual([...POSITIONED].sort())
  })

  it('spreads frameCollision once per surface, never once per file', () => {
    // Call-shaped, not a mention: an unused import is stripped by `unused-imports` on the next
    // edit, and a comment naming the helper would otherwise satisfy this. Counting both sides is
    // what caught the cog's unbounded Theme submenu — see the header.
    for (const relative of Object.keys(BOUNDED)) {
      const source = read(relative)
      const surfaces = source.match(SURFACES) ?? []
      const boundaries = source.match(/\{\s*\.\.\.frameCollision\(\)\s*\}/g) ?? []

      expect(boundaries.length, `${relative} renders ${surfaces.length} surface(s)`).toBe(
        surfaces.length,
      )
    }
  })

  it('leaves Floating UI alone, which already respects the frame', () => {
    // `clippingAncestors` is Floating UI's own default, so these need no boundary — and passing
    // one would be a second, weaker definition of the same thing. `readRaw` on purpose: this
    // asserts an ABSENCE, so a mention in a comment is worth catching too.
    expect(readRaw('components/atoms/Dropdown/Dropdown.tsx')).not.toContain('frameCollision')
    expect(readRaw('hooks/use-popover.ts')).not.toContain('frameCollision')
  })
})

/**
 * `MENUS` render the `Menu` atom's parts, and spell none of the skin themselves (#367).
 *
 * `menuChrome`'s own docblock carries why there is one recipe. What matters here is that an
 * unintended class is still a valid class, so nothing else in the repo — not lint, not typecheck,
 * not the rest of this lane — goes red while two menus drift apart.
 *
 * Asserted here, with the parts in `atoms/Menu`, because this file holds the closed list every
 * menu belongs to: one file answers which popper surfaces exist and where each menu's skin
 * comes from.
 */
const SKIN_RUNS = [
  // Each run is distinctive as a run, not by its first class: `CompactEmbedView` and the Modal
  // also round to `2xl` (the Modal with the same border), and the Select atom also highlights, on
  // `primary-4`.
  'rounded-2xl border border-divider bg-background p-1',
  'data-[highlighted]:bg-primary-3',
  'my-1 h-px bg-divider',
  // The radio checkmark's fixed-width slot. It replaces the two pinned `ItemCheck` copies the
  // radio menus each carried: `MenuRadioItem` renders the one slot, so there is nothing to pin.
  'flex w-4 shrink-0 justify-center',
]

describe('the dropdown menus share one skin', () => {
  it("reads it from the Menu atom's parts at each of them", () => {
    // Call-shaped: the parts replace the recipe call each menu used to make, and `menuChrome`
    // itself is now spelled in one file.
    for (const relative of Object.keys(MENUS)) {
      expect(read(relative), relative).toMatch(/<MenuContent\b/)
      expect(read(relative), relative).not.toContain('menuChrome')
    }

    expect(SOURCE_FILES.filter((relative) => read(relative).includes('menuChrome'))).toEqual([
      'components/atoms/Menu/Menu.tsx',
    ])
  })

  it('leaves no menu spelling a skin class of its own', () => {
    // The surface width is a variant of the recipe, so a menu setting its own has started a
    // second copy. `min-w-0` is exempt: that is the flex-shrink idiom a dozen components use to
    // let `truncate` engage, not a width.
    for (const relative of Object.keys(MENUS)) {
      expect(read(relative)).not.toMatch(/\bmin-w-(?!0\b)(\d|\[)/)
    }

    for (const run of SKIN_RUNS) {
      expect(
        SOURCE_FILES.filter((relative) => read(relative).includes(run)),
        run,
      ).toEqual(['components/atoms/Menu/Menu.tsx'])
    }
  })
})
