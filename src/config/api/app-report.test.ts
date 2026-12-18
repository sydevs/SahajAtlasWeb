import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { announceApp } from './app-report'

import livePreview from '@/config/live-preview/protocol'
import { queryClient } from '@/config/query-client'
import { readSource, sourceFiles } from '@/test-support/source-tree'

// The SDK is the boundary, as in `embed-announce.test.ts`: the real read and the real send run.
const request = vi.hoisted(() => vi.fn())

vi.mock('@payloadcms/sdk', () => ({
  PayloadSDK: class {
    request = request
  },
}))
vi.mock('@/config/i18n', () => ({ default: { resolvedLanguage: 'fr' } }))

const jsonResponse = (data: unknown) => ({ json: async () => data })

/** Answers the client read with a record of `type`, and the report with `report`. */
const serve = (type: string, report: () => unknown = () => jsonResponse({ ok: true })) =>
  request.mockImplementation(async ({ path }: { path: string }) =>
    path === '/clients/me' ? jsonResponse({ user: { id: 7, type } }) : report(),
  )

const reports = () => request.mock.calls.map(([call]) => call).filter((c) => c.method === 'POST')

/** The page an app's WebView opens is its own `top`; a framed one is not. */
const stubPage = ({ framed = false, channel = false } = {}) => {
  const self = {}

  vi.stubGlobal('window', {
    location: {
      href: 'https://sahajatlas.com/gb/london',
      origin: 'https://sahajatlas.com',
      pathname: '/gb/london',
    },
    self,
    top: framed ? {} : self,
    SahajAtlasHost: channel ? { postMessage: () => undefined } : undefined,
  })
}

beforeEach(() => {
  stubPage()
  serve('app')
})

afterEach(() => {
  livePreview.active = false
  queryClient.clear()
  request.mockReset()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('announceApp', () => {
  it.each([true, false])('reports an app’s visit, with its channel as %s', async (channel) => {
    stubPage({ channel })
    await announceApp('app-key')

    expect(reports()).toEqual([
      {
        method: 'POST',
        path: '/clients/report',
        json: expect.objectContaining({
          origin: 'https://sahajatlas.com',
          pathname: '/',
          mode: 'inline',
          channel,
        }),
      },
    ])
    expect(reports()[0].json).not.toHaveProperty('locale')
  })

  it('sends nothing for a website’s key', async () => {
    serve('website')
    await announceApp('site-key')

    expect(request).toHaveBeenCalledOnce()
    expect(reports()).toEqual([])
  })

  it('sends nothing from a frame, or in a live preview of the app’s record', async () => {
    stubPage({ framed: true })
    await announceApp('app-key')

    stubPage()
    livePreview.active = true
    await announceApp('app-key')

    expect(reports()).toEqual([])
  })

  it('turns a refused report into a console warning, never a rejection', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)

    serve('app', () => {
      throw new Error('This origin is not allowed for this API client.')
    })

    await expect(announceApp('app-key')).resolves.toBeUndefined()
    expect(warn).toHaveBeenCalledOnce()
  })

  it('leaves a failed client read to the interface', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)

    request.mockResolvedValue(jsonResponse({ user: null }))

    await expect(announceApp('app-key')).resolves.toBeUndefined()
    expect(reports()).toEqual([])
    expect(warn).not.toHaveBeenCalled()
  })
})

// Pinned like `announceEmbed`'s (`announce-site.test.ts`): the call is what makes an app's map report.
describe('the announceApp call site', () => {
  it('is main.tsx, once, and nowhere else', () => {
    const calls = sourceFiles({ includeStories: true })
      .filter((path) => path !== 'config/api/app-report.ts')
      .flatMap((path) => (readSource(path).match(/\bannounceApp\s*\(/g) ?? []).map(() => path))

    expect(calls).toEqual(['main.tsx'])
  })
})
