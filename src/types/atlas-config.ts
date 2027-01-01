import type { Config, SyAtlasConfig } from '@/types/payload/payload-types'
import type { PartialZodShape } from './zod-shape'

import { z } from 'zod'

/** A tag SahajCloud defines. An operator publishes some of them (`availableLocales`). */
export type Locale = Config['locale']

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
 * trimmed, answers `undefined`. That leaves the widget English, or with no report path.
 */
export const AtlasConfigSchema = z.object({
  availableLocales: z.array(z.custom<Locale>((value) => typeof value === 'string')).nullish(),
  reportIssueForm: z.number().nullish(),
} satisfies PartialZodShape<SyAtlasConfig>)

export type AtlasConfig = z.infer<typeof AtlasConfigSchema>
