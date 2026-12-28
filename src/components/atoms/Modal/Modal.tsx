import { type ReactNode, createContext, useContext } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { X } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/atoms/Button'
import { type OpenProps } from '@/components/atoms/props'
import { TOUCH_ONLY_QUERY, mediaMatches } from '@/config/responsive'
import { useOpenerRestore } from '@/hooks/use-opener-restore'
import { overlayContainer } from '@/lib/overlay'

// On @radix-ui/react-dialog (issue #79): Radix owns the focus trap, Esc and scroll lock, and this
// atom owns the Tailwind skin, which reuses the Drawer atom's tokens. It portals through
// `overlayContainer()`, as the Menu and Select atoms do, so an embedded modal inherits the brand
// variables and the light/dark class.
const overlay = 'fixed inset-0 z-50 bg-black/50'
// ⚠ Both axes measure the box this modal is CLIPPED to, never the viewport: inside a frame (#161,
// #169) `contain: layout` makes that frame the containing block, so `--sy-frame-h` is `100dvh`
// outside one and `100%` inside, and the width is a plain `100%`, which a fixed element resolves
// against its containing block anyway. ⚠ It read `100vw`: a frame's size is not ours to promise.
const content =
  'fixed left-1/2 top-1/2 z-50 flex max-h-[calc(var(--sy-frame-h,100dvh)-32px)] w-[calc(100%-32px)] max-w-md -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-2xl border border-divider bg-background text-foreground shadow-2xl outline-none max-sm:inset-0 max-sm:max-h-none max-sm:w-auto max-sm:max-w-none max-sm:translate-none max-sm:rounded-none max-sm:border-0 max-sm:pt-[env(safe-area-inset-top)] max-sm:pb-[env(safe-area-inset-bottom)]'
const header = 'flex shrink-0 items-start gap-2 px-4 pb-2 pt-4'

// Both required: the dialog has no trigger of its own, so only its caller can open it.
export type ModalProps = {
  /** The dialog's content: a `ModalContent`. */
  children: ReactNode
} & Required<Pick<OpenProps, 'open' | 'onOpenChange'>>

/**
 * What the root records for the content to use, since the content unmounts while the dialog is
 * closed and the recorder has to run exactly then. Module-private: a caller that wants focus
 * somewhere else takes `onCloseAutoFocus` instead.
 */
const OpenerContext = createContext<ReturnType<typeof useOpenerRestore<HTMLDivElement>> | null>(
  null,
)

/**
 * A centred dialog that asks for an answer or holds a short form, such as the report-an-issue
 * form. Compose `ModalContent` with a `ModalBody` and `ModalFooter` inside it. It is not part of
 * the URL-driven drawer stack and never touches the URL or history, so for anything that is a
 * place use `Drawer`, and for a small panel anchored to a control use `Popover`.
 */
export function Modal({ children, open, onOpenChange }: ModalProps) {
  // The root is the only part of this atom that knows whether the dialog is open, and the
  // recorder has to run while it is closed — `use-opener-restore.ts` owns why.
  const restore = useOpenerRestore<HTMLDivElement>(open)

  return (
    <OpenerContext.Provider value={restore}>
      <Dialog.Root open={open} onOpenChange={onOpenChange}>
        {children}
      </Dialog.Root>
    </OpenerContext.Provider>
  )
}

export type ModalContentProps = {
  /** The dialog's body: a `ModalBody` and a `ModalFooter`. */
  children: ReactNode
  /** The heading, which is also the dialog's accessible name. */
  title: string
  /** A supporting line under the title. */
  description?: string
  /**
   * ⚠ **Radix restores focus to a `Dialog.Trigger`, and this atom renders none** — it is controlled
   * through `open`, so Radix's handler calls `preventDefault()` and focuses nothing, which dropped
   * a keyboard viewer on `<body>` at the top of the host's page (measured, #432). The atom records
   * the opener itself. Handle this event to send focus elsewhere: `preventDefault()`, then focus.
   */
  onCloseAutoFocus?: (event: Event) => void
  /** Extra classes for the panel. */
  className?: string
}

