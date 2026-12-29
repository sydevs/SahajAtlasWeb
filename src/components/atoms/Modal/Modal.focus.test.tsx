// @vitest-environment jsdom
import { act, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { I18nextProvider } from 'react-i18next'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { Modal, ModalBody, ModalContent } from './Modal'

import { setThemeRoot } from '@/hooks/use-theme'
import { publishLayer } from '@/lib/overlay'
import { testI18n } from '@/test-support/render-with-i18n'

/**
 * Closing a dialog must leave focus where it was, and Radix does not do that here (#432);
 * `use-opener-restore.ts` owns the why. jsdom, because the whole property is where focus goes
 * across a portal's unmount. ⚠ **Each case asserts the focus CALL, not `document.activeElement`
 * afterwards** — what this atom owns is the asking; `docs/testing.md` holds the rest.
 */

let cleanup: (() => void) | null = null

afterEach(async () => {
  await act(async () => {
    cleanup?.()
  })
  cleanup = null
  publishLayer(null)
  setThemeRoot(null)
  document.body.innerHTML = ''
  vi.restoreAllMocks()
})

function Harness({
  onCloseAutoFocus,
  withField,
}: {
  onCloseAutoFocus?: (event: Event) => void
  withField?: boolean
}) {
  const [isOpen, setOpen] = useState(false)

  return (
    <>
      <button id="opener" type="button" onClick={() => setOpen(true)}>
        Open
      </button>
      <button id="elsewhere" type="button">
        Elsewhere
      </button>
      <Modal open={isOpen} onOpenChange={setOpen}>
        <ModalContent title="Report" onCloseAutoFocus={onCloseAutoFocus}>
          <ModalBody>{withField ? <input aria-label="Name" id="field" /> : 'Body'}</ModalBody>
        </ModalContent>
      </Modal>
    </>
  )
}

/**
 * Mounts the harness in `Widget.tsx`'s shape: a theme root holding the app and, beside it, the
 * overlay layer the atom portals into. The opener is outside the layer, as every opener is.
 */
async function mount(onCloseAutoFocus?: (event: Event) => void, withField = false) {
  const wrapper = document.createElement('div')
  const host = document.createElement('div')
  const layer = document.createElement('div')

  wrapper.append(host, layer)
  document.body.append(wrapper)
  publishLayer(layer)
  setThemeRoot(wrapper)

  const root = createRoot(host)

  await act(async () => {
    root.render(
      <I18nextProvider i18n={testI18n}>
        <Harness withField={withField} onCloseAutoFocus={onCloseAutoFocus} />
      </I18nextProvider>,
    )
  })

  cleanup = () => {
    root.unmount()
    wrapper.remove()
  }

  const opener = host.querySelector<HTMLButtonElement>('#opener')
  const elsewhere = host.querySelector<HTMLButtonElement>('#elsewhere')

  if (!opener || !elsewhere) throw new Error('the harness did not render its controls')

  return { host: wrapper, opener, elsewhere }
}

/** Records every `focus()` asked for from here on, in order, while still performing it. */
function traceFocus() {
  const asked: Element[] = []
  const original = HTMLElement.prototype.focus

  vi.spyOn(HTMLElement.prototype, 'focus').mockImplementation(function spy(this: HTMLElement) {
    asked.push(this)
    original.call(this)
  })

  return asked
}

const openFrom = async (opener: HTMLButtonElement) => {
  await act(async () => {
    opener.click()
  })
}

/** Dismisses the dialog and returns once Radix has asked for focus back. */
const close = async (host: HTMLElement) => {
  const dismiss = host.querySelector<HTMLButtonElement>('[aria-label="Close"]')

  if (!dismiss) throw new Error('the dialog is not open')

  await act(async () => {
    dismiss.click()
  })

  // ⚠ Two steps, in this order. The timer is queued by `FocusScope`'s cleanup, so it exists
  // only once the `act` above has unmounted the dialog — queue this one inside that scope
  // instead and it is the earlier of the two, which failed 7 runs in 20 (#475).
  await new Promise((resolve) => setTimeout(resolve, 0))
}

describe('ModalContent focus return', () => {
  it('asks for focus back on the control that opened it', async () => {
    const { host, opener } = await mount()

    opener.focus()
    await openFrom(opener)

    const asked = traceFocus()

    await close(host)

    expect(asked.at(-1)).toBe(opener)
  })

  // The opener is whatever had FOCUS, not whatever the dialog renders first (#432).
  // `InlineEmbedView` opens its expanded map through the `useExpansion` seam, from a control
  // that may be anywhere, so "the control that opened it" cannot be read off the dialog.
  it('asks for the control that had focus, not the dialog s own first control', async () => {
    const { host, opener, elsewhere } = await mount()

    elsewhere.focus()
    await openFrom(opener)

    const asked = traceFocus()

    await close(host)

    expect(asked.at(-1)).toBe(elsewhere)
  })

  // `ReportIssueModal` depends on this half of the chain; `use-opener-restore.ts` owns why.
  it('stands down when the caller takes the close event', async () => {
    const chosen = document.createElement('button')

    // ⚠ Outside the widget root, so the recorder in `useOpenerRestore` cannot adopt it. Inside,
    // its `focusin` listener records `chosen` as the opener while the dialog closes, the atom's
    // own restore then asks for the same element, and this case passes with the stand-down gone.
    document.body.append(chosen)

    const { host, opener } = await mount((event) => {
      event.preventDefault()
      chosen.focus()
    })

    opener.focus()
    await openFrom(opener)

    const asked = traceFocus()

    await close(host)

    expect(asked.at(-1)).toBe(chosen)
  })
})

describe('ModalContent opening focus', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('starts a form in its first field, not on the ×', async () => {
    // jsdom has no `matchMedia`, which the atom reads as a fine pointer.
    const { host, opener } = await mount(undefined, true)
    const asked = traceFocus()

    await openFrom(opener)

    expect(asked.at(-1)).toBe(host.ownerDocument.getElementById('field'))
  })

  it('hands focus to a field that arrives after the dialog opens', async () => {
    const { host, opener } = await mount()
    const asked = traceFocus()

    await openFrom(opener)
    const dialog = asked.at(-1)

    expect(dialog?.getAttribute('role')).toBe('dialog')
    const field = document.createElement('input')

    await act(async () => {
      dialog?.append(field)
      await new Promise((resolve) => setTimeout(resolve, 0))
    })

    expect(asked.at(-1)).toBe(field)
    expect(host.ownerDocument.contains(field)).toBe(true)
  })

  it('focuses the dialog itself on a touch-only screen, so no keyboard rises', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }))
    const { opener } = await mount(undefined, true)
    const asked = traceFocus()

    await openFrom(opener)

    expect(asked.at(-1)?.getAttribute('role')).toBe('dialog')
  })
})
