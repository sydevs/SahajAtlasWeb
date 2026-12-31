// @vitest-environment jsdom
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createRoot } from 'react-dom/client'

import { type UseTurnstile, useTurnstile } from './use-turnstile'

import { type PageMessage, sendFromFrame } from '@/test-support/turnstile-frame'

/**
 * The challenge lives in a frame SahajCloud serves (#343, sydevs/SahajCloud#1072), so this covers
 * the `postMessage` seam between the widget and that frame — the part no pure test can express and
 * no browser pass can reach, since one cannot drive an unsolved challenge to each of these states.
 * **jsdom, because an iframe and its `contentWindow` are the subject**: SSR mounts no frame at all.
 */

// Mutable, so the re-mount case can change one between renders — the hook keys its effect on
// both, because Turnstile bakes them into the widget it renders.
let theme = 'dark'
let languageCode = 'cs'

vi.mock('@/hooks/use-theme', () => ({ useTheme: () => ({ theme }) }))
vi.mock('@/hooks/use-locale', () => ({ useLocale: () => ({ languageCode }) }))
// A marker rather than the English, so the frame's name can only come from the key: boot English
// spells this one `Security check`, which the hardcoded string it replaces also spelled.
vi.mock('@/config/i18n', () => ({ default: { t: (key: string) => `translated:${key}` } }))

let container: HTMLDivElement
let cleanup: (() => void) | null = null
let hook: UseTurnstile

function Probe() {
  hook = useTurnstile()

  return <div ref={hook.challengeRef} />
}

/** Mounts a form-side consumer, so the frame is appended the way a real view appends it. */
async function mount(node = <Probe />) {
  const root = createRoot(container)

  await act(async () => root.render(node))
  cleanup = () => act(() => root.unmount())
}

const frame = () => container.querySelector('iframe')

/** Speaks as the challenge page does. `sendFromFrame` owns the origin and source. */
function fromFrame(message: PageMessage, overrides: MessageEventInit = {}) {
  const iframe = frame()

  if (!iframe) throw new Error('no challenge frame')

  act(() => sendFromFrame(iframe, message, overrides))
}

beforeEach(() => {
  theme = 'dark'
  languageCode = 'cs'
  container = document.createElement('div')
  document.body.appendChild(container)
})

afterEach(() => {
  cleanup?.()
  cleanup = null
  container.remove()
  document.body.innerHTML = ''
})

