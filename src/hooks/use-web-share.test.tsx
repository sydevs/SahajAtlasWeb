import { renderToStaticMarkup } from 'react-dom/server'
import { describe, it, expect, vi, afterEach } from 'vitest'

import { useWebShare } from './use-web-share'

// This is a node-only hook test, with no jsdom.
// A probe component renders the hook, so its synchronous `canShare` shows up in the SSR markup.
// It also captures the returned value, so the async `share()` can be driven directly.
// This stubs `navigator.share` per case. Node has a global `navigator`, but no `.share`.

let captured: ReturnType<typeof useWebShare> | undefined

function Probe() {
  captured = useWebShare()

  return <span>{captured.canShare ? 'can-share' : 'no-share'}</span>
}

afterEach(() => {
  captured = undefined
  vi.unstubAllGlobals()
})

describe('useWebShare', () => {
  it('reports no capability when navigator.share is absent', () => {
    expect(renderToStaticMarkup(<Probe />)).toContain('no-share')
  })

  it('detects capability when navigator.share exists', () => {
    vi.stubGlobal('navigator', { share: () => Promise.resolve() })

    expect(renderToStaticMarkup(<Probe />)).toContain('can-share')
  })

  it('share() reports shared, dismissed, and blocked outcomes apart', async () => {
    const share = vi
      .fn()
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new DOMException('closed', 'AbortError'))
      .mockRejectedValueOnce(new DOMException('blocked', 'NotAllowedError'))

    vi.stubGlobal('navigator', { share })
    renderToStaticMarkup(<Probe />)

    const data = { title: 't', url: 'https://x.test/e/1' }

    expect(await captured!.share(data)).toBe('shared')
    // Closing the sheet is not a failure: the caller keeps the Share button.
    expect(await captured!.share(data)).toBe('dismissed')
    expect(await captured!.share(data)).toBe('unavailable')
    expect(share).toHaveBeenCalledTimes(3)
  })

  it('share() reports unavailable when the API is missing', async () => {
    vi.stubGlobal('navigator', {})
    renderToStaticMarkup(<Probe />)

    expect(await captured!.share({ url: 'https://x.test/e/1' })).toBe('unavailable')
  })

  // An Android WebView has no `navigator.share`, so the app's channel is the only sheet there.
  it('hands the share to a native host, ahead of navigator.share', async () => {
    const postMessage = vi.fn()
    const share = vi.fn()

    vi.stubGlobal('window', { SahajAtlasHost: { postMessage } })
    vi.stubGlobal('navigator', { share })

    expect(renderToStaticMarkup(<Probe />)).toContain('can-share')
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
    renderToStaticMarkup(<Probe />)

    expect(await captured!.share({ url: 'https://x.test/e/1' })).toBe('unavailable')
  })
})
