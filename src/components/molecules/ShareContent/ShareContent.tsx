import { useId, useRef } from 'react'
import { clsx } from 'clsx'
import { useTranslation } from 'react-i18next'
import { FloatingFocusManager, FloatingPortal } from '@floating-ui/react'
import { Check, Ellipsis, Link, Share } from 'lucide-react'

import { CopyFailedCaption } from './CopyFailed'
import { CopyLinkTarget } from './CopyLinkTarget'
import { PlatformButton, ShareTargets } from './platform-buttons'
import { DISC, ROW_TARGET_CLASS } from './target'

import { Button, type ButtonProps } from '@/components/atoms/Button'
import { type IconType } from '@/components/atoms/props'
import { popoverPanel } from '@/components/atoms/Popover/panel'
import { useCopy } from '@/hooks/use-copy'
import { usePopover } from '@/hooks/use-popover'
import { useWebShare } from '@/hooks/use-web-share'
import { overlayContainer } from '@/lib/overlay'
import { type PlatformKey, platformsForCountry } from '@/lib/share/platforms'

// The button itself changes, under the visitor's thumb, so the answer is where they are already
// looking. The raw URL stays below as a caption, to show what is shared and to select by
// hand where a host page refuses the clipboard.
function CopyLinkButton({ url }: { url: string }) {
  const { t } = useTranslation()
  const { copied, failed, copy } = useCopy(2500)
  const captionRef = useRef<HTMLParagraphElement>(null)
  const status = copied ? t('share.link_copied') : ''

  return (
    <div className="flex flex-col gap-2">
      <Button
        className={clsx('w-full icon:text-[18px]', copied && 'icon:stroke-3')}
        color="primary"
        icon={copied ? Check : Link}
        size="lg"
        variant={copied ? 'flat' : 'bordered'}
        onClick={() => void copy(url, captionRef.current)}
      >
        {status || t('share.copy_link')}
      </Button>
      <span aria-live="polite" className="sr-only">
        {status}
      </span>
      <CopyFailedCaption
        captionRef={captionRef}
        className="text-center"
        failed={failed}
        url={url}
      />
    </div>
  )
}

const SHARE_PANEL = popoverPanel({ surface: 'background', padded: true, fitViewport: true })

export type ShareButtonProps = ShareContentProps &
  Pick<ButtonProps, 'className' | 'color' | 'size' | 'variant'> & {
    /** The trigger's label. */
    children: string
    /** A glyph drawn before the label. */
    icon?: IconType
  }

/**
 * Share, as one button. It opens the device's own share sheet, which lists the apps this person
 * uses. Where there is none (most desktop browsers), or a host page refuses it, the same button
 * opens the region's share targets in a popover instead.
 */
export function ShareButton({ label, url, country, children, icon, ...skin }: ShareButtonProps) {
  const { open, setReference, referenceProps, popover } = useShareMenu({ label, url, country })

  return (
    <>
      <Button ref={setReference} icon={icon} {...skin} {...referenceProps({ onClick: open })}>
        {children}
      </Button>
      {popover}
    </>
  )
}

/**
 * Share's behaviour, for whatever control triggers it: the device's own share sheet, or, where
 * there is none (most desktop browsers) or the host page refuses it, the region's share targets
 * in a popover anchored to the trigger.
 */
function useShareMenu({ label, url, country }: ShareContentProps) {
  const { t } = useTranslation()
  const { canShare, share } = useWebShare()
  const { isOpen, setIsOpen, refs, floatingStyles, context, getReferenceProps, getFloatingProps } =
    usePopover({ placement: 'bottom', role: 'dialog', toggleOnClick: false })

  const onClick = async () => {
    if (!canShare || isOpen) return setIsOpen(!isOpen)
    if ((await share({ title: label, url })) === 'unavailable') setIsOpen(true)
  }

  const popover = isOpen && (
    <FloatingPortal root={overlayContainer()}>
      {/* Non-modal and focus-returning, as the contact popover is: focus goes in to the first
          network, and Esc or an outside click puts it back on the trigger. */}
      <FloatingFocusManager context={context} modal={false} returnFocus={true}>
        <div
          ref={refs.setFloating}
          className={SHARE_PANEL}
          style={floatingStyles}
          {...getFloatingProps({ 'aria-label': t('share.native') })}
        >
          {/* A network hands over to its page or the mail app, so the popover goes with it.
              Copy link answers in place, so it stays. */}
          <ShareTargets country={country} title={label} url={url} onPick={() => setIsOpen(false)}>
            <CopyLinkTarget url={url} />
          </ShareTargets>
        </div>
      </FloatingFocusManager>
    </FloatingPortal>
  )

  return {
    open: () => void onClick(),
    setReference: refs.setReference,
    referenceProps: getReferenceProps,
    popover,
  }
}

// The messaging apps a share row leads with, after Copy link: the region's first of these.
const MESSENGERS = new Set<PlatformKey>(['whatsapp', 'telegram', 'line', 'viber'])

/**
 * The class page's share row beside the inline map: Copy link, the region's messaging app, Email,
 * and More, which opens the device's own share sheet or every target the region offers.
 */
export function ShareRow({ label, url, country }: ShareContentProps) {
  const { t } = useTranslation()
  const headingId = useId()
  const messenger =
    platformsForCountry(country).find((platform) => MESSENGERS.has(platform)) ?? 'whatsapp'
  const { open, setReference, referenceProps, popover } = useShareMenu({ label, url, country })

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-2">
      <h2 className="text-base font-semibold" id={headingId}>
        {t('share.heading')}
      </h2>
      <div className="grid max-w-[360px] grid-cols-4 gap-1">
        <CopyLinkTarget row url={url} />
        <PlatformButton row platform={messenger} title={label} url={url} />
        <PlatformButton row platform="email" title={label} url={url} />
        <button
          ref={setReference}
          data-vaul-no-drag
          className={ROW_TARGET_CLASS}
          type="button"
          {...referenceProps({ onClick: open })}
        >
          <span className={DISC({ color: 'neutral' })}>
            <Ellipsis aria-hidden size={23} />
          </span>
          <span className="max-w-full truncate">{t('share.more')}</span>
        </button>
      </div>
      {popover}
    </section>
  )
}

export type ShareContentProps = {
  /** The class title, offered as the message's title. */
  label: string
  /** The address being shared. */
  url: string
  // The consumer resolves it, through `useViewerCountry`, so this molecule stays pure and
  // SSR-testable. Absent, `platformsForCountry` gives the default set.
  /** The viewer's country code, which picks and orders the share targets. */
  country?: string
}

/**
 * The share block on the registration confirmation: Share (the device's own sheet, or the
 * region's targets in a popover), then Copy link. Beside the inline map, use `ShareRow`; for Share
 * as a single button, `ShareButton`.
 *
 * `label` and `url` pass through raw. react-share and the native sheet encode their own
 * parameters, so an `encodeURI` here would double-encode them.
 */
export function ShareContent({ label, url, country }: ShareContentProps) {
  const { t } = useTranslation()

  return (
    <div className="flex flex-col gap-3">
      <ShareButton
        className="w-full icon:text-[18px]"
        color="primary"
        country={country}
        icon={Share}
        label={label}
        size="lg"
        url={url}
        variant="solid"
      >
        {t('share.native')}
      </ShareButton>
      <CopyLinkButton url={url} />
    </div>
  )
}
