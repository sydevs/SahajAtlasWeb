import { afterEach, describe, expect, it, vi } from 'vitest'

import { nativeHost, postToNativeHost } from './native-host'

afterEach(() => vi.unstubAllGlobals())

describe('nativeHost', () => {
  it('is absent outside a native WebView', () => {
    vi.stubGlobal('window', {})

    expect(nativeHost()).toBeUndefined()
    expect(postToNativeHost({ type: 'share', url: 'https://x.test/1' })).toBe(false)
  })

  // A page global that merely shares the name is not a channel.
  it.each([
    ['a string', 'SahajAtlasHost'],
    ['an object with no postMessage', {}],
  ])('ignores %s under the channel name', (_, value) => {
    vi.stubGlobal('window', { SahajAtlasHost: value })

    expect(nativeHost()).toBeUndefined()
  })

  it('posts a message as one JSON string', () => {
    const postMessage = vi.fn()

    vi.stubGlobal('window', { SahajAtlasHost: { postMessage } })

    expect(postToNativeHost({ type: 'share', url: 'https://x.test/1', title: 'Evening' })).toBe(
      true,
    )
    expect(postMessage).toHaveBeenCalledExactlyOnceWith(
      '{"type":"share","url":"https://x.test/1","title":"Evening"}',
    )
  })

  it('reports a bridge that throws as undelivered', () => {
    vi.stubGlobal('window', {
      SahajAtlasHost: {
        postMessage: () => {
          throw new Error('bridge gone')
        },
      },
    })

    expect(postToNativeHost({ type: 'share', url: 'https://x.test/1' })).toBe(false)
  })
})
