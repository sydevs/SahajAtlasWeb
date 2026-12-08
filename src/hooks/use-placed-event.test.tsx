import type { RegionNode } from '@/types'

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

import { usePlacedEvent } from './use-placed-event'

import { regionsQuery } from '@/config/api'

vi.mock('@/config/api', () => ({
  regionsQuery: () => ({ queryKey: ['regions'], queryFn: () => Promise.resolve([]) }),
}))

const node = (id: number, level: RegionNode['level'], parent: number | null): RegionNode => ({
  id,
  slug: `r${id}`,
  name: `Region ${id}`,
  level,
  parent,
})
const TREE = [node(1, 'country', null), node(2, 'region', 1), node(3, 'city', 2)]

const ancestryOf = (regions?: RegionNode[]) => {
  const client = new QueryClient()
  let ancestry: unknown = 'unset'

  if (regions) client.setQueryData(regionsQuery().queryKey, regions)

  const Probe = () => {
    ancestry = usePlacedEvent({ region: { id: 3 } }).ancestry

    return null
  }

  renderToStaticMarkup(
    <QueryClientProvider client={client}>
      <Probe />
    </QueryClientProvider>,
  )

  return ancestry
}

describe('usePlacedEvent', () => {
  it('adds the region and every region above it, nearest first, from the cached tree', () => {
    expect(ancestryOf(TREE)).toEqual([
      { id: 3, level: 'city', name: 'Region 3', isoCode: undefined },
      { id: 2, level: 'region', name: 'Region 2', isoCode: undefined },
      { id: 1, level: 'country', name: 'Region 1', isoCode: undefined },
    ])
  })

  it('leaves the class as it is while the tree is still to come', () => {
    expect(ancestryOf()).toBeUndefined()
  })
})
