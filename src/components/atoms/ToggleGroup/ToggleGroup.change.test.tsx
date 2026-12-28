// @vitest-environment jsdom
import { act } from 'react'
import { type Root, createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ToggleGroup } from '@/components/atoms/ToggleGroup'

// What a click reports, and when the group (not one of its items) is left: re-renders that SSR
// markup cannot show.

let host: HTMLElement
let root: Root

const options = [
  { value: 'mo', label: 'Mo' },
  { value: 'tu', label: 'Tu' },
]

const item = (label: string) => {
  const found = [...host.querySelectorAll('button')].find((b) => b.textContent === label)

  if (!found) throw new Error(`no item labelled ${label}`)

  return found
}

beforeEach(() => {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

describe('ToggleGroup change', () => {
  it('reports the chosen value of a single choice, and an empty one when it is pressed again', () => {
    const onChange = vi.fn()

    act(() =>
      root.render(<ToggleGroup options={options} type="single" value="tu" onChange={onChange} />),
    )
    act(() => item('Mo').click())
    expect(onChange).toHaveBeenLastCalledWith('mo')
    act(() => item('Tu').click())
    expect(onChange).toHaveBeenLastCalledWith('')
  })

  it('reports every chosen value of a multiple choice', () => {
    const onChange = vi.fn()

    act(() =>
      root.render(
        <ToggleGroup options={options} type="multiple" value={['tu']} onChange={onChange} />,
      ),
    )
    act(() => item('Mo').click())
    expect(onChange).toHaveBeenLastCalledWith(['tu', 'mo'])
  })

  it('reports a blur only when focus leaves the group', () => {
    const onBlur = vi.fn()

    act(() => root.render(<ToggleGroup options={options} type="single" onBlur={onBlur} />))
    act(() => item('Mo').focus())
    act(() => item('Tu').focus())
    expect(onBlur).not.toHaveBeenCalled()
    act(() => item('Tu').blur())
    expect(onBlur).toHaveBeenCalledTimes(1)
  })
})
