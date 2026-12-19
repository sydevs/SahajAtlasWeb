import { describe, expect, it } from 'vitest'

import {
  MIN_MAP_STRIP_PX,
  SHEET_OPEN_PX,
  SHEET_PEEK_PX,
  mediaMatches,
  sheetBoxHeight,
  sheetCap,
  watchMedia,
  WIDE_MIN_PX,
} from './responsive'

import { readSourceWithoutComments as read, sourceFiles } from '@/test-support/source-tree'

// This makes the decision table of issue #107 executable. The table itself, behaviour by behaviour
// with the reason for each, lives in `src/components/AGENTS.md` — but prose does not fail a build,
// and reaching for the viewport where the container was meant quietly gives a narrow column embed
// the desktop model, with lint, typecheck and every other spec green. So the callers are a LIST.

// Every scan below reads comment-stripped source, so these assertions are about CODE, not prose.
// Without that, documenting the rule breaks it.
// The sentence "resize past the 768px crossing" in a story's docblock reddened the lane as a second hardcoded crossing.
// A comment naming `useIsWideViewport` would also have been read as a call site.

// Stories stay in scope: one of the two sanctioned viewport callers below IS a story.
const SOURCE_FILES = sourceFiles({ includeStories: true })

/**
 * This lists where the VIEWPORT is still the right question, and why.
 * Every entry claims that no container could answer differently at that call site. It is not a waiver.
 */
const VIEWPORT_CALLERS: Record<string, string> = {
  'config/responsive.ts':
    'defines the hooks, and is the fallback inside `useIsWide` for the case where there is nothing to measure',
  'components/atoms/Drawer/Drawer.stories.tsx':
    'a Ladle story is the whole page, so the viewport genuinely is its container',
}

/**
 * The call sites that read the measured signal. `DrawerStack`'s direction is the original fix
 * (#107); `EventView`'s sticky bar follows it so the two cannot disagree; `CalendarView` joined in
 * #331, since a viewport read would draw Month boxes a 320px column cannot fit; and the camera
 * padding joined in #169, once containment broke "a map exists" implying "it spans the viewport".
 */
const CONTAINER_CALLERS = [
  'views/DrawerStack/DrawerStack.tsx',
  'views/EventView/EventView.tsx',
  'views/CalendarView/CalendarView.tsx',
  'hooks/use-map-controller-mapbox.tsx',
]

// `useIsDesktop` is gone.
// This names it here, so a revert, or a copy-paste from an older branch, turns the lane red instead of quietly returning to viewport-derived behavior.
const REMOVED = ['useIsDesktop', 'useBreakpoint']

