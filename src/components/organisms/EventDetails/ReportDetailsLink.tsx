import { useTranslation } from 'react-i18next'
import { Flag } from 'lucide-react'

import { controlSurface } from '@/components/atoms/Button'
import { Link } from '@/components/atoms/Link'
import { correctionPath } from '@/lib/shape'

// The way into a correction is a route, so it is a `Link` drawn as a link-variant Button, which
// renders a plain anchor that would leave the widget's routing.
const reportSkin = controlSurface({ color: 'primary', variant: 'link' })

/**
 * "Report incorrect class details": the class page's one way into the correction flow (#147). A
 * leaf file, so `EventView` can draw it without pulling the lazy panel's chunk.
 */
export function ReportDetailsLink({ basePath }: { basePath: string }) {
  const { t } = useTranslation()

  return (
    <Link className={reportSkin} href={correctionPath(basePath)}>
      <Flag aria-hidden size={16} />
      {t('event.display.report_details')}
    </Link>
  )
}
