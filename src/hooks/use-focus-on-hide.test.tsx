// @vitest-environment jsdom
//
// A DOM, because the property is where focus lands after a re-render hides the focused button.
import { act, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { useFocusOnHide } from './use-focus-on-hide'

let container: HTMLDivElement

beforeEach(() => {
  container = document.createElement('div')
  document.body.append(container)
})

afterEach(() => container.remove())

function Harness() {
  const [shown, setShown] = useState(true)
  const arm = useFocusOnHide(shown, () => container.querySelector<HTMLElement>('#close'))

  return (
    <>
      <button id="close" type="button">
        Close map
      </button>
      {shown && (
        <button
          id="show"
          type="button"
          onClick={(event) => {
            arm(event.currentTarget)
            setShown(false)
          }}
        >
          Show map
        </button>
      )}
    </>
  )
}

const mount = () => {
  const root = createRoot(container)

  act(() => root.render(<Harness />))

  return root
}

describe('useFocusOnHide', () => {
  it('moves focus on once a focused press hides the button', () => {
    const root = mount()
    const show = container.querySelector<HTMLButtonElement>('#show')!

    show.focus()
    act(() => show.click())

    expect(document.activeElement?.id).toBe('close')
    act(() => root.unmount())
  })

  it('leaves focus alone after a press that focused nothing', () => {
    const root = mount()

    act(() => container.querySelector<HTMLButtonElement>('#show')!.click())

    expect(document.activeElement).toBe(document.body)
    act(() => root.unmount())
  })
})
