import 'i18next'

import type { MountedA11y } from '@/config/a11y/a11y'
import type { DeclaredTranslations } from '@/config/translations'

/**
 * This types every `t()` key against the key declaration (#198, #559).
 *
 * A misspelled key used to be invisible until it rendered as its own dotted name in front of a
 * visitor. With this, `pnpm typecheck` rejects it — which is what makes a 193-key rename across
 * 33 files a mechanical change rather than a leap of faith.
 *
 * ⚠ **The declaration is this repo's own** (`config/translations/schema.json`), so a key and the
 * `t()` that reads it land in one commit. It used to be the English snapshot of SahajCloud's
 * catalogue, checked back against SahajCloud's generated types — which made every new key wait
 * for those types to come back round through `pnpm types:cms`, after a merge in another repo.
 * What replaces that check is `config/translations.test.ts`, which holds the declaration and the
 * call sites against each other in both directions.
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
