import type { AtlasConfig, ReportForm } from '@/types'

import { useQuery, useSuspenseQuery } from '@tanstack/react-query'

import { reportFormQuery, reportFormSuspenseQuery } from '@/config/api'
import { atlasConfigQuery } from '@/config/api/fetch'
import { useLocale } from '@/hooks/use-locale'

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
 * be the second thing to fail. `useReportFormDocument` then resolves it from cache.
 */
export const useReportForm = (): { formId: number | null; enabled: boolean } => {
  const { locale } = useLocale()
  const { data: config } = useQuery(atlasConfigQuery())
  const formId = formIdFrom(config)

  useQuery(reportFormQuery(formId, locale))

  return { formId, enabled: formId !== null }
}

/**
 * The authored form itself, for a caller inside a Suspense boundary.
 *
 * The id comes from `useReportForm` rather than from another config read, because a suspending
 * read cannot be switched off: `null` has to be ruled out by the caller's own gate, not inside the
 * hook. A failed read throws here instead of resolving `undefined`, so the boundary decides what
 * the viewer sees — no component tells "not here yet" apart from "could not be read" by hand.
 */
export const useReportFormDocument = (id: number): ReportForm => {
  const { locale } = useLocale()

  return useSuspenseQuery(reportFormSuspenseQuery(id, locale)).data
}
