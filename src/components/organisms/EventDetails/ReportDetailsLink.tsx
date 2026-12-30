import { useTranslation } from 'react-i18next'
import { Flag } from 'lucide-react'

import { Link } from '@/components/atoms/Link'
import { correctionPath } from '@/lib/shape'

/**
 * "Report incorrect class details": the class page's one way into the correction flow (#147). A
 * leaf file, so `EventView` can draw it without pulling the lazy panel's chunk.
 */
export function ReportDetailsLink({ basePath }: { basePath: string }) {
  const { t } = useTranslation()

  return (
    <Link color="primary" href={correctionPath(basePath)} variant="link">
      <Flag aria-hidden size={16} />
      {t('correction.chrome.title')}
    </Link>
  )
}
