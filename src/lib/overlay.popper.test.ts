import ts from 'typescript'
import { describe, expect, it } from 'vitest'

import { parseSource } from '@/test-support/source-ast'
import {
  readSource as readRaw,
  readSourceWithoutComments as read,
  sourceFiles,
} from '@/test-support/source-tree'

/**
 * Every Radix popper surface is bounded by the frame (#169), as a CLOSED list — the same shape as
 * `href.test.ts` pinning the app's JSX anchors. ⚠ **The check is per SURFACE, not per file**: a
 * file-level `toMatch` passed while the cog's Theme submenu carried no boundary and its Language
 * sibling did, and two boundaries on one surface would cover for its unbounded sibling.
 */

// Every scan reads comment-stripped source, so these assertions are about CODE. Without it the
// list is wrong in the most confusing way: `atoms/Popover` renders Floating UI and merely NAMES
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

/** The app's dropdown menus, which render the `Menu` atom — the second block below. */
const MENUS: Record<string, string> = {
  'components/molecules/AddToCalendar/AddToCalendar.tsx': 'the add-to-calendar provider menu',
  'components/molecules/EventActions/EventActions.tsx': "an event's Directions and Contact menus",
}

/** Why each one is here, so a removal is a decision rather than an accident. */
const BOUNDED: Record<string, string> = {
  'components/atoms/Menu/Menu.tsx': "the dropdown menus' surface",
  'components/atoms/Select/Select.tsx': 'the list picker',
  'components/atoms/Tooltip/Tooltip.tsx': 'the hint beside a control',
}

/**
 * Every popper surface a module renders, as a JSX element — a `Content` or `SubContent` part.
 * ⚠ It runs over `BOUNDED` alone, and must: the tag pattern matches any `X.Content`, so a menu's
 * own `<Menu.Content>` would read as a surface needing a boundary it cannot carry. A surface
 * spelled some other way — a destructured `Content` — is the blind spot the closed list covers.
 */
const surfacesIn = (relative: string) => {
  const parsed = parseSource(relative)
  const found: ts.JsxOpeningLikeElement[] = []
  const visit = (node: ts.Node): void => {
    if (
      (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) &&
      /\.(?:Sub)?Content$/.test(node.tagName.getText(parsed))
    ) {
      found.push(node)
    }

    ts.forEachChild(node, visit)
  }

  ts.forEachChild(parsed, visit)

  return found
}

/** Spread onto the element itself, so a helper named in a comment cannot satisfy it. */
const isBounded = (element: ts.JsxOpeningLikeElement, relative: string) =>
  element.attributes.properties.some(
    (property) =>
      ts.isJsxSpreadAttribute(property) &&
      property.expression.getText(parseSource(relative)) === 'frameCollision()',
  )

describe('Radix poppers are bounded by the frame', () => {
  it('is a real scan — it still finds the modules it polices', () => {
    // Guards the scan itself: a rename that emptied this list would make the assertion below
    // pass by vacuum, which is the failure mode a source scan is most prone to.
    expect(SOURCE_FILES).toContain('components/atoms/Select/Select.tsx')
    expect(SOURCE_FILES.length).toBeGreaterThan(50)
  })

  it('names every component that imports one', () => {
    // Three atoms, and nothing else. A menu composes Radix through the parts `atoms/Menu`
    // publishes, so reaching the package directly is the anomaly this catches.
    const importers = SOURCE_FILES.filter((relative) => POPPER_PACKAGES.test(read(relative)))

    expect(importers.sort()).toEqual(Object.keys(BOUNDED).sort())
  })

  it('has every one of them positioning a surface, so no entry is spare', () => {
    const positions = Object.keys(BOUNDED).filter((relative) => surfacesIn(relative).length > 0)

    expect(positions.sort()).toEqual(Object.keys(BOUNDED).sort())
  })

  it('spreads frameCollision on each surface it renders', () => {
    for (const relative of Object.keys(BOUNDED)) {
      const unbounded = surfacesIn(relative)
        .filter((element) => !isBounded(element, relative))
        .map((element) => element.tagName.getText(parseSource(relative)))

      expect(unbounded, relative).toEqual([])
    }
  })

  it('leaves Floating UI alone, which already respects the frame', () => {
    // `clippingAncestors` is Floating UI's own default, so these need no boundary — and passing
    // one would be a second, weaker definition of the same thing. `readRaw` on purpose: this
    // asserts an ABSENCE, so a mention in a comment is worth catching too.
    expect(readRaw('components/atoms/Popover/Popover.tsx')).not.toContain('frameCollision')
    expect(readRaw('hooks/use-popover.ts')).not.toContain('frameCollision')
  })
})