describe('the container-vs-viewport decision table', () => {
  it('is a real scan — the file walk found the modules it is meant to police', () => {
    // This guards the scan itself.
    // A rename that emptied this list would otherwise make every assertion below pass by vacuum.
    expect(SOURCE_FILES).toContain('views/DrawerStack/DrawerStack.tsx')
    expect(SOURCE_FILES.length).toBeGreaterThan(50)
  })

  it('reads the viewport in exactly the sanctioned places', () => {
    const callers = SOURCE_FILES.filter((relative) => /\buseIsWideViewport\b/.test(read(relative)))

    // This compares sorted lists, so a failure names the offending file, not just a count.
    expect(callers.sort()).toEqual(Object.keys(VIEWPORT_CALLERS).sort())
  })

  // This checks the media-query ENGINE, not only our wrapper around it.
  // Without this check, the closed list above is bypassed by the cheapest possible route.
  // `useMediaQuery({ query: '(min-width: 48rem)' })` names neither `useIsWideViewport` nor `768px`, and would sail through both checks.
  it('keeps react-responsive behind the two hooks that own it', () => {
    const importers = SOURCE_FILES.filter((relative) => /'react-responsive'/.test(read(relative)))

    expect(importers.sort()).toEqual(['config/responsive.ts', 'hooks/use-reduced-motion.ts'])
  })

  it('routes the behavioural decisions through the measured signal', () => {
    // This checks for a call shape, like the `REMOVED` check below.
    // `toMatch` on file text would be satisfied by a mention, and comment-stripping alone still leaves string literals.
    for (const relative of CONTAINER_CALLERS) {
      expect(read(relative)).toMatch(/\buseIsWide(Widget)?\s*\(/)
    }
  })

  // This checks for a CALL, not a mention.
  // `responsive.ts` names both hooks in the docblock explaining what replaced them, and that history is worth keeping readable.
  // An import with no call would get stripped by `unused-imports` before it could matter.
  it.each(REMOVED)('has no %s() call left anywhere in src/', (name) => {
    const survivors = SOURCE_FILES.filter((relative) =>
      new RegExp(`\\b${name}\\s*\\(`).test(read(relative)),
    )

    expect(survivors).toEqual([])
  })

  it('keeps one definition of the crossing', () => {
    expect(WIDE_MIN_PX).toBe(768)

    // A second hardcoded crossing in a component is the duplication growing back somewhere the rule
    // file cannot see it. This matches a WIDTH — `768px` or `min-width: 768` — not the bare number,
    // which is a perfectly ordinary SVG path coordinate, and it matches over comment-stripped
    // source, so prose may name the crossing freely.
    const hardcoded = SOURCE_FILES.filter(
      (relative) =>
        relative !== 'config/responsive.ts' &&
        /768px|(?:min|max)-width:\s*768/.test(read(relative)),
    )

    expect(hardcoded).toEqual([])
  })
})

/**
 * The raw-measurement escape hatch, pinned the same way (#161): a module reading `window.innerWidth`
 * or `screen.avail*` directly is invisible to the hook scan above. ⚠ The receiver is deliberately
 * NOT anchored on `window` — `host-page.ts` reaches it as `widgetPage(…).win`, and three of its
 * reads were invisible to a `window.`-anchored scan. A CLOSED list, for the same reason the hooks.
 */
const RAW_VIEWPORT_READERS: Record<string, string> = {
  // The height of the box the sheet covers, when no frame owns it, to cap the camera padding.
  // The width of the box a control's label opens in, when no frame owns it, to pick its side.
  'components/atoms/HoverLabel/HoverLabel.tsx': 'grows a label rightward when the left has no room',
  // The height of the window a frameless phone sheet sits in, shared by the sheet and the boot panel.
  'config/responsive.ts': "caps the sheet's stops by the window (`useSheetBoxHeight`)",
  // A translations preview only, which is always the whole page.
  'config/live-preview/translation-preview.ts':
    'scrolls an outlined key into view when it is off screen',
  'hooks/use-map-controller-mapbox.tsx': 'caps camera padding for a short viewport',
  'views/InlineEmbedView/host-page.ts':
    "finds the host's header across the top of the window, and measures a frame's own height",
  // The screen the page scrolls past, against the list left under the map.
  'views/InlineEmbedView/map-away.ts':
    'keeps "Show map" off a list that ends a screen past its map',
  // The height of the box the sheet slides in, when no frame owns it: to tell the peek.
  'views/DrawerStack/DrawerStack.tsx': 'marks the sheet at its peek',
}

describe('raw viewport reads are a closed list too', () => {
  const RAW = /\.(inner|outer)(Width|Height)\b|screen\.avail(Width|Height)/

  it('names every module reading the viewport or screen directly', () => {
    const readers = SOURCE_FILES.filter((relative) => RAW.test(read(relative)))

    expect(readers.sort()).toEqual(Object.keys(RAW_VIEWPORT_READERS).sort())
  })

  it('is a real scan — it still finds the module it is meant to police', () => {
    expect(RAW.test(read('views/InlineEmbedView/host-page.ts'))).toBe(true)
  })
})

// The widget runs inside pages we do not own, so these two are the one place a broken, absent or
// legacy `matchMedia` is survived. A throw here would take the theme's boot down with it.
describe('the non-React media reader', () => {
  const broken = { matchMedia: () => throwHere() } as unknown as Window
  const throwHere = (): never => {
    throw new Error('host')
  }

  it('reads false where the window has no matchMedia, and watches nothing', () => {
    const stop = watchMedia('(x)', () => expect.unreachable(), {} as Window)

    expect(() => stop()).not.toThrow()
  })

  it('survives a host that threw, on both halves', () => {
    expect(() => watchMedia('(x)', () => {}, broken)()).not.toThrow()
  })

  it('subscribes and unsubscribes through the list the window gave', () => {
    const calls: string[] = []
    const win = {
      matchMedia: () => ({
        matches: true,
        addEventListener: (type: string) => calls.push(`on:${type}`),
        removeEventListener: (type: string) => calls.push(`off:${type}`),
      }),
    } as unknown as Window

    watchMedia('(x)', () => {}, win)()
    expect(calls).toEqual(['on:change', 'off:change'])
  })

  // Safari before 14 gives a list carrying `addListener` alone.
  it('survives a MediaQueryList with no addEventListener', () => {
    const legacy = { matchMedia: () => ({ matches: false }) } as unknown as Window

    expect(() => watchMedia('(x)', () => {}, legacy)()).not.toThrow()
  })

  it('reads a query off the real window, and false with none', () => {
    expect(mediaMatches('(min-width: 1px)')).toBe(false)
  })
})

describe('sheetCap', () => {
  it('leaves a tall phone its open stop', () => {
    expect(sheetCap(788)).toBeGreaterThan(SHEET_OPEN_PX)
  })

  // A phone on its side, or a small one under its toolbars: the map's controls still show.
  it.each([497, 375])('keeps %ipx of box clear of the stops below near full', (box) => {
    expect(box - sheetCap(box)).toBe(MIN_MAP_STRIP_PX)
  })

  it('never caps under the peek', () => {
    expect(sheetCap(200)).toBe(SHEET_PEEK_PX)
  })
})

// vaul snaps against `getBoundingClientRect().height`, and the sheet's own top is read from a rect
// too (`DrawerStack`), so a box read any other way can put a capped stop inside `sheetTall`'s bound
// and bring "Show map" back to the middle stop — the case this cap exists to remove.
describe('sheetBoxHeight', () => {
  // `clientHeight` is the padding box, ROUNDED, which is how the box used to be read.
  const frameOf = (rect: number, clientHeight = Math.round(rect)) =>
    ({ clientHeight, getBoundingClientRect: () => ({ height: rect }) }) as HTMLElement

  it('reads the frame by its rect, not by its padding box', () => {
    expect(sheetBoxHeight(frameOf(820, 844))).toBe(820)
  })

  // A fractional box: a host `transform: scale()`, or a browser's own device-pixel rounding.
  it.each([843.6, 844.4, 496.5])('leaves the map strip clear of a %ipx box', (rect) => {
    expect(rect - sheetCap(sheetBoxHeight(frameOf(rect)))).toBeGreaterThanOrEqual(MIN_MAP_STRIP_PX)
  })
})
