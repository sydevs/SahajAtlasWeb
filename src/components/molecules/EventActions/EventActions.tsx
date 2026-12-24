import type { EventDisplayStrings } from '@/hooks/use-event-display'

import { type ReactNode, useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Check, Copy, Globe, MessageCircle, Navigation, Phone, Share } from 'lucide-react'

import { Button } from '@/components/atoms/Button'
import { Link } from '@/components/atoms/Link'
import { Menu } from '@/components/atoms/Menu'
// The leaf path, not the barrel: ShareButton owns react-share, which the interface's own download
// must not carry (#96). EventDetails, which renders this row, is itself a lazy chunk.
import { ShareButton } from '@/components/molecules/ShareContent'
import { useShareUrl } from '@/hooks/use-share-url'
import { useViewerCountry } from '@/hooks/use-viewer-country'
import { useCopy } from '@/hooks/use-copy'
import { type DirectionsLink, directionsLinks, mapProvidersForCountry } from '@/lib/maps/providers'
import { telHref, whatsappHref } from '@/lib/shape'
import { isIOS } from '@/lib/platform'
import { Event } from '@/types'

// One quiet grey Button per action, so Register stays the only thing that stands out. Each starts
// at its own label's width and the row shares the rest: equal thirds cut "Directions" short in the
// 352px desktop panel. ⚠ `min-h`, not `h`: tailwind-merge cannot cancel the recipe's
// `pointer-coarse:h-11` with a plain `h-14`, which pinned stacked buttons to 44px on a phone.
const ACTION =
  'min-h-11 min-w-0 flex-auto gap-1.5 px-1 group-data-stacked/actions:min-h-14 group-data-stacked/actions:flex-col group-data-stacked/actions:gap-0.5 group-data-stacked/actions:text-xs [&_svg]:shrink-0 [&_svg]:text-primary-11'

const ICON_SIZE = 18

const LABEL = {
  directions: 'event.actions.directions',
  website: 'event.actions.website',
  contact: 'event.actions.contact',
  share: 'event.actions.share',
} as const

// Icon beside label while every label fits on one line, otherwise icon above label across the row.
// No width breakpoint can tell: three labels need 266px in English and 336px in Portuguese. A cut
// records the width the inline row needs, so the row cannot flip back and forth. A font landing
// after the first check re-checks too, since the row's own size does not change when one arrives.
function useStackWhenCut(labels: string) {
  const ref = useRef<HTMLDivElement>(null)
  const [cut, setCut] = useState<{ labels: string; needs: number }>()
  const stacked = cut?.labels === labels

  useLayoutEffect(() => {
    const row = ref.current

    if (!row || typeof ResizeObserver === 'undefined') return undefined

    let live = true
    const check = () => {
      if (!live) return

      if (cut && stacked) {
        if (row.clientWidth > cut.needs) setCut(undefined)

        return
      }

      const buttons = [...row.children]
      const overflow = buttons.map((button) => {
        const label = button.querySelector('span')

        return label ? label.scrollWidth - label.clientWidth : 0
      })

      if (!overflow.some((px) => px > 0)) return

      const gap = parseFloat(getComputedStyle(row).columnGap) || 0
      const needs = buttons.reduce(
        (sum, button, i) => sum + button.getBoundingClientRect().width + overflow[i],
        gap * (buttons.length - 1),
      )

      setCut({ labels, needs: Math.ceil(needs) })
    }
    const observer = new ResizeObserver(check)

    check()
    observer.observe(row)
    void document.fonts?.ready.then(check)

    return () => {
      live = false
      observer.disconnect()
    }
  }, [cut, labels, stacked])

  return { ref, stacked }
}

type ActionContentProps = { icon: ReactNode; label: string }

// `truncate` sits on the inner span: on the Button itself it would clip the touch-target area.
function ActionContent({ icon, label }: ActionContentProps) {
  return (
    <>
      {icon}
      <span className="max-w-full truncate">{label}</span>
    </>
  )
}

// A menu opened from the row: the trigger is the row's button, the surface comes from the `Menu`
// atom.
function ActionMenu({ trigger, children }: { trigger: ReactNode; children: ReactNode }) {
  return (
    <Menu>
      <Menu.Trigger asChild>
        <Button className={ACTION} variant="flat">
          {trigger}
        </Button>
      </Menu.Trigger>
      <Menu.Content align="start">{children}</Menu.Content>
    </Menu>
  )
}

