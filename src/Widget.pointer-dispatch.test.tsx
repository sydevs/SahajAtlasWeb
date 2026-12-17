// @vitest-environment jsdom
//
// Whether a `pointerdown` listener sits on the HOST's document for the whole of an embed's life.
//
// ⚠ Without one, iOS Safari sends a touch's pointer events nowhere near the widget and no menu
// opens at all — wemeditate.com and sahajayoga.nl both show it. The only listener the widget
// armed before was the bottom sheet's, which an inline embed never has.
//
// jsdom, because the arming is a custom-element lifecycle callback and `renderToStaticMarkup`
// runs none. jsdom dispatches a pointer event whatever listens, so the spy is the only reader
// of the arming there; the engine's own half needs a device.
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { boot } from '@/Widget'
import atlasAuth from '@/config/api/auth'
import embed, { DEFAULT_EMBED_CONFIG } from '@/config/embed'
import { queryClient } from '@/config/query-client'
import { ELEMENT_NAME } from '@/lib/element'

// jsdom's fresh shadow root has no `adoptedStyleSheets`, and the tree below the element is not
// the subject — `Widget.replace.test.tsx` says more about both.
vi.mock('@/styles/sheet', () => ({ adoptStyles: vi.fn() }))

vi.mock('@/App', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/App')>()),
  default: () => <p>the app</p>,
}))

beforeEach(() => {
  vi.useFakeTimers()
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.stubGlobal(
    'fetch',
    vi.fn(() => Promise.reject(new Error('no network in this lane'))),
  )
})

afterEach(() => {
  document.body.innerHTML = ''
  act(() => void vi.runOnlyPendingTimers())

  vi.useRealTimers()
  queryClient.clear()
  atlasAuth.apiKey = null
  embed.config = DEFAULT_EMBED_CONFIG
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

/** The handlers a spy on `document` was given for `pointerdown`, in call order. */
const pointerHandlers = (spy: { mock: { calls: unknown[][] } }) =>
  spy.mock.calls.filter(([type]) => type === 'pointerdown').map(([, handler]) => handler)

describe('the host document’s pointer listener', () => {
  it('is armed by a map-less inline embed, and released with the element', () => {
    const added = vi.spyOn(document, 'addEventListener')
    const removed = vi.spyOn(document, 'removeEventListener')

    boot({ ...DEFAULT_EMBED_CONFIG, key: 'sy-key-one', map: false })

    const element = document.createElement(ELEMENT_NAME)

    act(() => void document.body.append(element))

    // An inline embed renders no bottom sheet, so this is the widget's only one.
    expect(pointerHandlers(added)).toHaveLength(1)
    expect(pointerHandlers(removed)).toEqual([])

    act(() => element.remove())

    // The same handler, or the host keeps a dead listener for as long as the page lives.
    expect(pointerHandlers(removed)).toEqual(pointerHandlers(added))
  })

  it('is armed once, by the element that owns the page', () => {
    const added = vi.spyOn(document, 'addEventListener')

    boot({ ...DEFAULT_EMBED_CONFIG, key: 'sy-key-one', map: false })

    act(() => void document.body.append(document.createElement(ELEMENT_NAME)))
    act(() => void document.body.append(document.createElement(ELEMENT_NAME)))

    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining('only one'))
    expect(pointerHandlers(added)).toHaveLength(1)
  })
})
