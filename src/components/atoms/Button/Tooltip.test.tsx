// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it } from 'vitest'

import { Tooltip } from './Tooltip'

/**
 * When a hint opens: mouse hover and keyboard focus, never a touch or a focus handed back by a
 * closing menu (the trap `Tooltip.tsx` documents). jsdom, because the whole property is which
 * event opens it. Radix's own timers are driven with real waits shorter than its delay.
 */

const DELAY = 450

let cleanup: (() => void) | null = null

afterEach(async () => {
  await act(async () => cleanup?.())
  cleanup = null
  document.body.innerHTML = ''
})

async function mount() {
  const host = document.createElement('div')

  document.body.append(host)

  const root = createRoot(host)

  cleanup = () => root.unmount()
  await act(async () =>
    root.render(
      <Tooltip text="Close map">
        <button type="button">X</button>
      </Tooltip>,
    ),
  )

  return document.querySelector('button') as HTMLButtonElement
}

const wait = (ms: number) => act(() => new Promise<void>((done) => setTimeout(done, ms)))

const move = (button: HTMLElement, pointerType: string) =>
  button.dispatchEvent(
    Object.assign(new Event('pointermove', { bubbles: true }), { pointerType, button: 0 }),
  )

const tooltips = () => document.querySelectorAll('[role="tooltip"]').length

describe('Tooltip', () => {
  it('opens after a mouse hovers it', async () => {
    const button = await mount()

    await act(async () => move(button, 'mouse'))
    await wait(DELAY)

    expect(tooltips()).toBe(1)
  })

  it('is the name alone: the open hint is not also linked as the description', async () => {
    const button = await mount()

    await act(async () => move(button, 'mouse'))
    await wait(DELAY)

    expect(tooltips()).toBe(1)
    expect(document.querySelectorAll('[aria-describedby]')).toHaveLength(0)
  })

  it('never opens from a touch', async () => {
    const button = await mount()

    await act(async () => move(button, 'touch'))
    await wait(DELAY)

    expect(tooltips()).toBe(0)
  })

  it('stays shut when focus is handed back without a key press, as a closing menu does', async () => {
    const button = await mount()

    await act(async () => button.focus())
    await wait(50)

    expect(tooltips()).toBe(0)
  })
})
