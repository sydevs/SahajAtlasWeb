import { renderToStaticMarkup } from 'react-dom/server'
import { describe, it, expect, vi, afterEach } from 'vitest'

import { useWebShare } from './use-web-share'

import { DEFAULT_WIDGET_MODE, WidgetModeContext } from '@/config/mode'

// This is a node-only hook test, with no jsdom.
// A probe component renders the hook, so its synchronous `canShare` shows up in the SSR markup.
// It also captures the returned value, so the async `share()` can be driven directly.
// This stubs `navigator.share` per case. Node has a global `navigator`, but no `.share`.
// `standalone` is the page a native app opens; the default is an embed on somebody's site.

let captured: ReturnType<typeof useWebShare> | undefined

function Probe() {
  captured = useWebShare()

  return <span>{captured.canShare ? 'can-share' : 'no-share'}</span>
}

function render({ standalone = false } = {}) {
  return renderToStaticMarkup(
    <WidgetModeContext.Provider value={{ ...DEFAULT_WIDGET_MODE, standalone }}>
      <Probe />
    </WidgetModeContext.Provider>,
  )
}

afterEach(() => {
  captured = undefined
  vi.unstubAllGlobals()
})

describe('useWebShare', () => {
  it('reports no capability when navigator.share is absent', () => {
    expect(render()).toContain('no-share')
  })

  it('detects capability when navigator.share exists', () => {
    vi.stubGlobal('navigator', { share: () => Promise.resolve() })

    expect(render()).toContain('can-share')
  })

  it('share() reports shared, dismissed, and blocked outcomes apart', async () => {
    const share = vi
      .fn()
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new DOMException('closed', 'AbortError'))
      .mockRejectedValueOnce(new DOMException('blocked', 'NotAllowedError'))

    vi.stubGlobal('navigator', { share })
    render()

    const data = { title: 't', url: 'https://x.test/e/1' }

    expect(await captured!.share(data)).toBe('shared')
    // Closing the sheet is not a failure: the caller keeps the Share button.
    expect(await captured!.share(data)).toBe('dismissed')
    expect(await captured!.share(data)).toBe('unavailable')
    expect(share).toHaveBeenCalledTimes(3)
  })

  it('share() reports unavailable when the API is missing', async () => {
    vi.stubGlobal('navigator', {})
    render()

    expect(await captured!.share({ url: 'https://x.test/e/1' })).toBe('unavailable')
  })

  it('hands the share to a native host, ahead of navigator.share', async () => {
    const postMessage = vi.fn()
    const share = vi.fn()

    vi.stubGlobal('window', { SahajAtlasHost: { postMessage } })
    vi.stubGlobal('navigator', { share })

    expect(render({ standalone: true })).toContain('can-share')
    expect(await captured!.share({ title: 't', url: 'https://x.test/e/1' })).toBe('shared')
    expect(postMessage).toHaveBeenCalledExactlyOnceWith(
      '{"type":"share","url":"https://x.test/e/1","title":"t"}',
    )
    expect(share).not.toHaveBeenCalled()
  })

  it('reports unavailable when the native bridge throws, so the targets open', async () => {
    vi.stubGlobal('window', {
      SahajAtlasHost: {
        postMessage: () => {
          throw new Error('bridge gone')
        },
      },
    })
    render({ standalone: true })

    expect(await captured!.share({ url: 'https://x.test/e/1' })).toBe('unavailable')
  })

  it('ignores the channel in an embed, where that name is the host page’s', async () => {
    const postMessage = vi.fn()

    vi.stubGlobal('window', { SahajAtlasHost: { postMessage } })
    vi.stubGlobal('navigator', {})

    expect(render()).toContain('no-share')
    expect(await captured!.share({ url: 'https://x.test/e/1' })).toBe('unavailable')
    expect(postMessage).not.toHaveBeenCalled()
  })
})
