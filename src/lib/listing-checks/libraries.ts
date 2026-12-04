// chrono-node and linkify-it, the libraries that widen what the checks see. They load beside the
// checks' own chunk the first time the flow opens (`loadListingChecks`), never before.

type Chrono = {
  parse: (text: string) => {
    text: string
    start: {
      isCertain: (component: 'hour' | 'minute' | 'weekday' | 'day') => boolean
      get: (component: 'hour' | 'minute') => number | null
    }
  }[]
}
type Linkify = { match: (text: string) => { schema: string; url: string }[] | null }

/** chrono's parser for the visitor's language, where it has one, and linkify. */
export type ScanLibraries = { chrono: Chrono | null; linkify: Linkify }

// chrono-node's languages, by the atlas locale's language. The atlas's bg, cs, el, fa, hu, hy,
// pl, ro and tr have none, and read by pattern alone, as every language does until it loads.
// ⚠ Through a module of our own per language, not `chrono-node/<code>`: Ladle's Vite 6 cannot
// resolve that package's `./*` export pattern, though the app's Vite 8 can.
const CHRONO: Record<string, () => Promise<{ chrono: Chrono }>> = {
  en: () => import('./chrono/en'),
  de: () => import('./chrono/de'),
  es: () => import('./chrono/es'),
  fr: () => import('./chrono/fr'),
  it: () => import('./chrono/it'),
  nl: () => import('./chrono/nl'),
  pt: () => import('./chrono/pt'),
  ru: () => import('./chrono/ru'),
  uk: () => import('./chrono/uk'),
}

/**
 * chrono-node for `locale`'s language — only that one: English's parser reads the German "am
 * Montag" as 3am, so a second language is a source of false catches — and linkify-it. About
 * 15–20 KB gzipped.
 */
export const loadScanLibraries = async (locale: string): Promise<ScanLibraries> => {
  const load = CHRONO[locale.split('-')[0]]
  const [{ LinkifyIt }, chrono] = await Promise.all([import('linkify-it'), load?.()])

  return {
    chrono: chrono?.chrono ?? null,
    linkify: new LinkifyIt({ fuzzyLink: true }) as unknown as Linkify,
  }
}
