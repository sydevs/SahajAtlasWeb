// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it } from 'vitest'

import { useAvailableLocales } from './use-available-locales'

import { atlasConfigQuery } from '@/config/api/fetch'

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

// `App.tsx` keys two effects on this array, and one of them re-applies the language.
it('hands back one array until the set changes', () => {
  const client = new QueryClient()
  const seen: (readonly string[] | null)[] = []
  const root = createRoot(document.createElement('div'))

  function Probe() {
    seen.push(useAvailableLocales())

    return null
  }

  const render = () =>
    act(() =>
      root.render(
        <QueryClientProvider client={client}>
          <Probe />
        </QueryClientProvider>,
      ),
    )

  client.setQueryData(atlasConfigQuery().queryKey, {
    availableLocales: ['en', 'fr'],
    reportIssueForm: null,
  })
  render()
  render()

  expect(seen.length).toBeGreaterThan(1)
  expect(seen[0]).toEqual(['en', 'fr'])
  expect(new Set(seen).size).toBe(1)

  act(() => root.unmount())
})
