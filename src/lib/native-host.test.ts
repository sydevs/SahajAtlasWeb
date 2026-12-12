import { afterEach, describe, expect, it, vi } from 'vitest'

import { inNativeHost, postToNativeHost } from './native-host'

afterEach(() => vi.unstubAllGlobals())

const share = { type: 'share', url: 'https://x.test/1' } as const

describe('native host', () => {
  it('is absent outside a native WebView', () => {
    vi.stubGlobal('window', {})

    expect(inNativeHost()).toBe(false)
    expect(postToNativeHost(share)).toBe(false)
  })

  it.each([
    ['a string', 'SahajAtlasHost'],
    ['an object with no postMessage', {}],
  ])('ignores %s under the channel name', (_, value) => {
    vi.stubGlobal('window', { SahajAtlasHost: value })

    expect(inNativeHost()).toBe(false)
  })

  it('posts a message as one JSON string', () => {
    const postMessage = vi.fn()

    vi.stubGlobal('window', { SahajAtlasHost: { postMessage } })

    expect(inNativeHost()).toBe(true)
    expect(postToNativeHost({ ...share, title: 'Evening' })).toBe(true)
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

    expect(postToNativeHost(share)).toBe(false)
  })
})
