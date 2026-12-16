// @vitest-environment jsdom
import { act } from 'react'
import { type Root, createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { Drawer, DrawerBody, DrawerContent, type DrawerProps } from './Drawer'
import { STICKY_FOOTER_CLEARANCE } from './drawer-style'

import { readRepoSource } from '@/test-support/repo-source'

/**
 * The panel is not a scroll container (issue #326): `overflow: hidden` clips but is still a
 * scroll box, and in Chrome at 390×844 `scrollIntoView` on a register form's submit button put
 * the panel at `scrollTop: 762`, with no scrollbar and no wheel to bring it back. ⚠ `clip`
 * paints identically but establishes no block formatting context — moot for this flex panel.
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
  // ⚠ Every variant, not the base slot alone. The wide left panel is nothing but `!important`
  // overrides of `content`, and tailwind-merge does not strip a base `overflow-clip` across
  // importance — so a compound adding `!overflow-hidden` leaves the panel carrying both, and a
  // base-only assertion stays green. Watched that way.
  const VARIANTS: Partial<DrawerProps>[] = (['bottom', 'top', 'left', 'right'] as const).flatMap(
    (direction) => [false, true].map((wide) => ({ direction, wide })),
  )

  // Any importance, any variant prefix, any axis. `overflow-clip` is the one allowed answer.
  // ⚠ The assertion is the CLASS, and has to be: jsdom has no layout, so `scrollTop` never
  // leaves 0 and no sheet is loaded for `getComputedStyle().overflow` to read. A spec asserting
  // `scrollTop === 0` would pass against the defect it is named for (`docs/testing.md`).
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
 * The phone sheet ends its body where the visible sheet ends, at every stop. vaul translates the
 * full-height sheet down by its snap offset, so a body as tall as the sheet ran that far below
 * the screen — measured at 390×844 in the Full Widget story's 633px frame, the body's bottom
 * edge 242px below the frame's at the first stop. Hence the pad, asserted as a class.
 */
describe('the phone sheet’s visible end', () => {
  const PAD = 'pb-[max(calc(var(--sy-frame-h)*0.03),var(--sy-sheet-top,0px))]'

  it('pads the bottom sheet by the part vaul translates out of sight', () => {
    mount({ direction: 'bottom' })

    const pads = classesOf('[data-vaul-drawer]').filter((token) => /^!?pb-/.test(token))

    expect(pads).toEqual([PAD])
  })
})

/**
 * Where a sticky footer's SCROLL clearance lives: `STICKY_FOOTER_CLEARANCE`, on each body beside
 * a `sticky` DrawerFooter (issue #326). The body's trailing spacer clears content at the footer's
 * published height (#320, `Drawer.sticky.test.tsx`) but cannot stop focus parking a field behind
 * the bar — only `scroll-padding-bottom` does, and the bar's own height is the whole of it.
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
