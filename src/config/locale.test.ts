import { describe, it, expect, vi, beforeEach } from 'vitest'

import { preferredLocale } from './i18n-options'
import { applyLocale, bootLocale, requestedLocale } from './locale'

// The single writer's job is a SEQUENCE — fetch, write the resource, switch — so this suite drives
// two of them overlapping. Everything at the boundary is mocked: i18next (whose real instance boots
// a detector), the shared QueryClient and the fetcher module. `preferredLocale` is left real,
// because which locale each call resolves to is the input the ordering test depends on.
const {
  changeLanguage,
  addResourceBundle,
  detected,
  getQueryData,
  ensureQueryData,
  reportInternalError,
} = vi.hoisted(() => ({
  changeLanguage: vi.fn(async (_locale: string) => undefined),
  addResourceBundle: vi.fn(),
  // i18next's raw detected tag, which `bootLocale` exists to stop trusting on its own.
  detected: { language: 'en-US' },
  getQueryData: vi.fn(),
  ensureQueryData: vi.fn(),
  reportInternalError: vi.fn(),
}))

vi.mock('./i18n', () => ({
  default: {
    changeLanguage,
    addResourceBundle,
    get language() {
      return detected.language
    },
  },
}))
vi.mock('./query-client', () => ({ queryClient: { getQueryData, ensureQueryData } }))
vi.mock('./api/fetch', () => ({
  translationsQuery: (locale: string) => ({ queryKey: ['translations', locale] }),
}))
vi.mock('@/lib/report', () => ({ reportInternalError }))

/** A bundle whose arrival the test, not the network, decides. */
const deferred = <T>() => {
  let settle!: { resolve: (value: T) => void; reject: (error: unknown) => void }
  const promise = new Promise<T>((resolve, reject) => {
    settle = { resolve, reject }
  })

  // An unhandled rejection here would fail the run before the assertion does; `applyLocale`
  // is the only consumer that matters.
  promise.catch(() => {})

  return { promise, ...settle }
}

/** Which locales `changeLanguage` was asked for, in the order it was asked. */
const switches = () => changeLanguage.mock.calls.map(([locale]) => locale)

beforeEach(() => {
  detected.language = 'en-US'
  changeLanguage.mockClear()
  addResourceBundle.mockClear()
  getQueryData.mockReset()
  ensureQueryData.mockReset()
  reportInternalError.mockClear()
})

describe('applyLocale', () => {
  it('applies a cached bundle with no await in between', async () => {
    getQueryData.mockReturnValue({ common: { ok: 'Fine' } })

    await applyLocale('fr', ['en', 'fr'])

    expect(ensureQueryData).not.toHaveBeenCalled()
    expect(addResourceBundle).toHaveBeenCalledWith(
      'fr',
      'translation',
      { common: { ok: 'Fine' } },
      true,
      true,
    )
    expect(switches()).toEqual(['fr'])
  })

  it('falls back to English when the bundle cannot be read', async () => {
    getQueryData.mockReturnValue(undefined)
    ensureQueryData.mockRejectedValue(new Error('502'))

    await applyLocale('fr', ['en', 'fr'])

    expect(reportInternalError).toHaveBeenCalled()
    expect(switches()).toEqual(['en'])
  })

  // ── The two calls `AppShell` makes within one frame (#205 review) ─────────────────
  //
  // Its layout effect keys on the offered set, which answers `['en']` until `sy-atlas-config` lands.
  // So a `?locale=fr` page asks for English first and French second, both in flight, and the loser
  // is decided by which read the network answers last rather than which was asked for last.

  it('ignores a bundle that a newer request has already superseded', async () => {
    const english = deferred<unknown>()
    const french = deferred<unknown>()

    getQueryData.mockReturnValue(undefined)
    ensureQueryData.mockImplementation(({ queryKey }: { queryKey: [string, string] }) =>
      queryKey[1] === 'fr' ? french.promise : english.promise,
    )

    // The first effect pass: the offered set is still the `['en']` floor, so `fr` narrows to
    // English. The second pass has the real set and resolves to French.
    const first = applyLocale('fr', ['en'])
    const second = applyLocale('fr', ['en', 'fr'])

    french.resolve({ common: { ok: 'Bien' } })
    english.resolve({ common: { ok: 'Fine' } })

    await Promise.all([first, second])

    expect(switches()).toEqual(['fr'])
  })

  it('does not drop a superseded request back to English when its read fails', async () => {
    const english = deferred<unknown>()
    const french = deferred<unknown>()

    getQueryData.mockReturnValue(undefined)
    ensureQueryData.mockImplementation(({ queryKey }: { queryKey: [string, string] }) =>
      queryKey[1] === 'fr' ? french.promise : english.promise,
    )

    const first = applyLocale('fr', ['en'])
    const second = applyLocale('fr', ['en', 'fr'])

    french.resolve({ common: { ok: 'Bien' } })
    english.reject(new Error('502'))

    await Promise.all([first, second])

    // Still reported — a failed read is worth knowing about whoever asked for it — but the
    // English fallback belongs to the request that is still current, and this one is not.
    expect(reportInternalError).toHaveBeenCalled()
    expect(switches()).toEqual(['fr'])
  })
})

