// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'

import { listenForSheetMoves, wakesSheetLoop } from './sheet-wake'

/**
 * jsdom, because the whole question is what a `document` listener is handed for an event
 * dispatched inside a shadow root. A pure test would have to stub the retargeting, which
 * is the thing under test.
 *
 * The suite dispatches real events and reads them in a real document listener, rather than
 * constructing an event object — retargeting happens on dispatch, so a hand-built
 * `{ target }` would prove nothing.
 */

let host: HTMLElement
let sheet: HTMLElement
let inner: HTMLElement

afterEach(() => {
  document.body.innerHTML = ''
})

/** The sheet as `DrawerStack` finds it: portaled inside the widget's own root. */
function mountSheet() {
  host = document.createElement('sahaj-atlas')
  document.body.append(host)

  const root = host.attachShadow({ mode: 'open' })

  sheet = document.createElement('div')
  sheet.setAttribute('data-vaul-drawer', '')
  inner = document.createElement('button')
  sheet.append(inner)
  root.append(sheet)
}

/** Dispatches on `from` and answers what a listener on `at` decides. */
function heardAt(from: EventTarget, event: Event, at: Node = document) {
  let seen: { retargeted: unknown; wakes: boolean } | null = null

  const listener = (received: Event) => {
    seen = { retargeted: received.target, wakes: wakesSheetLoop(received, sheet) }
  }

  at.addEventListener(event.type, listener, true)
  from.dispatchEvent(event)
  at.removeEventListener(event.type, listener, true)

  return seen as unknown as { retargeted: unknown; wakes: boolean }
}

const composed = (type: string) => new Event(type, { bubbles: true, composed: true })
// How a browser dispatches every transition event: it bubbles, but stays inside its root.
const transition = () => new Event('transitionrun', { bubbles: true })
const heardAtRoot = (from: EventTarget, event: Event) => heardAt(from, event, sheet.getRootNode())

describe('wakesSheetLoop', () => {
  it('wakes on a drag inside the sheet, which the document reports as the host', () => {
    mountSheet()

    const seen = heardAt(inner, composed('pointerdown'))

    // The hazard, asserted beside the fix: this is what `sheet.contains(target)` was given.
    expect(seen.retargeted).toBe(host)
    expect(sheet.contains(host)).toBe(false)
    expect(seen.wakes).toBe(true)
  })

  it("wakes on the sheet's own snap animation", () => {
    mountSheet()

    expect(heardAtRoot(sheet, transition()).wakes).toBe(true)
  })

  it('ignores a transition on a control inside the sheet', () => {
    mountSheet()

    // A `transition-colors` hover must not re-arm 30 frames of layout reads.
    expect(heardAtRoot(inner, transition()).wakes).toBe(false)
  })

  it("ignores a pointer event on the host's own page", () => {
    mountSheet()

    const elsewhere = document.createElement('div')

    document.body.append(elsewhere)

    expect(heardAt(elsewhere, composed('pointerdown')).wakes).toBe(false)
  })

  it('wakes on resize, which carries no element target', () => {
    mountSheet()

    expect(wakesSheetLoop(new Event('resize'), sheet)).toBe(true)
  })

  it('wakes on the loop’s own first call, with no event at all', () => {
    mountSheet()

    expect(wakesSheetLoop(undefined, sheet)).toBe(true)
  })
})

describe('listenForSheetMoves', () => {
  /** Arms the listeners the way `DrawerStack` does, from the node the sheet portals into. */
  function listen() {
    const woken: string[] = []
    const stop = listenForSheetMoves(sheet, (event) => {
      if (wakesSheetLoop(event, sheet)) woken.push(event?.type ?? '')
    })

    return { woken, stop }
  }

  // A browser dispatches every transition event uncomposed, so from inside the widget's shadow
  // root it never reaches the host's document. The pin tap that starts such a snap lands on the
  // map, outside the sheet, so nothing else wakes the loop.
  it("wakes on the sheet's own snap animation, which never leaves the shadow root", () => {
    mountSheet()

    const { woken, stop } = listen()

    sheet.dispatchEvent(transition())
    stop()

    expect(woken).toEqual(['transitionrun'])
  })

  it('wakes on a drag inside the sheet and on a resize', () => {
    mountSheet()

    const { woken, stop } = listen()

    inner.dispatchEvent(composed('pointerdown'))
    window.dispatchEvent(new Event('resize'))
    stop()

    expect(woken).toEqual(['pointerdown', 'resize'])
  })

  it('hears nothing once stopped', () => {
    mountSheet()

    const { woken, stop } = listen()

    stop()
    sheet.dispatchEvent(transition())
    inner.dispatchEvent(composed('pointerdown'))
    window.dispatchEvent(new Event('resize'))

    expect(woken).toEqual([])
  })
})
