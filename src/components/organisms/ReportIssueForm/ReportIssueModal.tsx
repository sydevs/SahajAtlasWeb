import type { Client } from '@/types'

import { useQueryClient, useSuspenseQuery } from '@tanstack/react-query'
import { Suspense } from 'react'
import { ErrorBoundary } from 'react-error-boundary'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router'

import { ReportIssueForm } from './ReportIssueForm'

import { Alert } from '@/components/atoms/Alert'
import { Button } from '@/components/atoms/Button'
import { Modal, ModalBody, ModalContent, ModalFooter } from '@/components/atoms/Modal'
import { Spinner } from '@/components/atoms/Spinner'
import { clientQuery, reportFormSuspenseQuery } from '@/config/api'
import { useReportModal } from '@/config/store'
import { useServedLocale } from '@/hooks/use-served-locale'
import { useReportForm } from '@/hooks/use-report-form'
import { buildReportContext } from '@/lib/report'

export type ReportIssueModalProps = {
  /** The embed's key, which names the cached client record the report quotes. */
  apiKey?: string
}

/**
 * The "Report an issue" dialog, around `ReportIssueForm`. The app mounts one for the whole widget,
 * outside its own ErrorBoundary, so a failed screen can still open it through `useReportModal`
 * (issues #79, #216).
 */
export function ReportIssueModal({ apiKey }: ReportIssueModalProps) {
  const { t } = useTranslation()
  // Mounted for the widget's whole life, never on open: this modal is most often reached from a
  // failure, and a read fired then would be the second to fail.
  const { formId } = useReportForm()

  const open = useReportModal((state) => state.open)
  const error = useReportModal((state) => state.error)
  const closeReport = useReportModal((state) => state.closeReport)

  return (
    // Everything inside is built only while the modal is open. This host is mounted for the app's
    // whole life and calls useLocation(), so it re-renders on every navigation, filter change and
    // sort change. JSX children are ordinary evaluated arguments.
    <Modal open={open} onOpenChange={(next) => !next && closeReport()}>
      {open && (
        <ModalContent description={t('errors.report.description')} title={t('errors.report.title')}>
          {/* The two states a read can be in: the Suspense fallback covers "not here yet", the
              boundary "could not be read" — the affordance appears a round trip ahead of the form,
              and a false alarm in that window would be the worst guess on a screen reached BECAUSE
              something failed. Both sit INSIDE the chrome, so the dialog stays titled and dismissable. */}
          <ErrorBoundary fallbackRender={() => <ReportUnavailable onClose={closeReport} />}>
            <Suspense
              fallback={
                <ModalBody>
                  <div className="flex justify-center py-8">
                    <Spinner color="secondary" />
                  </div>
                </ModalBody>
              }
            >
              {/* No form, no send: the collection refuses a `contact` row that names none. Every
                  affordance is gated on the id, so this is unreachable rather than an empty
                  state. */}
              {formId === null ? (
                <ReportUnavailable onClose={closeReport} />
              ) : (
                <ReportIssuePanel
                  apiKey={apiKey}
                  error={error ?? undefined}
                  formId={formId}
                  onClose={closeReport}
                />
              )}
            </Suspense>
          </ErrorBoundary>
        </ModalContent>
      )}
    </Modal>
  )
}

type ReportIssuePanelProps = {
  apiKey?: string
  error?: string
  formId: number
  onClose: () => void
}

/**
 * The authored form, plus the context the viewer never types.
 *
 * It mounts only while the modal is open, so `buildReportContext` reads the browser globals once
 * per opening rather than on every navigation the host above re-renders through.
 */
function ReportIssuePanel({ apiKey, error, formId, onClose }: ReportIssuePanelProps) {
  const locale = useServedLocale()
  const location = useLocation()
  const queryClient = useQueryClient()
  const { data: form } = useSuspenseQuery(reportFormSuspenseQuery(formId, locale))

  return (
    <ReportIssueForm
      context={buildReportContext({
        path: location.pathname,
        locale,
        // Read from the query CACHE, never fetched: after a failed `clients/me` there is no
        // client, and the report goes out without that field rather than throwing a second time.
        client: queryClient.getQueryData<Client>(clientQuery(apiKey).queryKey)?.title,
        error,
      })}
      form={form}
      onClose={onClose}
    />
  )
}

/** Shown when the form could not be read, or when this atlas names none. */
function ReportUnavailable({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation()

  return (
    <>
      <ModalBody>
        <Alert color="danger" description={t('errors.page.generic')} role="alert" />
      </ModalBody>
      <ModalFooter>
        <Button color="primary" variant="flat" onClick={onClose}>
          {t('common.chrome.close')}
        </Button>
      </ModalFooter>
    </>
  )
}