describe('useTurnstile', () => {
  it('frames the SahajCloud challenge page, naming this document as its parent', async () => {
    await mount()

    const iframe = frame()
    const url = new URL(iframe?.src as string)

    expect(url.origin).toBe(new URL(import.meta.env.VITE_SAHAJCLOUD_URL).origin)
    // SahajCloud's route, written out: a constant shared with the hook would follow it anywhere.
    expect(url.pathname).toBe('/api/atlas/challenge')
    // The page hands its token to this origin alone, so it must be the document the frame is in.
    expect(url.searchParams.get('parent')).toBe(window.location.origin)
    expect(url.searchParams.get('theme')).toBe('dark')
    expect(url.searchParams.get('language')).toBe('cs')
    // The form mounts a real challenge, never the probe's handshake-only mode.
    expect(url.searchParams.get('probe')).toBeNull()
    // The frame's accessible name, read in the middle of a form a visitor is filling in.
    expect(iframe?.title).toBe('translated:common.a11y.security_check')
  })

  it('delegates the features Turnstile asks for on its own widget frame', async () => {
    await mount()

    const allow = frame()?.allow ?? ''

    // Permissions Policy is hierarchical: `api.js` sets these on the frame it renders inside
    // our page, and that delegation grants nothing our own document was not granted first.
    for (const feature of [
      'cross-origin-isolated',
      'fullscreen',
      'autoplay',
      'keyboard-map',
      'gamepad',
      'xr-spatial-tracking',
    ])
      expect(allow).toContain(feature)

    // Not a Private State Token name, under either spelling: `api.js` asks for none an engine
    // knows, so nothing a parent delegates can reach the capability.
    expect(allow).not.toContain('token')
  })

  it('is loading until the frame hands back its handshake', async () => {
    await mount()

    expect(hook.status).toBe('loading')

    fromFrame({ type: 'ready' })

    expect(hook.status).toBe('ready')
    // Rendered is not solved. A token here would enable Submit before anyone clicked.
    expect(hook.token).toBeNull()
  })

  it('takes the solved token', async () => {
    await mount()
    fromFrame({ type: 'ready' })
    fromFrame({ type: 'token', token: 'tok-1' })

    expect(hook.token).toBe('tok-1')
    expect(hook.status).toBe('ready')
  })

  it('hands a token to one submit only, until a reset', async () => {
    await mount()
    fromFrame({ type: 'ready' })
    fromFrame({ type: 'token', token: 'tok-1' })

    let first: string | null = null
    let second: string | null = 'unread'

    act(() => {
      first = hook.take()
      second = hook.take()
    })

    expect(first).toBe('tok-1')
    expect(second).toBeNull()
    expect(hook.token).toBe('tok-1')

    act(() => hook.reset())
    expect(hook.token).toBeNull()
    expect(hook.take()).toBeNull()
  })

  it('keeps the frame collapsed until the challenge needs the visitor', async () => {
    await mount()
    fromFrame({ type: 'ready' })

    expect(frame()?.height).toBe('0')

    fromFrame({ type: 'interactive' })
    expect(frame()?.height).toBe('65')

    fromFrame({ type: 'settled' })
    expect(frame()?.height).toBe('0')
  })

  // A 0px flex item still takes its column's gap on both sides: the registration form showed
  // about 24px of blank where 12px belonged (#367). Out of flow, the slot takes none.
  it('takes the collapsed slot out of its column, and puts it back to ask for a click', async () => {
    await mount()
    const slot = () => frame()?.parentElement

    fromFrame({ type: 'ready' })
    expect(slot()?.style.position).toBe('absolute')

    fromFrame({ type: 'interactive' })
    expect(slot()?.style.position).toBe('')

    fromFrame({ type: 'settled' })
    expect(slot()?.style.position).toBe('absolute')
  })

  it('refuses an empty token, which would enable Submit and then fail verification', async () => {
    await mount()
    fromFrame({ type: 'ready' })
    fromFrame({ type: 'token', token: '' })

    expect(hook.token).toBeNull()
  })

  it('drops the token on expiry, without blocking the form', async () => {
    await mount()
    fromFrame({ type: 'token', token: 'tok-1' })
    fromFrame({ type: 'expired' })

    expect(hook.token).toBeNull()
    expect(hook.status).toBe('ready')
  })

  it('does not latch blocked: a later token wins the form back', async () => {
    await mount()
    fromFrame({ type: 'error' })

    expect(hook.status).toBe('blocked')

    // Turnstile's `retry` defaults to `auto`, so an errored challenge often solves by itself.
    // Latching here would leave a visitor holding a valid token behind a dead submit button.
    fromFrame({ type: 'token', token: 'tok-2' })

    expect(hook.status).toBe('ready')
    expect(hook.token).toBe('tok-2')
  })

  it.each([
    ['another window', { source: window }],
    ['another origin', { origin: 'https://evil.example' }],
    // Anything else the page's own scripts post, `api.js` among them: same source, same origin.
    ['no channel', { data: { type: 'token', token: 'tok-other' } }],
  ])('ignores a token from %s', async (_label, overrides: MessageEventInit) => {
    await mount()
    fromFrame({ type: 'token', token: 'tok-1' }, overrides)

    expect(hook.token).toBeNull()
  })

  it('reports blocked when the frame never answers', async () => {
    vi.useFakeTimers()
    await mount()

    expect(hook.status).toBe('loading')

    // A `frame-src` that refuses us, or a proxy that swallows the request, produces no message
    // at all. Without this the form sat on `loading` for ever, behind a submit button that
    // could never produce a token.
    await act(async () => vi.advanceTimersByTimeAsync(19_999))

    expect(hook.status).toBe('loading')

    await act(async () => vi.advanceTimersByTimeAsync(1))

    expect(hook.status).toBe('blocked')
    vi.useRealTimers()
  })

  it('does not call the frame dead once it has handshaken', async () => {
    vi.useFakeTimers()
    await mount()
    fromFrame({ type: 'ready' })

    // An unsolved challenge is Turnstile's business after the handshake, not a dead frame's.
    await act(async () => vi.advanceTimersByTimeAsync(60_000))

    expect(hook.status).toBe('ready')
    vi.useRealTimers()
  })

  it('asks the frame to reset, and drops the token first', async () => {
    await mount()
    fromFrame({ type: 'ready' })
    fromFrame({ type: 'token', token: 'tok-1' })

    const posted = vi.fn()

    vi.spyOn(frame()?.contentWindow as Window, 'postMessage').mockImplementation(posted)

    act(() => hook.reset())

    expect(hook.token).toBeNull()
    // Addressed to the frame's own origin, as narrowly as the inbound filter reads it: a frame
    // navigated elsewhere gets no command rather than one aimed at whatever occupies it.
    expect(posted).toHaveBeenCalledWith(
      { channel: 'sahaj-atlas-turnstile', type: 'reset' },
      new URL(frame()?.src as string).origin,
    )
  })

  it('says when the challenge needs a click, and stops saying so once it settles', async () => {
    await mount()
    fromFrame({ type: 'ready' })

    expect(hook.needsClick).toBe(false)

    fromFrame({ type: 'interactive' })
    expect(hook.needsClick).toBe(true)

    fromFrame({ type: 'settled' })
    expect(hook.needsClick).toBe(false)
  })

  it('keeps a clicked challenge on screen until it settles', async () => {
    await mount()
    fromFrame({ type: 'ready' })
    fromFrame({ type: 'interactive' })
    fromFrame({ type: 'token', token: 'tok-1' })

    // Cloudflare shows its success mark in the frame; collapsing on the token would cut it off.
    expect(hook.token).toBe('tok-1')
    expect(frame()?.height).toBe('65')

    fromFrame({ type: 'settled' })
    expect(frame()?.height).toBe('0')
    expect(hook.token).toBe('tok-1')
  })

  it('collapses the frame when a shown challenge errors', async () => {
    await mount()
    fromFrame({ type: 'ready' })
    fromFrame({ type: 'interactive' })
    fromFrame({ type: 'error' })

    expect(hook.status).toBe('blocked')
    expect(frame()?.height).toBe('0')
    expect(frame()?.parentElement?.style.position).toBe('absolute')
  })

  it('replaces a frame it cannot reach to reset, rather than keep a spent token', async () => {
    await mount()
    fromFrame({ type: 'token', token: 'tok-1' })

    const first = frame()

    vi.spyOn(first as HTMLIFrameElement, 'contentWindow', 'get').mockReturnValue(null)
    act(() => hook.reset())

    expect(hook.token).toBeNull()
    expect(hook.status).toBe('loading')
    expect(frame()).not.toBe(first)
  })

  it('detaches its window listener on unmount', async () => {
    // Not a tidiness check: the listener is on `window`, which the HOST page owns and which
    // outlives every form. One leaked per open accumulates for the life of their page, and
    // each kept its own frame reference alive. Removing the frame is covered by the
    // theme-change case above, where a frame left behind is the one found.
    const added = vi.spyOn(window, 'addEventListener')
    const removed = vi.spyOn(window, 'removeEventListener')
    const messages = (spy: typeof added) =>
      spy.mock.calls.filter(([type]) => type === 'message').length

    await mount()

    expect(messages(added)).toBe(1)

    cleanup?.()
    cleanup = null

    expect(messages(removed)).toBe(1)
  })

  it('re-mounts the frame on a theme change, dropping the unsolved token with it', async () => {
    const root = createRoot(container)

    await act(async () => root.render(<Probe />))
    cleanup = () => act(() => root.unmount())

    fromFrame({ type: 'token', token: 'tok-light' })

    expect(hook.token).toBe('tok-light')

    theme = 'light'
    await act(async () => root.render(<Probe />))

    // Turnstile bakes the theme into the widget at render time, so the frame is replaced. The
    // new widget has not been solved, so holding the old token would send a dead one.
    expect(new URL(frame()?.src as string).searchParams.get('theme')).toBe('light')
    expect(hook.token).toBeNull()
  })

  it('keeps the frame, and the solved token, across a re-render', async () => {
    const root = createRoot(container)

    await act(async () => root.render(<Probe />))
    cleanup = () => act(() => root.unmount())

    fromFrame({ type: 'token', token: 'tok-1' })

    const first = frame()

    // A translation bundle landing re-renders the form around this hook. Anything in the effect's
    // dependencies that moves per render would mount a fresh challenge and drop a solved token,
    // which the visitor sees as Submit going dead after they passed the check.
    await act(async () => root.render(<Probe />))

    expect(frame()).toBe(first)
    expect(hook.token).toBe('tok-1')
  })
})

