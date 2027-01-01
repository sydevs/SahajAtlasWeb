// chrono-node and linkify-it, the libraries that widen what the checks see. They load beside the
// checks' own chunk the first time the flow opens (`loadListingChecks`), never before.

import { baseLanguage } from '@/lib/shape/locale'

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

// chrono-node's languages, by the atlas locale's language. Any other language
// reads by pattern alone, as every one does until its parser loads.
// ⚠ Through a module of our own per language, not `chrono-node/<code>`: a resolver that cannot
// read that package's `./*` export pattern would fail on it.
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
  const load = CHRONO[baseLanguage(locale)]
  const [{ LinkifyIt }, chrono] = await Promise.all([import('linkify-it'), load?.()])

  return {
    chrono: chrono?.chrono ?? null,
    linkify: new LinkifyIt({ fuzzyLink: true }) as unknown as Linkify,
  }
}
