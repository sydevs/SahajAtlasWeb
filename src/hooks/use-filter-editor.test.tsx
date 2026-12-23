// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter, useLocation } from 'react-router'
import { afterEach, describe, expect, it } from 'vitest'

import { useFilterEditor } from './use-filter-editor'

import { DEFAULT_FILTERS } from '@/lib/shape'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let root: ReturnType<typeof createRoot> | undefined

afterEach(() => {
  act(() => root?.unmount())
  root = undefined
})

// A probe reads the hook, and the address it leaves, under a real router.
const editorAt = (path: string) => {
  const seen: {
    editor?: ReturnType<typeof useFilterEditor>
    at?: string
  } = {}
  const Probe = () => {
    const location = useLocation()

    seen.editor = useFilterEditor()
    seen.at = `${location.pathname}${location.search}`

    return null
  }

  root = createRoot(document.createElement('div'))
  act(() =>
    root!.render(
      <MemoryRouter initialEntries={[path]}>
        <Probe />
      </MemoryRouter>,
    ),
  )

  return seen as Required<typeof seen>
}

describe('useFilterEditor', () => {
  it('reads a place page as its own scope, without the URL naming it', () => {
    expect(editorAt('/gb/filters').editor.filters.region).toBe('gb')
    expect(editorAt('/gb').editor.filters.region).toBe('gb')
  })

  it("reads a place only where the page names one: its path, or the calendar's query", () => {
    expect(editorAt('/?region=gb&time=evening').editor.filters.region).toBeNull()
    expect(editorAt('/gb/london?region=fr&time=evening').editor.filters.region).toBe('london')
    expect(editorAt('/calendar?region=gb').editor.filters.region).toBe('gb')
    expect(editorAt('/calendar/filters?region=gb').editor.filters.region).toBe('gb')
  })

  it('narrows the page it is on, never repeating its place in the URL', () => {
    const seen = editorAt('/gb/london')

    act(() => seen.editor.write({ ...seen.editor.filters, timeOfDay: ['evening'] }))
    expect(seen.at).toBe('/gb/london?time=evening')

    const world = editorAt('/')

    act(() => world.editor.write({ ...DEFAULT_FILTERS, daysOfWeek: [2] }))
    expect(world.at).toBe('/?days=2')
  })

  it('clears the answers and keeps the place', () => {
    const seen = editorAt('/gb/london?time=evening')

    expect(seen.editor.filters.region).toBe('london')
    act(() => seen.editor.clear())
    expect(seen.at).toBe('/gb/london')

    const calendar = editorAt('/calendar?region=gb&time=evening')

    act(() => calendar.editor.clear())
    expect(calendar.at).toBe('/calendar?region=gb')
  })
})