/**
 * Every floating surface's skin, and the one file allowed to spell it. An unintended class is
 * still a valid class, so nothing else in the repo goes red while two copies of one skin drift
 * apart (#367). `atoms/Popover/panel.test.ts` holds the other half — what each surface renders.
 */
const SKIN_RUNS: Record<string, string> = {
  // Each run is distinctive as a run, not by its first class: the Modal also rounds to `2xl`
  // with the same border, the Select atom also highlights, on `primary-4`, and `rounded-lg
  // border border-gray-6` on its own is also a story notice.
  'rounded-2xl border border-divider bg-background p-1': 'components/atoms/Menu/Menu.tsx',
  'data-[highlighted]:bg-primary-3': 'components/atoms/Menu/Menu.tsx',
  'z-50 rounded-lg border border-gray-6 shadow-xl': 'components/atoms/Popover/panel.ts',
}

/** The surfaces that read `popoverPanel` instead of rendering the `Popover` atom. */
const PANEL_READERS = [
  'components/atoms/Select/Select.tsx',
  'components/molecules/ShareContent/ShareContent.tsx',
]

/**
 * `MENUS` render the `Menu` atom, and spell none of the skin themselves (#367). Asserted here
 * rather than in `atoms/Menu` because this file holds the closed list every menu belongs to —
 * `menuChrome`'s own docblock carries why there is one recipe.
 */
describe('the dropdown menus share one skin', () => {
  it("reads it from the Menu atom's parts at each of them", () => {
    // Call-shaped: the parts replace the recipe call each menu used to make, and `menuChrome`
    // itself is now spelled in one file. The package assertion is the same property from the
    // other side — a menu that imported Radix could compose an unskinned surface of its own.
    for (const relative of Object.keys(MENUS)) {
      expect(read(relative), relative).toMatch(/<Menu\.Content\b/)
      expect(read(relative), relative).not.toContain('menuChrome')
      expect(POPPER_PACKAGES.test(read(relative)), relative).toBe(false)
    }

    expect(SOURCE_FILES.filter((relative) => read(relative).includes('menuChrome'))).toEqual([
      'components/atoms/Menu/Menu.tsx',
    ])
  })

  it('leaves no menu setting a surface width of its own', () => {
    // The surface width is a variant of the recipe, so a menu setting its own has started a
    // second copy. `min-w-0` is exempt: that is the flex-shrink idiom a dozen components use to
    // let `truncate` engage, not a width.
    for (const relative of Object.keys(MENUS)) {
      expect(read(relative)).not.toMatch(/\bmin-w-(?!0\b)(\d|\[)/)
    }
  })
})

describe('each floating surface spells its skin in one file', () => {
  it('finds every run at its owner and nowhere else', () => {
    for (const [run, owner] of Object.entries(SKIN_RUNS)) {
      expect(
        SOURCE_FILES.filter((relative) => read(relative).includes(run)),
        run,
      ).toEqual([owner])
    }
  })

  it('has each surface outside the atom reading the recipe', () => {
    // Each renders its own portal: Radix owns the Select's, and the Share panel opens only once
    // `share()` resolves, so neither can render the atom. The skin is what they can share.
    for (const relative of PANEL_READERS) {
      expect(SOURCE_FILES, relative).toContain(relative)
      expect(read(relative), relative).toContain('popoverPanel(')
    }
  })
})
