import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { KNOWN_LOCALES } from './a11y/a11y'
import embed, { DEFAULT_EMBED_CONFIG } from './embed'
import { applyLocale, pageLocale, requestedLocale, resolveLocale, startLocale } from './locale'
import { useLocalePick } from './store'

// The single writer's job is a SEQUENCE — fetch, write the resource, switch — so this suite drives
// two of them overlapping. Everything at the boundary is mocked: i18next, the shared QueryClient
// and the fetcher module.
const { changeLanguage, addResourceBundle, ensureQueryData, reportInternalError } = vi.hoisted(
  () => ({
    changeLanguage: vi.fn(async (_locale: string) => undefined),
    addResourceBundle: vi.fn(),
    ensureQueryData: vi.fn(),
    reportInternalError: vi.fn(),
  }),
)

vi.mock('./i18n', () => ({ default: { changeLanguage, addResourceBundle } }))
vi.mock('./query-client', () => ({ queryClient: { ensureQueryData } }))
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
  changeLanguage.mockClear()
  addResourceBundle.mockClear()
  ensureQueryData.mockReset()
  reportInternalError.mockClear()
})

describe('applyLocale', () => {
  it('moves to a language only once its copy is in', async () => {
    ensureQueryData.mockResolvedValue({ common: { ok: 'Fine' } })
    changeLanguage.mockImplementationOnce(async () => {
      expect(addResourceBundle).toHaveBeenCalledWith(
        'fr',
        'translation',
        { common: { ok: 'Fine' } },
        true,
        true,
      )

      return undefined
    })

    await applyLocale('fr')

    expect(switches()).toEqual(['fr'])
  })

  it('falls back to English when the bundle cannot be read', async () => {
    ensureQueryData.mockRejectedValue(new Error('502'))

    await applyLocale('fr')

    expect(reportInternalError).toHaveBeenCalled()
    expect(switches()).toEqual(['en'])
  })

  // ── Two calls in flight at once (#205 review) ─────────────────────────────────────
  //
  // A visitor picking twice inside one bundle's fetch leaves two reads out, and the loser would be
  // decided by which the network answers last rather than which was asked for last.

  it('ignores a bundle that a newer request has already superseded', async () => {
    const english = deferred<unknown>()
    const french = deferred<unknown>()

    ensureQueryData.mockImplementation(({ queryKey }: { queryKey: [string, string] }) =>
      queryKey[1] === 'fr' ? french.promise : english.promise,
    )

    const first = applyLocale('en')
    const second = applyLocale('fr')

    french.resolve({ common: { ok: 'Bien' } })
    english.resolve({ common: { ok: 'Fine' } })

    await Promise.all([first, second])

    expect(switches()).toEqual(['fr'])
  })

  it('does not drop a superseded request back to English when its read fails', async () => {
    const english = deferred<unknown>()
    const french = deferred<unknown>()

    ensureQueryData.mockImplementation(({ queryKey }: { queryKey: [string, string] }) =>
      queryKey[1] === 'fr' ? french.promise : english.promise,
    )

    const first = applyLocale('en')
    const second = applyLocale('fr')

    french.resolve({ common: { ok: 'Bien' } })
    english.reject(new Error('502'))

    await Promise.all([first, second])

    // Still reported — a failed read is worth knowing about whoever asked for it — but the
    // English fallback belongs to the request that is still current, and this one is not.
    expect(reportInternalError).toHaveBeenCalled()
    expect(switches()).toEqual(['fr'])
  })
})

