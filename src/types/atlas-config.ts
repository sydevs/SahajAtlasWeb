import type { SyAtlasConfig } from '@/types/payload/payload-types'
import type { PartialZodShape } from './zod-shape'

import { z } from 'zod'

/**
 * The atlas-wide operator configuration, `sy-atlas-config`.
 *
 * `availableLocales` is the set of languages an operator switched on, each proven PUBLISHED before
 * SahajCloud would save it (sydevs/SahajCloud#705), so detection may narrow against it verbatim.
 *
 * `reportIssueForm` names the `contact` form behind "Report an issue" (issue #216), read at
 * `depth: 0` so it is the bare id; an unset one hides the report path everywhere.
 *
 * Both fields are `nullish` on purpose: a row saved before a field existed, or one a `select`
 * trimmed, answers `undefined`. `use-available-locales.ts` turns anything unusable into `['en']`,
 * `use-report-form.ts` into "no report path".
 */
export const AtlasConfigSchema = z.object({
  availableLocales: z.array(z.string()).nullish(),
  reportIssueForm: z.number().nullish(),
} satisfies PartialZodShape<SyAtlasConfig>)

export type AtlasConfig = z.infer<typeof AtlasConfigSchema>