/**
 * Radix starts a dialog on its first tabbable control, which here is always the header's ×, so the
 * dialog read as though Close were already chosen. A form starts in its first field instead, and
 * anything else on the dialog itself. On a touch-only screen the dialog takes focus either way: a
 * focused field there raises the keyboard over the form before the viewer has read it.
 */
const startInFirstField = (event: Event) => {
  const dialog = event.target

  if (!(dialog instanceof HTMLElement)) return
  event.preventDefault()
  dialog.focus({ preventScroll: true })
  if (mediaMatches(TOUCH_ONLY_QUERY)) return

  const root = dialog.getRootNode() as Document | ShadowRoot
  const handOn = () => {
    // A control a viewer fills in. A Radix `Select` trigger is a `combobox` button.
    const field = [
      ...dialog.querySelectorAll<HTMLElement>(
        ':is(input:not([type="hidden"]), textarea, [role="combobox"]):not(:disabled)',
      ),
    ].find((candidate) => candidate.checkVisibility?.() ?? true)

    if (field) field.focus({ preventScroll: true })

    return field !== undefined
  }

  if (handOn()) return
  // A form that suspends (the report form behind its spinner) has no field yet at open, so the
  // dialog watches for one and hands focus on, unless the viewer has moved it meanwhile.
  const watch = new MutationObserver(() => {
    if (root.activeElement !== dialog || handOn()) watch.disconnect()
  })

  watch.observe(dialog, { childList: true, subtree: true })
}

/** The portaled, centred panel: header (title, description, ×) above `children`. */
export function ModalContent({
  children,
  title,
  description,
  onCloseAutoFocus,
  className,
}: ModalContentProps) {
  // Radix logs a missing-description warning unless `aria-describedby` is
  // explicitly undefined. But passing that prop unconditionally would ALSO
  // clobber the id it wires up when a Description renders. So this opts out
  // only when there is no description.
  const describedBy = description ? {} : { 'aria-describedby': undefined }

  const restore = useContext(OpenerContext)
  const { t } = useTranslation()

  const onClose = (event: Event) => {
    onCloseAutoFocus?.(event)

    // The caller took it. Theirs wins, and calling ours after would move focus twice.
    if (event.defaultPrevented) return

    restore?.restoreFocus(event)
  }

  return (
    <Dialog.Portal container={overlayContainer()}>
      {/* ⚠ Inside the overlay, which holds the scroll lock: content beside it is asked about the
          shadow host its events retarget to, and every wheel and touch over it is cancelled. */}
      <Dialog.Overlay className={overlay}>
        <Dialog.Content
          ref={restore?.adoptContent}
          className={`${content} ${className ?? ''}`}
          onCloseAutoFocus={onClose}
          onOpenAutoFocus={startInFirstField}
          {...describedBy}
        >
          <div className={header}>
            <div className="min-w-0 flex-1">
              <Dialog.Title className="text-base font-semibold">{title}</Dialog.Title>
              {description && (
                <Dialog.Description className="mt-1 text-sm text-gray-11">
                  {description}
                </Dialog.Description>
              )}
            </div>
            <Dialog.Close asChild>
              <Button iconOnly icon={X} size="sm" variant="ghost">
                {t('common.chrome.close')}
              </Button>
            </Dialog.Close>
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Overlay>
    </Dialog.Portal>
  )
}

export function ModalBody({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={`min-h-0 flex-1 overflow-y-auto px-4 py-2 ${className ?? ''}`}>{children}</div>
  )
}

export function ModalFooter({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={`mt-auto flex shrink-0 justify-end gap-2 border-t border-gray-4 px-4 py-3 ${className ?? ''}`}
    >
      {children}
    </div>
  )
}

/** Wraps a control so activating it closes the modal (Radix `Close`). */
export function ModalClose({ children }: { children: ReactNode }) {
  return <Dialog.Close asChild>{children}</Dialog.Close>
}
