import type { EventDisplayStrings } from '@/hooks/use-event-display'

import { type ReactNode, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import clsx from 'clsx'

import { EventRegisterBar } from './EventRegister'
import { sanitizeDescription } from './sanitize'

import { Alert } from '@/components/atoms/Alert'
import { EventActions } from '@/components/molecules/EventActions'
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
  event: Event
  /** The event's current route. The register drawer opens at `${basePath}/register`. */
  basePath: string
  /** The view's one `useEventDisplay(event)`, shared by every surface on the page (#505). */
  strings: EventDisplayStrings
}

export type EventDetailsProps = EventSurfaceProps & {
  /** Render Register inline, below the action row. The mobile map sheet passes
   *  false and pins Register in the sticky drawer footer instead (#320). The
   *  action row stays in the panel either way. */
  registerInline?: boolean
  /**
   * This slot renders below the facts, inside the panel's own flow, above the
   * unverified caveat, the action row and Register.
   *
   * This uses a slot, not a prop, because each caller decides what goes here.
   * It is a view's job, not this component's job. The alternative was a second
   * boolean beside `registerInline` for every new addition. EventView passes
   * the post-event feedback acknowledgement (#164).
   *
   * ⚠ Register is sometimes not inline. Then the mobile map sheet pins it in
   * the sticky footer instead. This slot still renders here,
   * after the facts and above everything that follows. This position keeps it
   * above the sticky bar in reading order too.
   */
  children?: ReactNode
  /**
   * Content at the end of a section's heading line. Given this slot, About renders even while
   * empty, so a listing still being built shows where its description goes (#147).
   */
  sectionTrailing?: (section: EventDetailsSection) => ReactNode
  /**
   * Replaces what a published class offers below the facts — the unverified caveat, the action
   * row and Register — for a listing nobody can act on yet (#147). It also drops the poster code,
   * which would point at a page that does not exist yet.
   */
  actions?: ReactNode
  /**
   * A row follows the panel, flush under the poster code's as one list (the class page's report
   * row), so the panel keeps no room of its own at its foot.
   */
  continued?: boolean
}

/** A section of the panel a caller can put something at the end of. */
export type EventDetailsSection = 'details' | 'when' | 'where' | 'about'

/**
 * This is the event panel body: chips, facts (plain text), secondary actions,
 * Register and its microcopy, About, images,
 * then the closed QR code row. The title is a separate component (EventHeader). It renders outside
 * the scrolling drawer body, so it stays pinned. The triage chips lead the body.
 */
export function EventDetails({
  event,
  basePath,
  strings,
  registerInline = true,
  children,
  sectionTrailing,
  actions,
  continued,
}: EventDetailsProps) {
  const { t } = useTranslation()

  // Memoized: the add-a-class listing re-renders this on every keystroke of its draft.
  const descriptionHtml = useMemo(() => {
    const html = lexicalToHtml(event.description)

    return html && sanitizeDescription(html)
  }, [event.description])
  const detailsTrailing = sectionTrailing?.('details')

  // The poster code is the class's own link, so a class with nothing to share has no row (#115).
  const shareUrl = useShareUrl(event.webUrl, event.path)

  return (
    <div className={clsx('flex flex-col gap-4 px-gutter pt-2', !continued && 'pb-10')}>
      {/* The triage chips open the body. They do not sit under the title in the
          pinned header. */}
      {detailsTrailing ? (
        <div className="flex items-center justify-between gap-2">
          <EventChips languages={event.languages} strings={strings} />
          {detailsTrailing}
        </div>
      ) : (
        <EventChips languages={event.languages} strings={strings} />
      )}

      {/* The facts keep extra room above the actions. */}
      <EventFacts
        className="mb-2"
        strings={strings}
        trailing={
          sectionTrailing && { when: sectionTrailing('when'), where: sectionTrailing('where') }
        }
      />

      {children}

      {actions ?? (
        <PublishedActions
          basePath={basePath}
          event={event}
          registerInline={registerInline}
          strings={strings}
        />
      )}

      {/* About — host-authored prose always sits below the facts and actions. */}
      {(descriptionHtml || sectionTrailing) && (
        <DetailsSection title={t('event.display.about')} trailing={sectionTrailing?.('about')}>
          {descriptionHtml && (
            <div
              dangerouslySetInnerHTML={{ __html: descriptionHtml }}
              // `colored-links` carries the host-prose treatment, wrapping included.
              className="flex flex-col gap-2 text-sm leading-snug colored-links normal-nums"
            />
          )}
        </DetailsSection>
      )}

      <ImageGallery images={event.images} />

      {/* For hosts printing posters, which most visitors never need, so it closes the page. */}
      {shareUrl && !actions && <QrPoster label={event.title} url={shareUrl} />}
    </div>
  )
}

/** What a published class offers: the unverified caveat, the action row, and Register. */
function PublishedActions({
  event,
  basePath,
  strings,
  registerInline,
}: EventSurfaceProps & { registerInline: boolean }) {
  const { t } = useTranslation()

  return (
    <>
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

      <EventActions event={event} strings={strings} />
      {registerInline && <EventRegisterBar basePath={basePath} event={event} strings={strings} />}
    </>
  )
}

/** A titled section of the panel, with whatever a caller puts at the end of its heading. */
export function DetailsSection({
  title,
  trailing,
  children,
}: {
  title: string
  trailing?: ReactNode
  children?: ReactNode
}) {
  return (
    <div className="flex flex-col gap-2">
      {trailing ? (
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold">{title}</h2>
          {trailing}
        </div>
      ) : (
        <h2 className="text-base font-semibold">{title}</h2>
      )}
      {children}
    </div>
  )
}
