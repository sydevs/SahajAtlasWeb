// @vitest-environment jsdom
//
// A DOM, because the code is drawn by an effect after the row opens, and SSR markup runs none.
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { QrPoster } from './QrPoster'

const encoder = vi.hoisted(() => ({ encodeQr: vi.fn() }))

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}))
// The encoder is the boundary: its own chunk, fetched on opening.
vi.mock('@/lib/share/qr', async (original) => ({
  ...(await original<typeof import('@/lib/share/qr')>()),
  encodeQr: encoder.encodeQr,
}))

const URL = 'https://wemeditate.com/map/gb/south-east/london/balham-library/1392'
const MATRIX = [
  [true, false],
  [false, true],
]

Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', true)
// jsdom has none, and the opened row measures itself to scroll into view.
vi.stubGlobal(
  'ResizeObserver',
  class {
    observe() {}
    unobserve() {}
    disconnect() {}
  },
)

let unmount: () => void

afterEach(() => {
  act(() => unmount())
  document.body.replaceChildren()
  encoder.encodeQr.mockReset()
})

async function renderPoster() {
  const container = document.createElement('div')

  document.body.append(container)
  const root = createRoot(container)

  unmount = () => root.unmount()
  await act(async () => root.render(<QrPoster label="Evening Meditation" url={URL} />))
}

const open = () => act(async () => document.querySelector('button')?.click())

describe('QrPoster', () => {
  it('renders a closed row, and asks for no code until it opens', async () => {
    await renderPoster()

    expect(document.body.innerHTML).toContain('share.qr_title')
    expect(document.querySelector('button')?.getAttribute('aria-expanded')).toBe('false')
    expect(document.querySelector('svg[role="img"]')).toBeNull()
    expect(encoder.encodeQr).not.toHaveBeenCalled()
  })

  it('draws the code black on white, whatever the theme, with the hint and the download', async () => {
    encoder.encodeQr.mockResolvedValue(MATRIX)
    await renderPoster()
    await open()

    const html = document.body.innerHTML

    expect(encoder.encodeQr).toHaveBeenCalledWith(URL)
    expect(html).toContain('bg-white')
    expect(html).toContain('fill="#000"')
    expect(html).not.toMatch(/dark:bg-/)
    expect(html).toContain('aria-label="share.a11y.qr_code"')
    expect(html).toContain('share.qr_hint')
    expect(html).toContain('share.qr_download')
  })

  it('says the code failed instead of drawing a broken one', async () => {
    encoder.encodeQr.mockRejectedValue(new Error('chunk failed'))
    await renderPoster()
    await open()

    const html = document.body.innerHTML

    expect(html).toContain('role="alert"')
    expect(html).toContain('share.qr_failed')
    expect(html).not.toContain('role="img"')
  })
})
