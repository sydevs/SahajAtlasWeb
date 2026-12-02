// @vitest-environment jsdom
import { act } from 'react'
import { type Root, createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { Drawer, DrawerBody, DrawerContent, type DrawerProps } from './Drawer'
import { STICKY_FOOTER_CLEARANCE } from './drawer-style'

import { readRepoSource } from '@/test-support/repo-source'

/**
 * The panel is not a scroll container (issue #326).
 *
 * `overflow: hidden` clips, but it is still a scroll container — so the browser counts the
 * panel as somewhere it may scroll to reach a focused field. Measured in Chrome at 390×844 on
 * `/gb/south-east/brighton/163/register`: `scrollIntoView` on the form's submit button put the
 * panel at `scrollTop: 762`. The header went off-screen, the footer floated over a blank band,
 * and nothing brought it back — a clipped box paints no scrollbar and takes no wheel.
 *
 * **What it was scrolling into is vaul's own, which is why the atom owns this and no view can
 * opt out**: `styles/vaul.css` gives every panel a `::after` background filler at `top: 100%;
 * height: 200%`, so a 844px sheet carries ~1688px of scrollable overflow that no view creates.
 * `overflow: clip` paints identically and has no scroll box. ⚠ It is not identical in every
 * respect — `clip` establishes no block formatting context where `hidden` does — which is moot
 * here (the panel is a flex container) and for the frames (`contain: layout` already gives them
 * an independent formatting context).
 *
 * ⚠ **The assertion is the class, and it has to be.** jsdom has no layout: every box is 0×0,
 * `scrollTop` never leaves 0, and no Tailwind sheet is loaded, so `getComputedStyle().overflow`
 * reads empty. A spec asserting `scrollTop === 0` would pass against the very defect it is
 * named for, which `docs/testing.md` calls the worst kind of green. What the browser does is
 * recorded in the pull request; what the atom renders is held here.
 */

let host: HTMLElement
let root: Root

const mount = (props: Partial<DrawerProps> = {}) =>
  act(() =>
    root.render(
      <Drawer open direction="bottom" {...props}>
        <DrawerContent aria-label="Test sheet">
          <DrawerBody>body</DrawerBody>
        </DrawerContent>
      </Drawer>,
    ),
  )

beforeEach(() => {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  mount()
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

const classesOf = (selector: string) => {
  const element = document.querySelector(selector)

  expect(element, `nothing matched ${selector}`).not.toBeNull()

  return [...element!.classList]
}

describe('Drawer — the panel cannot scroll', () => {
  // ⚠ Every variant, not the base slot alone. `filled` and the wide left panel are nothing
  // but `!important` overrides of `content`, and tailwind-merge does not strip a base
  // `overflow-clip` across importance — so a compound adding `!overflow-hidden` leaves the
  // panel carrying both, and a base-only assertion stays green. Watched that way.
  const VARIANTS: Partial<DrawerProps>[] = (['bottom', 'top', 'left', 'right'] as const).flatMap(
    (direction) =>
      (['anchored', 'filled'] as const).flatMap((mode) =>
        [false, true].map((wide) => ({ direction, mode, wide })),
      ),
  )

  // Any importance, any variant prefix, any axis. `overflow-clip` is the one allowed answer.
  const SCROLLS = /(^|:)!?overflow(-[xy])?-(hidden|auto|scroll)!?$/

  it.each(VARIANTS)('clips the panel, never hides it — %o', (variant) => {
    mount(variant)

    const classes = classesOf('[data-vaul-drawer]')

    expect(classes).toContain('overflow-clip')
    expect(classes.filter((token) => SCROLLS.test(token))).toEqual([])
  })

  it('leaves the body slot no padding of its own', () => {
    // A sticky footer's clearance is the slot's own trailing spacer (#320) plus, at the one
    // view with a footer, that body's `scroll-pb-*` — never padding on the slot.
    const body = classesOf('[data-vaul-drawer] .overflow-y-auto')

    expect(body.filter((token) => /^(scroll-)?p[btrlxy]?-/.test(token))).toEqual([])
  })
})

/**
 * The phone sheet ends its body where the visible sheet ends, at every stop.
 *
 * vaul translates the full-height sheet down by its snap offset, so a body as tall as the sheet
 * ran that far below the screen: a list scrolled to its end left its last rows out of sight at
 * any stop but the top one. Measured at 390×844 in the Full Widget story's 633px frame, sheet at
 * the first screen's stop: the body's bottom edge 242px below the frame's. So the sheet pads its
 * bottom by its live top (`--sy-sheet-top`), and by no less than the 3% the 0.97 stop hides.
 * Asserted as the class, for the reason the block above gives.
 */
describe('the phone sheet’s visible end', () => {
  const PAD = 'pb-[max(calc(var(--sy-frame-h)*0.03),var(--sy-sheet-top,0px))]'

  it('pads the bottom sheet by the part vaul translates out of sight', () => {
    mount({ direction: 'bottom', mode: 'anchored' })

    const pads = classesOf('[data-vaul-drawer]').filter((token) => /^!?pb-/.test(token))

    expect(pads).toEqual([PAD])
  })

  it('cancels it for a map-less sheet, which fills its box and never translates', () => {
    mount({ direction: 'bottom', mode: 'filled' })

    // `!important` over the base pad, which tailwind-merge keeps beside it.
    expect(classesOf('[data-vaul-drawer]')).toContain('!pb-0')
  })
})

/**
 * Where a sticky footer's SCROLL clearance lives: `STICKY_FOOTER_CLEARANCE`, on each body beside
 * a `sticky` DrawerFooter (issue #326) — EventView's Register bar, the sign-up form's and the
 * filters' Show button.
 *
 * The body slot's own trailing spacer clears the content at the footer's published height
 * (#320, `Drawer.sticky.test.tsx`). That leaves focus, which a spacer cannot stop parking a
 * field behind the bar — only `scroll-padding-bottom` does. The sheet's own padding already ends
 * the body where the bar paints, so the bar's height is the whole of it.
 */
describe('the sticky footer’s clearance', () => {
  it('scroll-pads at the published height, and nothing fixed', () => {
    // Tokens, not a substring: `overlay.clip.test.ts` carries the defect that settled that.
    const classes = STICKY_FOOTER_CLEARANCE.split(/\s+/)

    expect(classes).toEqual(['scroll-pb-[var(--sy-footer-h,0px)]'])
    // A constant here is what #320 measured wrong in both directions.
    expect(classes.filter((token) => /^p[btrlxy]?-/.test(token))).toEqual([])
  })

  it.each([
    'src/views/EventView/EventView.tsx',
    'src/views/RegistrationView/RegistrationView.tsx',
    'src/views/FilterView/FilterView.tsx',
  ])('is what %s pads a pinned body with', (path) => {
    const source = readRepoSource(path)

    expect(source).toMatch(/<DrawerFooter[\s\S]*?sticky/)
    expect(source).toMatch(/\? STICKY_FOOTER_CLEARANCE :/)
  })
})
