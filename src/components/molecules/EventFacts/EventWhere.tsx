import type { ReactNode } from 'react'
import type { DisplayableEvent } from '@/hooks/use-event-display'

import clsx from 'clsx'
import { Check, Copy, MapPin, Monitor } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Fact, fact } from './Fact'

import { useCopy } from '@/hooks/use-copy'
import { useEventDisplay } from '@/hooks/use-event-display'

export type EventWhereProps = {
  /** The class whose place the fact reads. */
  event: DisplayableEvent
  /** The region whose page lists the class, left out of a compact line with those above it. */
  listedUnder?: number
  /** Distance from the searched place, faded under the address. Compact only. */
  distance?: ReactNode
  /** Draws the list card's small line of text instead of the class page's fact. */
  compact?: boolean
  /** The roomier look for a page-wide column. Not with `compact`. */
  wide?: boolean
  /** Leaves out the faded second line, above a form that asks for the date. */
  plain?: boolean
}

/**
 * The location fact: the address, or "Online • Hosted from …" with the host's own clock faded
 * below. The class page's carries the room, the building and a copyable full address; a card's
 * is triage (#316), and its faded line is the distance. It draws nothing for an ended class.
 */
export function EventWhere({
  event,
  listedUnder,
  distance,
  compact = false,
  wide = false,
  plain = false,
}: EventWhereProps) {
  const { t } = useTranslation()
  const strings = useEventDisplay(event, listedUnder)
  const { display, pageAddress, whereSubtext } = strings
  const line = strings.surfaces[compact ? 'card' : 'page'].where

  if (!line || display.status === 'ended') return null

  const where = compact ? null : pageAddress
  const faded = fact({ compact, wide }).subtext()
  const otherwise = display.online ? (whereSubtext ?? undefined) : (distance ?? undefined)
  const fallback = { subtext: plain ? undefined : otherwise }
  const shared = {
    compact,
    wide,
    icon: display.online ? Monitor : MapPin,
    label: t('event.display.fact_place'),
  }

  if (!where)
    return (
      <Fact {...shared} {...fallback}>
        {line}
      </Fact>
    )

  if (where.named) {
    // The building and the room lead; the whole address fades under them, and copies. Only these
    // two are translatable copy, so the faded address below carries no `lang`: its town is
    // localised and its country is named in the language read.
    return (
      <Fact
        {...shared}
        stacked={where.named.length > 1}
        subtext={<CopyAddress shown={line} value={line} />}
      >
        {where.named.map((named, index) => (
          <div key={index} lang={where.lang}>
            {named}
          </div>
        ))}
      </Fact>
    )
  }

  // The street leads and the rest of the address fades under it. One button holds both, so a
  // refused copy selects the whole address for copying by hand.
  return (
    <Fact {...shared} stacked={Boolean(where.rest)}>
      <CopyAddress
        fadedClassName={faded}
        lead={where.rest ? where.street : undefined}
        shown={where.rest || where.street}
        value={line}
      />
    </Fact>
  )
}

/** The class page's street address, which copies itself when tapped. The Directions menu beside it
 *  opens a handful of maps apps from the stored point (`lib/maps/providers.ts`), so the clipboard
 *  is the route to any other, or to a message. */
function CopyAddress({
  shown,
  value,
  lead,
  fadedClassName,
}: {
  /** The address as the page shows it, which the copy icon follows. */
  shown: string
  /** The whole address, which the button copies. */
  value: string
  /** A first line above `shown`, which then fades. */
  lead?: string
  fadedClassName?: string
}) {
  const { t } = useTranslation()
  const { copied, copy } = useCopy(2000)

  const status = copied ? t('common.chrome.copied') : ''

  return (
    <>
      <button
        data-vaul-no-drag
        aria-label={`${t('event.a11y.copy_address')}: ${value}`}
        className="touch-target relative rounded-lg text-start focus-ring select-text"
        type="button"
        // A refused copy selects the address, ready to copy by hand: the icon is `aria-hidden` and
        // empty, so the button's children ARE the address.
        onClick={(event) => void copy(value, event.currentTarget)}
      >
        {/* The address stays laid out under "Copied", so a wrapped line keeps its height. Inline,
            so the icon follows its last word. */}
        <span className={copied ? 'invisible' : undefined}>
          {/* The comma is unseen, so the line break reads and copies by hand as the address does.
              The space after it is the only separator an accessible-name check sees between the
              two lines: with none, "St" and "Cambridge" read as one word no name can contain. */}
          {lead && (
            <span className="block">
              {lead}
              <span className="sr-only">,</span>{' '}
            </span>
          )}
          <span className={lead ? clsx('block', fadedClassName) : undefined}>
            {shown}
            <Copy aria-hidden className="ms-1.5 inline align-[-2px] text-gray-11" size={14} />
          </span>
        </span>
        {copied && (
          <span className="absolute inset-0 text-primary-11">
            <Check aria-hidden className="me-1.5 inline align-[-3px]" size={16} />
            {status}
          </span>
        )}
      </button>
      <span aria-live="polite" className="sr-only">
        {status}
      </span>
    </>
  )
}
