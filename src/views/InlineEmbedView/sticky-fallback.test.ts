// @vitest-environment jsdom
// jsdom for `stickyTrapped`: it reads computed overflow up through a real shadow boundary.
import { afterEach, describe, expect, it } from 'vitest'

import {
  shiftAt,
  stickyAnimation,
  stickyPath,
  stickyTrapped,
} from '@/views/InlineEmbedView/sticky-fallback'

const box = (top: number, bottom: number) => ({ top, bottom, marginTop: 0, marginBottom: 0 })

// Page coordinates throughout: a box's place in flow, and the window's scroll offset.
describe('stickyPath', () => {
  const limits = { top: 0, bottom: 2000 }

  it('holds a top-sticky box at its inset from the scroll that brings it there', () => {
    const path = stickyPath(box(300, 350), limits, { top: 10, bottom: null }, 700)!

    expect(shiftAt(path, 0)).toBe(0)
    expect(shiftAt(path, 290)).toBe(0)
    expect(shiftAt(path, 600)).toBe(310)
  })

  it('holds a bottom-sticky box at its inset until the scroll that brings it into view', () => {
    const path = stickyPath(box(1600, 1644), limits, { top: null, bottom: 16 }, 700)!

    expect(shiftAt(path, 0)).toBe(-960)
    expect(shiftAt(path, 500)).toBe(-460)
    expect(shiftAt(path, 960)).toBe(0)
    expect(shiftAt(path, 1500)).toBe(0)
  })

  it('never takes a box out of its containing block, margins included', () => {
    const down = stickyPath(
      { top: 300, bottom: 350, marginTop: 0, marginBottom: 20 },
      { top: 0, bottom: 600 },
      { top: 10, bottom: null },
      700,
    )!

    expect(shiftAt(down, 5000)).toBe(230)

    const up = stickyPath(
      { top: 1600, bottom: 1644, marginTop: 16, marginBottom: 0 },
      { top: 1500, bottom: 1700 },
      { top: null, bottom: 16 },
      700,
    )!

    expect(shiftAt(up, 0)).toBe(-84)
  })

  it('has no path where the block leaves it no room', () => {
    expect(stickyPath(box(300, 600), { top: 0, bottom: 600 }, { top: 10, bottom: null }, 700)).toBe(
      null,
    )
  })
})

describe('stickyAnimation', () => {
  it('runs a path over its own pixels of scroll, whatever the page’s length', () => {
    const path = stickyPath(
      box(1600, 1644),
      { top: 0, bottom: 2000 },
      { top: null, bottom: 16 },
      700,
    )!

    expect(stickyAnimation(path)).toEqual({
      keyframes: [{ translate: '0 -1600px' }, { translate: '0 0px' }],
      rangeStart: '-640px',
      rangeEnd: '960px',
    })
  })
})

describe('stickyTrapped', () => {
  afterEach(() => {
    document.documentElement.removeAttribute('style')
    document.body.removeAttribute('style')
    document.body.innerHTML = ''
  })

  const widget = () => {
    const host = document.createElement('sahaj-atlas')
    const inner = document.createElement('div')

    document.body.append(host)
    host.attachShadow({ mode: 'open' }).append(inner)

    return { host, inner }
  }

  it('is trapped where <html> and <body> both set overflow, as wemeditate.com does', () => {
    document.documentElement.style.overflowX = 'hidden'
    document.body.style.overflowX = 'hidden'

    expect(stickyTrapped(widget().inner)).toBe(true)
  })

  it('is not trapped where only <body> sets it: the window takes that over', () => {
    document.body.style.overflowX = 'hidden'

    expect(stickyTrapped(widget().inner)).toBe(false)
  })

  it('is not trapped where nothing sets overflow', () => {
    expect(stickyTrapped(widget().inner)).toBe(false)
  })

  it('is not trapped inside a box that does scroll', () => {
    const { host, inner } = widget()
    const scroller = document.createElement('div')

    scroller.style.overflowY = 'auto'
    Object.defineProperty(scroller, 'scrollHeight', { value: 900 })
    Object.defineProperty(scroller, 'clientHeight', { value: 400 })
    document.body.append(scroller)
    scroller.append(host)

    expect(stickyTrapped(inner)).toBe(false)
  })
})