// ── What the boot warm-up should fetch (#205 review) ────────────────────────────────
//
// The property under test is AGREEMENT: the key `warmTranslations` fills must be the key
// `applyLocale` reads a beat later. Every case picks values that differ, so an implementation
// returning one of its inputs fails rather than passing by coincidence.

describe('bootLocale', () => {
  it('takes `?locale=` verbatim, over the browser', () => {
    // Written out of the offered set, so it already names a published locale — and
    // `preferredLocale` prefers an exact match to a base tag.
    detected.language = 'ru'

    expect(bootLocale('?locale=pt-BR')).toBe('pt-BR')
  })

  it("takes `?locale=` verbatim only where the script's list names it", () => {
    detected.language = 'ru'

    expect(bootLocale('?locale=pt-BR', 'de,pt-BR')).toBe('pt-BR')
    // A host that lists its languages has ruled the others out.
    expect(bootLocale('?locale=pt-BR', 'de')).toBe('de')
  })

  it("opens a list in the host page's <html lang> where it is listed, else the first", () => {
    detected.language = 'ru'
    // A host page's `<html lang>`, which `hostHtmlLangDetector` reads (this lane has no DOM).
    vi.stubGlobal('document', {
      documentElement: { classList: { contains: () => false }, getAttribute: () => 'fr-FR' },
    })

    try {
      expect(bootLocale('', 'en,fr')).toBe('fr')
      expect(bootLocale('', 'de,en')).toBe('de')
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('reads a framed list off the page, where the frame URL is both', () => {
    detected.language = 'ru'

    expect(bootLocale('?locale=en,fr', 'en,fr')).toBe('en')
  })

  it("falls through an empty `?locale=` to the script's locale=", () => {
    detected.language = 'ru'

    expect(bootLocale('?locale=%20&q=paris', 'de')).toBe('de')
  })

  it("base-tags the script's locale=, which no detector reads", () => {
    detected.language = 'ru'

    expect(bootLocale('?q=paris', 'de-DE')).toBe('de')
  })

  it('base-tags the browser tag when nothing else asks', () => {
    detected.language = 'en-US'

    expect(bootLocale('')).toBe('en')
  })

  it('warms the key applyLocale reads, in the two cases the raw tag missed', () => {
    // The whole point: a warm-up that disagrees with the effect pays for a request nobody
    // reads. Both of these resolved to `en-US` before, and neither is what gets applied.
    const offered = ['en', 'de', 'fr']

    detected.language = 'en-US'

    // A host passing `locale=fr` on the loader script. The parameter is in no detector.
    expect(bootLocale('', 'fr')).toBe(preferredLocale('fr', offered))

    // A browser reporting a regional tag, which `preferredLocale` narrows to its base.
    expect(bootLocale('')).toBe(preferredLocale(detected.language, offered))
  })
})

describe('requestedLocale', () => {
  // i18next's own detected tag, which this function reads for itself. A language none of the
  // cases offers, so an answer that is merely the detector's shows up as one.
  beforeEach(() => {
    detected.language = 'ru'
  })

  const ask = (over: Partial<Parameters<typeof requestedLocale>[0]>) =>
    requestedLocale({
      hostLocale: undefined,
      search: '',
      offered: ['en', 'fr', 'de'],
      picked: null,
      htmlLang: undefined,
      ...over,
    })

  it('keeps the chain without a host locale: a published ?locale=, then detection', () => {
    expect(ask({ search: '?locale=de' })).toBe('de')
    expect(ask({ search: '?locale=zz' })).toBe('ru')
  })

  it('reads a page ?locale= by its base and in any case, as preferredLocale does', () => {
    expect(ask({ search: '?locale=de-DE' })).toBe('de')
    expect(ask({ search: '?locale=FR' })).toBe('fr')
    expect(ask({ search: '?locale=%20' })).toBe('ru')
  })

  it("opens a list in the page's <html lang> where listed, else the first listed", () => {
    expect(ask({ hostLocale: 'en,fr', htmlLang: 'fr' })).toBe('fr')
    expect(ask({ hostLocale: 'de,en', htmlLang: 'nl' })).toBe('de')
  })

  it('falls from an unlisted page ?locale= to the <html lang>, matched by base tag', () => {
    expect(ask({ hostLocale: 'de,fr,en', search: '?locale=nl', htmlLang: 'fr-FR' })).toBe('fr')
    expect(ask({ hostLocale: 'de,fr,en', search: '?locale=nl', htmlLang: 'it' })).toBe('de')
  })

  it('lets a page ?locale= win only where the list names it, a single locale included', () => {
    expect(ask({ hostLocale: 'en,fr', search: '?locale=fr', htmlLang: 'en' })).toBe('fr')
    expect(ask({ hostLocale: 'fr', search: '?locale=de' })).toBe('fr')
  })

  it("puts a visitor's pick first, but only a listed one", () => {
    expect(ask({ hostLocale: 'en,fr', htmlLang: 'en', picked: 'fr' })).toBe('fr')
    expect(ask({ hostLocale: 'en,fr', htmlLang: 'en', picked: 'de' })).toBe('en')
  })

  it('skips a listed language nobody published, and asks for the first before the set lands', () => {
    expect(ask({ hostLocale: 'nl,de', htmlLang: 'nl' })).toBe('de')
    expect(ask({ hostLocale: 'fr,de', offered: ['en'] })).toBe('fr')
  })
})
