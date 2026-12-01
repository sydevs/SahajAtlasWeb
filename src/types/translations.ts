import { z } from 'zod'

/**
 * This is one locale's UI copy, as `sy-atlas-translations` serves it.
 *
 * The schema is deliberately LIGHT: a tree of strings, any depth, no key list. The key list is a
 * contract already stated twice — by the CMS, which rejects an unknown key on write, and by
 * `config/translations/schema.json`, which types every `t()` call site. Restating it here as a
 * third copy would mean a key the declaration adds could not reach a running widget until this
 * file was edited too.
 *
 * What it DOES enforce is the shape i18next needs. A number, a null, or an object where a
 * string belongs would render as `[object Object]` or crash interpolation, and this turns that
 * into a boundary failure with a named cause instead.
 */
export type TranslationTree = { [key: string]: string | TranslationTree }

export const TranslationBundleSchema: z.ZodType<TranslationTree> = z.lazy(() =>
  z.record(z.string(), z.union([z.string(), TranslationBundleSchema])),
)

/** These never reach i18next: Payload's own document metadata. */
export const TRANSLATION_METADATA_KEYS = ['id', '_status', 'createdAt', 'updatedAt'] as const