describe('resolveLocale', () => {
  const ask = (over: Partial<Parameters<typeof resolveLocale>[0]>) =>
    resolveLocale({
      hostLocale: undefined,
      search: '',
      offered: ['en', 'fr', 'de'],
      picked: null,
      htmlLang: undefined,
      browserLang: 'fr',
      ...over,
    })

  it('keeps the chain without a host locale: ?locale=, the page’s own language, the browser', () => {
    expect(ask({ search: '?locale=de', htmlLang: 'en' })).toBe('de')
    expect(ask({ htmlLang: 'de' })).toBe('de')
    expect(ask({})).toBe('fr')
  })

  // `docs/embedding.md` promises it: a link naming a language nobody publishes is not English.
  it.each(['zz', 'cimode'])('ignores a ?locale=%s nobody publishes', (tag) => {
    expect(ask({ search: `?locale=${tag}`, htmlLang: 'de' })).toBe('de')
    expect(ask({ search: `?locale=${tag}` })).toBe('fr')
  })

  it('reads a page ?locale= by its base and in any case, as preferredLocale does', () => {
    expect(ask({ search: '?locale=de-DE' })).toBe('de')
    expect(ask({ search: '?locale=FR' })).toBe('fr')
    expect(ask({ search: '?locale=%20' })).toBe('fr')
    expect(ask({ browserLang: 'ru' })).toBe('en')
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

  it('skips a listed language nobody published, and is English where none is', () => {
    expect(ask({ hostLocale: 'nl,de', htmlLang: 'nl' })).toBe('de')
    expect(ask({ hostLocale: 'fr,de', offered: ['en'] })).toBe('en')
  })

  // The answer before the published locales land must be the one after it, or every read runs
  // twice (#740). Only a language SahajCloud defines and has not published may differ.
  it.each(['de', 'de-DE', 'DE', 'pt', 'pt-br', 'zz', 'cimode', 'en,fr'])(
    'answers ?locale=%s alike before and after the published locales land',
    (tag) => {
      const search = `?locale=${tag}`
      const offered = ['en', 'fr', 'de', 'pt-BR']

      expect(ask({ search, offered: KNOWN_LOCALES })).toBe(ask({ search, offered }))
    },
  )

  it('opens in a language SahajCloud defines, and leaves it where nobody published it', () => {
    expect(ask({ htmlLang: 'ro', offered: KNOWN_LOCALES })).toBe('ro')
    expect(ask({ htmlLang: 'ro' })).toBe('en')
  })
})

describe('startLocale and requestedLocale', () => {
  beforeEach(() => {
    vi.stubGlobal('window', { location: { search: '' } })
    vi.stubGlobal('navigator', { languages: ['ru-RU', 'en'], language: 'ru-RU' })
  })

  afterEach(() => {
    embed.config = DEFAULT_EMBED_CONFIG
    useLocalePick.setState({ picked: null })
    vi.unstubAllGlobals()
  })

  it("names the script's locale before anything is fetched", () => {
    embed.config = { ...DEFAULT_EMBED_CONFIG, locale: 'de-DE' }

    startLocale()

    expect(switches()).toEqual(['de'])
    expect(ensureQueryData).not.toHaveBeenCalled()
  })

  // A host that moves the element in its page unmounts and remounts the widget.
  it("names a visitor's pick again when the element is mounted again", () => {
    embed.config = { ...DEFAULT_EMBED_CONFIG, locale: 'de,fr' }
    useLocalePick.setState({ picked: 'fr' })

    startLocale()

    expect(switches()).toEqual(['fr'])
  })

  it("is the browser's first language where the page names none", () => {
    startLocale()

    expect(switches()).toEqual(['ru'])
  })

  // An operator's new language needs no release of this repo (#198).
  it('takes up a published language this build has never heard of', () => {
    vi.stubGlobal('navigator', { languages: ['sv-SE'] })

    expect(requestedLocale(null, null)).toBe('en')
    expect(requestedLocale(['en', 'sv'], null)).toBe('sv')
  })

  // An older webview has `navigator` but no `languages`.
  it('reads the one language an older webview names', () => {
    vi.stubGlobal('navigator', { language: 'de-DE' })

    expect(requestedLocale(null, null)).toBe('de')
  })
})

describe('pageLocale', () => {
  const own = (hostLocale: string | undefined, htmlLang: string | undefined) =>
    pageLocale({ hostLocale, offered: ['en', 'fr', 'de'], htmlLang })

  // No `search` and no pick to read: a visitor's `?locale=` or choice cannot move it.
  it("is the list's choice: the <html lang> where listed, else the first published", () => {
    expect(own('en,fr', 'fr-FR')).toBe('fr')
    expect(own('nl,de,fr', 'it')).toBe('de')
  })

  it('is the <html lang> without a list, and English where it offers nothing', () => {
    expect(own(undefined, 'de-AT')).toBe('de')
    expect(own(undefined, 'it')).toBe('en')
    expect(own(undefined, undefined)).toBe('en')
  })
})
