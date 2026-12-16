import 'i18next'

import type { MountedA11y } from '@/config/a11y/a11y'
import type { DeclaredTranslations } from '@/config/translations'

/**
 * This types every `t()` key against the key declaration (#198, #559), so `pnpm typecheck` rejects
 * a misspelling that would otherwise render as its own dotted name in front of a visitor.
 * ⚠ **The declaration is this repo's own** (`config/translations/schema.json`), so a key and the
 * `t()` that reads it land in one commit, held together by `config/translations.test.ts`.
 */
declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'translation'
    // The declaration carries the visible copy; the `a11y` groups are the spoken half
    // (`config/a11y/`), which SahajCloud declares none of.
    resources: { translation: DeclaredTranslations & MountedA11y }
    // Mirrors the runtime option in `config/i18n-options.ts`.
    returnEmptyString: true
    /**
     * i18next's default is `false`, and that default is an open door: `t()`'s loose overload
     * takes ANY string the moment a `defaultValue` rides beside it, so a misspelled key
     * type-checks and renders its own dotted name to a visitor — the failure this file exists
     * to stop. With this, `ParseKeys` constrains every overload.
     */
    strictKeyChecks: true
  }
}

/**
 * One key, as `t()` accepts it. A dynamic family — `filters.time.${period}`, a `messageKey` held
 * in a policy table — is a key the type system cannot narrow on its own, so those few sites name
 * this type rather than widening to `string` and losing the check everywhere else.
 */
export type TranslationKey = import('i18next').ParseKeys