describe('probeTurnstile', () => {
  const probeFrame = () =>
    [...document.body.querySelectorAll('iframe')].find((node) =>
      node.src.includes('/api/atlas/challenge'),
    )

  /**
   * Starts the check on a FRESH copy of the module. ⚠ **Fresh, because the verdict is memoized at
   * module scope.** ⚠ **Every case runs on fake timers, the only thing that makes them
   * non-vacuous**: the handshake timeout answers `false` too, so on real timers a case passes
   * whether its signal was read or ignored; frozen, an ignored signal stays pending for good.
   */
  async function startProbe() {
    vi.useFakeTimers()
    vi.resetModules()

    const { probeTurnstile } = await import('./use-turnstile')
    const verdicts: (boolean | 'pending')[] = []
    const run = () => {
      const index = verdicts.push('pending') - 1

      return probeTurnstile().then((verdict) => {
        verdicts[index] = verdict
      })
    }

    return {
      run,
      done: run(),
      settled: (index = 0) => verdicts[index],
    }
  }

  const fromProbe = (message: PageMessage) => {
    const iframe = probeFrame()

    if (!iframe) throw new Error('no probe frame')

    sendFromFrame(iframe, message)
  }

  afterEach(() => {
    vi.useRealTimers()
  })

  it('mounts a handshake-only frame and resolves true on ready', async () => {
    const probe = await startProbe()

    expect(new URL(probeFrame()?.src as string).searchParams.get('probe')).toBe('1')

    fromProbe({ type: 'ready' })
    await probe.done

    expect(probe.settled()).toBe(true)
    // The frame is torn down with the verdict: it exists only to produce one.
    expect(probeFrame()).toBeUndefined()
  })

  it('resolves false at once when the frame reports an error', async () => {
    const probe = await startProbe()

    // SahajCloud refusing this page's origin, among others: posted the moment the page loads.
    fromProbe({ type: 'error' })
    await probe.done

    expect(probe.settled()).toBe(false)
  })

  it('resolves false only once two silent frames have had their full wait', async () => {
    // A `frame-src` that refuses the frame is silent to its parent, so this is the path a host's
    // stale CSP takes. A slow network is silent too, so the first silence earns a fresh frame.
    const probe = await startProbe()
    const first = probeFrame()

    await vi.advanceTimersByTimeAsync(19_999)

    expect(probe.settled()).toBe('pending')

    await vi.advanceTimersByTimeAsync(1)

    expect(probe.settled()).toBe('pending')
    expect(probeFrame()).toBeDefined()
    expect(probeFrame()).not.toBe(first)

    await vi.advanceTimersByTimeAsync(20_000)
    await probe.done

    expect(probe.settled()).toBe(false)
    expect(probeFrame()).toBeUndefined()
  })

  it('takes a second frame that answers after the first fell silent', async () => {
    const probe = await startProbe()

    await vi.advanceTimersByTimeAsync(20_000)
    fromProbe({ type: 'ready' })
    await probe.done

    expect(probe.settled()).toBe(true)
  })

  it('checks once per page and shares the answer', async () => {
    const probe = await startProbe()

    fromProbe({ type: 'ready' })
    await probe.done

    const second = probe.run()

    await second

    // A remounted interface would otherwise pay
    // for a whole browsing context, three of our chunks and a Cloudflare script eval each time.
    expect(probe.settled(1)).toBe(true)
    expect(probeFrame()).toBeUndefined()
  })

  it('checks again after a negative verdict', async () => {
    const probe = await startProbe()

    fromProbe({ type: 'error' })
    await probe.done

    // Not cached: the same verdict covers a CSP refusal and a request that simply failed, and
    // the second of those can recover. The script load this replaced cleared its memo for the
    // same reason.
    const second = probe.run()

    expect(probeFrame()).toBeDefined()

    fromProbe({ type: 'ready' })
    await second

    expect(probe.settled(1)).toBe(true)
  })
})