/** Directions, as a menu of map services ordered for the viewer's region and device. */
function DirectionsMenu({ links, label }: { links: DirectionsLink[]; label: string }) {
  return (
    <ActionMenu trigger={<ActionContent icon={<Navigation size={ICON_SIZE} />} label={label} />}>
      {links.map(({ provider, name, href }) => (
        <Menu.Item key={provider} asChild>
          <Link href={href} target="_blank">
            {name}
          </Link>
        </Menu.Item>
      ))}
    </ActionMenu>
  )
}

/**
 * Contact, as a menu: the host's name, then a call link showing the number, WhatsApp where the
 * number is international, and a copy row that answers in place — or, where the host refuses the
 * clipboard, selects the number for copying by hand. `tel:` reaches a dialer on a phone and
 * FaceTime or Phone Link on a desktop.
 */
function ContactMenu({
  name,
  phone,
  label,
}: {
  name?: string | null
  phone: string
  label: string
}) {
  const { t } = useTranslation()
  const { copied, copy } = useCopy(1500)
  const numberRef = useRef<HTMLSpanElement>(null)
  const whatsapp = whatsappHref(phone)

  return (
    <ActionMenu trigger={<ActionContent icon={<Phone size={ICON_SIZE} />} label={label} />}>
      {name && <Menu.Label>{name}</Menu.Label>}
      <Menu.Item asChild>
        <Link href={telHref(phone)}>
          <Phone aria-hidden size={16} />
          <span ref={numberRef}>{phone}</span>
        </Link>
      </Menu.Item>
      {whatsapp && (
        <Menu.Item asChild>
          <Link href={whatsapp} target="_blank">
            <MessageCircle aria-hidden size={16} />
            WhatsApp
          </Link>
        </Menu.Item>
      )}
      <Menu.Item
        onSelect={(event) => {
          // Stay open, so the row can say it worked.
          event.preventDefault()
          void copy(phone, numberRef.current)
        }}
      >
        {copied ? <Check aria-hidden size={16} /> : <Copy aria-hidden size={16} />}
        {copied ? t('common.chrome.copied') : t('event.actions.copy_number')}
      </Menu.Item>
      <span aria-live="polite" className="sr-only">
        {copied ? t('common.chrome.copied') : ''}
      </span>
    </ActionMenu>
  )
}

export type EventActionsProps = {
  /** The event the row acts on, whose address, website, contact and link decide the buttons. */
  event: Event
  /** The view's one `useEventDisplay(event)`, shared with the rest of the page (#505). */
  strings: EventDisplayStrings
  /** Whether to draw Share, which a page with its own share row (`ShareRow`) leaves out. */
  share?: boolean
}

/**
 * The secondary action row above an event's Register button (issue #52, WS3): equal-weight
 * labelled buttons, set per resolver state. Directions and Contact open menus. Share opens the
 * device's share sheet, or the region's networks and Copy link in a popover, and is left out
 * when the class has no link to share (#115). Contact and Website show only when the CMS carries
 * them, and Directions only for a physical venue.
 */
export function EventActions({ event, strings, share = true }: EventActionsProps) {
  const { t } = useTranslation()
  const shareUrl = useShareUrl(event.webUrl, event.path)
  const country = useViewerCountry()
  const { display } = strings
  const directions = directionsLinks(
    mapProvidersForCountry(country, isIOS()),
    event.address,
    event.title,
  )

  const buttons = display.actions.flatMap((kind) => {
    switch (kind) {
      case 'directions':
        if (directions.length === 0) return []

        return <DirectionsMenu key={kind} label={t(LABEL.directions)} links={directions} />
      case 'website':
        if (!event.website) return []

        return (
          <Button key={kind} className={ACTION} href={event.website} target="_blank" variant="flat">
            <ActionContent icon={<Globe size={ICON_SIZE} />} label={t(LABEL.website)} />
          </Button>
        )
      case 'contact':
        if (!event.contactPhone) return []

        return (
          <ContactMenu
            key={kind}
            label={t(LABEL.contact)}
            name={event.contactName}
            phone={event.contactPhone}
          />
        )
      case 'share':
        if (!share || !shareUrl) return []

        return (
          <ShareButton
            key={kind}
            className={ACTION}
            country={country}
            label={event.title}
            url={shareUrl}
            variant="flat"
          >
            <ActionContent icon={<Share size={ICON_SIZE} />} label={t(LABEL.share)} />
          </ShareButton>
        )
    }
  })
  const { ref, stacked } = useStackWhenCut(
    buttons.map((button) => t(LABEL[button.key as keyof typeof LABEL])).join('|'),
  )

  if (buttons.length === 0) return null

  return (
    <div ref={ref} className="group/actions flex w-full gap-2" data-stacked={stacked || undefined}>
      {buttons}
    </div>
  )
}
