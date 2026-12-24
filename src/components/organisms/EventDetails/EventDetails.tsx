import type { EventDisplayStrings } from '@/hooks/use-event-display'

import { type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import clsx from 'clsx'

import { EventRegisterBar } from './EventRegister'
import { EventShareAndReport } from './EventShareAndReport'
import { sanitizeDescription } from './sanitize'

import { Alert } from '@/components/atoms/Alert'
import { EventActions } from '@/components/molecules/EventActions'
import { InlineAside, useInlineAside } from '@/hooks/use-inline-aside'
import { EventChips } from '@/components/molecules/EventChips'
import { ImageGallery } from '@/components/molecules/ImageGallery'
import { EventFacts } from '@/components/molecules/EventFacts'
import { QrPoster } from '@/components/molecules/QrPoster'
import { useShareUrl } from '@/hooks/use-share-url'
import { isUnverified, lexicalToHtml } from '@/lib/shape'
import { Event } from '@/types'

/**
 * Every surface in this folder takes the same three values: the event, the
 * route that reached it, and its resolved display strings. This type declares
 * them once, here. EventDetails, EventActions, and EventRegisterBar all render
 * from these. Callers always pass them together. This way, a change to the
 * contract cannot land on only two of the three.
 */
export type EventSurfaceProps = {
  /** The class to show, as its full record. */
  event: Event
  /** The class's current route, under which the register drawer opens. */
  basePath: string
  /** The view's one `useEventDisplay(event)`, shared by every surface on the page (#505). */
  strings: EventDisplayStrings
}

export type EventDetailsProps = EventSurfaceProps & {
  /** Whether Register sits in the action row, or is left to the phone sheet's footer (#320). */
  registerInline?: boolean
  /**
   * Content between the facts and the action row (#164).
   * ⚠ Where the phone sheet pins Register to its footer, this still renders here, above that bar
   * in reading order.
   */
  children?: ReactNode
}

/**
 * The class page's body: chips, facts (plain text), secondary actions, Register and its
 * microcopy, About, images, then the closed QR code row. The title is a separate component
 * (`EventHeader`), which renders outside the scrolling drawer body so it stays pinned. Where the
 * phone sheet pins Register to its foot, set `registerInline` off and render `EventRegisterBar`
 * there. Beside the inline map, Register and the actions go under the map whatever it says.
 */
export function EventDetails({
  event,
  basePath,
  strings,
  registerInline = true,
  children,
}: EventDetailsProps) {
  const { t } = useTranslation()

  const descriptionHtml = lexicalToHtml(event.description)

  // The poster code is the class's own link, so a class with nothing to share has no row (#115).
  const shareUrl = useShareUrl(event.webUrl, event.path)
  // Inline beside a map, Register and the actions sit under the map, in reach while the visitor
  // reads the rest of the page.
  const aside = useInlineAside() !== null
  // There, with a page's width to read across, the facts and the description take the larger,
  // detailed treatment.
  const detailed = aside
  const prose = clsx(
    'normal-nums',
    // ⚠ `text-lg` is a title size and carries a 600 weight; prose takes it back to 400.
    detailed ? 'gap-3 text-lg leading-normal font-normal' : 'gap-2 text-sm leading-snug',
  )
  // Beside the map the page has room for the share targets themselves, so Share leaves the
  // action row for them, and the way to report details that are wrong follows.
  const actions = (
    <>
      <EventActions event={event} share={false} strings={strings} />
      <EventRegisterBar basePath={basePath} event={event} strings={strings} />
      <EventShareAndReport basePath={basePath} label={event.title} url={shareUrl} />
    </>
  )

  return (
    // No room at its foot but beside the inline map: elsewhere EventView's report row follows
    // flush under the poster code's, as one list, and keeps the panel's end room itself.
    <div className={clsx('flex flex-col px-gutter', detailed ? 'gap-6 pb-10' : 'gap-4 pt-2')}>
      {/* The triage chips open the body. They do not sit under the title in the
          pinned header. */}
      <EventChips languages={event.languages} strings={strings} />

      {/* The facts keep extra room above the actions; detailed, a rule closes them off. */}
      <EventFacts
        className={detailed ? 'border-b border-divider pb-8' : 'mb-2'}
        detailed={detailed}
        strings={strings}
      />

      {children}

      {/* Above the actions and Register, not at the top of a panel that scrolls. RegistrationView
          repeats it, since that route is reachable without passing here. Badging via the
          chips above would mark the list card, the surface this leaves alone. */}
      {isUnverified(event) && (
        <Alert
          color="contrast"
          description={t('event.display.unverified_note')}
          size="sm"
          title={t('event.display.unverified_title')}
        />
      )}

      {aside ? (
        <InlineAside>{actions}</InlineAside>
      ) : (
        <>
          <EventActions event={event} strings={strings} />
          {registerInline && (
            <EventRegisterBar basePath={basePath} event={event} strings={strings} />
          )}
        </>
      )}

      {/* About — host-authored prose always sits below the facts and actions. A class whose
          organisers wrote none is described in general terms, in the reader's language. */}
      <div className="flex flex-col gap-2">
        <h2 className={detailed ? 'text-xl font-semibold' : 'text-base font-semibold'}>
          {t('event.display.about')}
        </h2>
        {/* The title above is the auto-title, in this language; the description is the original. */}
        {event.translationFallback && (
          <p className={clsx('text-gray-11', prose)}>{t('event.display.not_offered')}</p>
        )}
        {descriptionHtml ? (
          <div
            dangerouslySetInnerHTML={{ __html: sanitizeDescription(descriptionHtml) }}
            // `colored-links` carries the host-prose treatment, wrapping included.
            className={clsx('flex flex-col colored-links', prose)}
            lang={event.translationFallback ?? undefined}
          />
        ) : (
          <p className={prose}>{t('event.display.generic_description')}</p>
        )}
      </div>

      <ImageGallery images={event.images} />

      {/* For hosts printing posters, which most visitors never need, so it closes the page. */}
      {shareUrl && <QrPoster label={event.title} url={shareUrl} />}
    </div>
  )
}
