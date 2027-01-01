// The screen-reader strings: the one set of UI copy this repo owns.
//
// Every string a sighted viewer reads comes from SahajCloud's `sy-atlas-translations`. A string
// that is only ever spoken — an `aria-label`, an `sr-only` span, a live-region announcement —
// lives here instead, in `<locale>.json`, machine-translated by whoever adds it. Translators never
// see these, and adding one needs no SahajCloud change.
//
// Each file holds `<group>.<key>`, mounted at `<group>.a11y.<key>`, so `t('calendar.a11y.pick_date')`
// reads one exactly as it reads a SahajCloud string. The rule is the path: a key with an `a11y`
// segment comes from here, and SahajCloud declares none.
import type { Locale, TranslationTree } from '@/types'

import en from './en.json'

/** The English strings, mounted into the boot resource (`config/i18n-options.ts`). */
export const EN_A11Y = en

/** What the strings add to a bundle once mounted, for `i18next.d.ts`. */
export type MountedA11y = { [Group in keyof typeof en]: { a11y: (typeof en)[Group] } }

/** Mounts one locale's strings at `<group>.a11y`, keeping each group's SahajCloud keys. */
export function withA11y(bundle: TranslationTree, strings: TranslationTree): TranslationTree {
  const result: TranslationTree = { ...bundle }

  for (const [group, keys] of Object.entries(strings)) {
    const host = bundle[group]

    result[group] = { ...(typeof host === 'object' ? host : {}), a11y: keys }
  }

  return result
}

/**
 * ⚠ **Lazy, one chunk per locale.** The eager payload is budgeted (`pnpm size`), and a viewer
 * needs one language's strings, so only English ships in the entry. `en` and `context` are
 * excluded: the first is already eager, the second is for translators, not the bundle.
 */
const LOCALE_FILES = import.meta.glob<TranslationTree>(
  ['./*.json', '!./en.json', '!./context.json'],
  {
    import: 'default',
  },
)

/**
 * Every locale with strings of its own, which is every one SahajCloud defines but `en-AU`. It
 * stands in for the published locales until they are known, so a tag settles on its spelling
 * (`de-DE` → `de`, `pt` → `pt-BR`) before the first read.
 *
 * ⚠ **A stand-in, never a limit** (#198): once the published locales are known they alone decide
 * (`hooks/use-available-locales.ts`), so an operator's new language needs no release of this repo.
 */
export const KNOWN_LOCALES: readonly Locale[] = [
  'en',
  ...Object.keys(LOCALE_FILES).map((path) => path.replace(/^\.\/|\.json$/g, '') as Locale),
]

/**
 * One locale's strings. English — and any locale without a file — answers the English set, and a
 * key a file lacks falls back to it through i18next's `fallbackLng`.
 *
 * ⚠ **An exact filename is the whole lookup, with no base-tag narrowing.** `resolveLocale`
 * already resolved the tag before this is reached (`config/locale.ts`), and every locale
 * SahajCloud defines has a file (`a11y.test.ts`).
 */
export async function loadA11yStrings(locale: string): Promise<TranslationTree> {
  return LOCALE_FILES[`./${locale}.json`]?.() ?? EN_A11Y
}
