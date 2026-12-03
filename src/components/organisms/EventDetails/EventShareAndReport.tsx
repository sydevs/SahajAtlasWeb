import { ReportDetailsLink } from './ReportDetailsLink'

import { ShareRow } from '@/components/molecules/ShareContent'
import { useViewerCountry } from '@/hooks/use-viewer-country'

/**
 * Under a class's Register beside the inline map: its share targets themselves (`ShareRow`), with
 * room for them there, then the way to report details that are wrong.
 */
export function EventShareAndReport({
  basePath,
  label,
  url,
}: {
  basePath: string
  label: string
  url?: string
}) {
  const country = useViewerCountry()

  return (
    <>
      {url && (
        <div className="border-t border-divider pt-4">
          <ShareRow country={country} label={label} url={url} />
        </div>
      )}
      {/* A link sits on the line like text, so the rule keeps its own room above it. */}
      <div className="border-t border-divider pt-3">
        <ReportDetailsLink basePath={basePath} />
      </div>
    </>
  )
}
