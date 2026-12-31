import type { AtlasConfig } from '@/types'

import { useQuery } from '@tanstack/react-query'

import { reportFormQuery } from '@/config/api'
import { atlasConfigQuery } from '@/config/api/fetch'
import { useServedLocale } from '@/hooks/use-served-locale'

/**
 * The id of the authored form behind "Report an issue", or `null` when this atlas has none, warmed
 * at boot (`api.warmConfig`) and kept for the session, so a later CMS failure does not evict it.
 * ⚠ **Unknown counts as none**: SahajCloud hides the report path on an empty field and refuses a
 * `contact` row naming no form, so an affordance on a config we could not read cannot succeed.
 */
const formIdFrom = (config: AtlasConfig | undefined): number | null =>
  config?.reportIssueForm ?? null

/**
 * Whether this atlas offers the report path at all.
 *
 * It gates every entry point (the fallbacks' `reportable` limit) and answers off the CONFIG alone.
 *
 * ⚠ **The read stays deliberately non-suspending, in both queries.** Its callers are error
 * fallbacks: a gate that suspended would blank the screen a viewer reached BECAUSE
 * something already failed, and one that threw would take that screen down with it. The form read
 * is mounted here rather than awaited, so it happens while the page is still healthy — the report
 * path is mostly reached FROM a failure, often the network, and a read fired at that moment would
 * be the second thing to fail. `ReportIssuePanel` then resolves it from cache.
 */
export const useReportForm = (): { formId: number | null; enabled: boolean } => {
  const locale = useServedLocale()
  const { data: config } = useQuery(atlasConfigQuery())
  const formId = formIdFrom(config)

  useQuery(reportFormQuery(formId, locale))

  return { formId, enabled: formId !== null }
}
