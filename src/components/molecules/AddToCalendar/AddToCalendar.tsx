import { useTranslation } from 'react-i18next'
import { CalendarPlus, ChevronDown } from 'lucide-react'

import { Button } from '@/components/atoms/Button'
import { Link } from '@/components/atoms/Link'
import { Menu } from '@/components/atoms/Menu'
import {
  type IcsEventInput,
  buildEventIcs,
  buildFeedSubscribeUrl,
  buildGoogleCalendarUrl,
  buildOutlookCalendarUrl,
  buildYahooCalendarUrl,
  icsFileName,
} from '@/lib/ics'
import { saveBlob } from '@/lib/download'
import { nativeHost } from '@/config/native-host'

export type AddToCalendarProps = {
  /** Everything the export needs. The caller builds it from the FULL event doc.
   *  The trimmed feed carries no exclusions or untilDate (see `lib/ics.ts`). */
  event: IcsEventInput
}

/**
 * One link-out row. Brand names stay untranslated, and are unique, so they double as keys.
 *
 * `opensPage` is false only for the `webcal:` handoff, which the operating system takes:
 * `target="_blank"` would open a tab with nothing to show, and a sandboxed host page would
 * have to grant `allow-popups` for that nothing. The app's other protocol-handler hrefs
 * (`tel:`, `mailto:`) carry no target either.
 */
export type CalendarLinkTarget = { label: string; href: string; opensPage: boolean }

/**
 * The link-out providers, in menu order. `lib/ics.ts`'s header owns which rows subscribe:
 * a subscribing row keeps itself current as the class changes, and the rest carry the one
 * session the viewer registered for.
 *
 * ⚠ **A missing feed address removes two rows and demotes two others.** Apple and Google are
 * dropped, since a subscribe row with nothing to subscribe to is inert. The Outlook rows fall
 * back to a single-session compose link instead, because they compose their own URL from the
 * schedule and work regardless — dropping them would retire working rows for nothing.
 *
 * No row says in words whether it subscribes. The two strings for that were CMS copy, and
 * sydevs/SahajCloud#1134 dropped the keys rather than ship them, so adding a sub-label here
 * starts by filing the copy on SahajCloud.
 */
export function calendarLinkTargets(event: IcsEventInput): CalendarLinkTarget[] {
  const feed = buildFeedSubscribeUrl(event)
  const google = buildGoogleCalendarUrl(event)

  return [
    ...(feed ? [{ label: 'Apple Calendar', href: feed, opensPage: false }] : []),
    ...(google ? [{ label: 'Google Calendar', href: google, opensPage: true }] : []),
    { label: 'Outlook.com', href: buildOutlookCalendarUrl(event, 'live'), opensPage: true },
    { label: 'Office 365', href: buildOutlookCalendarUrl(event, 'office'), opensPage: true },
    { label: 'Yahoo', href: buildYahooCalendarUrl(event), opensPage: true },
  ]
}

function downloadEventIcs(event: IcsEventInput) {
  saveBlob(
    new Blob([buildEventIcs(event)], { type: 'text/calendar;charset=utf-8' }),
    icsFileName(event.title),
  )
}

/**
 * "Add to calendar" on the registration confirmation (issue #105): one button opening a
 * menu of calendar services, instead of a row of five brand buttons.
 *
 * The link-outs render as anchors (through `Link`), so middle-click and long-press
 * behave as the viewer expects. The `.ics` row is a button, because it synthesises a file,
 * and it is **last**: it is no longer the Apple path — Apple subscribes to the class's feed
 * now (#368) — but the escape hatch for every other client (Thunderbird, Proton, desktop
 * Outlook), so its row says plainly that it downloads a file.
 *
 * ⚠ **A native app's WebView gets no `.ics` row** (`config/native-host.ts`): a WebView cannot save
 * a blob download, so the row would do nothing. Every link-out row opens outside the app and works.
 *
 * The `Menu` atom for real menu semantics: roving focus, typeahead, and
 * Escape. `rows="stacked"` is the skin for a label over a sub-label.
 */
export function AddToCalendar({ event }: AddToCalendarProps) {
  const { t } = useTranslation()
  const savesFiles = nativeHost() === undefined

  return (
    <Menu rows="stacked">
      <Menu.Trigger asChild>
        <Button className="w-full" color="secondary" variant="flat">
          <CalendarPlus size={16} />
          {t('event.actions.add_calendar')}
          <ChevronDown size={16} />
        </Button>
      </Menu.Trigger>

      <Menu.Content align="start">
        {calendarLinkTargets(event).map(({ href, label, opensPage }) => (
          <Menu.Item key={label} asChild>
            <Link href={href} target={opensPage ? '_blank' : undefined}>
              {label}
            </Link>
          </Menu.Item>
        ))}

        {savesFiles && (
          <Menu.Item onSelect={() => downloadEventIcs(event)}>
            <span>{t('event.actions.download_ics')}</span>
          </Menu.Item>
        )}
      </Menu.Content>
    </Menu>
  )
}
