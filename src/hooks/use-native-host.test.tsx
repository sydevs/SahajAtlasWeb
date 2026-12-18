import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { useInNativeHost } from './use-native-host'

import { postToNativeHost } from '@/lib/native-host'
import { DEFAULT_WIDGET_MODE, WidgetModeContext } from '@/config/mode'

afterEach(() => vi.unstubAllGlobals())

const share = { type: 'share', url: 'https://x.test/1' } as const

function Probe() {
  return <>{useInNativeHost() ? 'in app' : 'in browser'}</>
}

// `standalone` is the page a native app opens; an embed is on somebody else's site.
const render = (standalone: boolean) =>
  renderToStaticMarkup(
    <WidgetModeContext.Provider value={{ ...DEFAULT_WIDGET_MODE, standalone }}>
      <Probe />
    </WidgetModeContext.Provider>,
  )

describe('useInNativeHost', () => {
  it.each([
    ['nothing', undefined],
    ['a string', 'SahajAtlasHost'],
    ['an object with no postMessage', {}],
  ])('is false with %s under the channel name', (_, value) => {
    vi.stubGlobal('window', { SahajAtlasHost: value })

    expect(render(true)).toBe('in browser')
  })

  it('is true on the standalone page, and never in an embed, where that name is the host’s', () => {
    vi.stubGlobal('window', { SahajAtlasHost: { postMessage: () => undefined } })

    expect(render(true)).toBe('in app')
    expect(render(false)).toBe('in browser')
  })
})

describe('postToNativeHost', () => {
  it('posts a message as one JSON string', () => {
    const postMessage = vi.fn()

    vi.stubGlobal('window', { SahajAtlasHost: { postMessage } })

    expect(postToNativeHost({ ...share, title: 'Evening' })).toBe(true)
    expect(postMessage).toHaveBeenCalledExactlyOnceWith(
      '{"type":"share","url":"https://x.test/1","title":"Evening"}',
    )
  })

  it('reports a missing bridge, and one that throws, as undelivered', () => {
    vi.stubGlobal('window', {})
    expect(postToNativeHost(share)).toBe(false)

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
