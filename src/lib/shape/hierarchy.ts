import type { BBox, Position } from 'geojson'
import type { RegionLevel } from '@/types'

import { boundsOfPoints } from '@/lib/geo'

/**
 * The region-tree + event-aggregation layer over the GeoJSON feed. SahajCloud
 * regions carry no `eventCount`/`bounds`, so each country/region/area/venue's
 * totals are computed from the events under it — matched by walking the region
 * tree's `parent` links (the wholesale regions dict), see `ancestorIds`.
 */

/** A geolocated event reduced to what hierarchy aggregation needs. */
export type GeoEvent = {
  /** `[longitude, latitude]`, or `null` for online / coordinate-less events. */
  point: Position | null
  /** Region ids of the event's full ancestry (country → … → city/center), inclusive. */
  ancestorIds: number[]
  /**
   * Whether the event is online (`eventType: 'online'`), classified upstream from
   * the event type — never from geometry, so a coordinate-less *offline* event
   * still counts as located. Online events belong to no place: they never affect
   * child cards, counts, or promotion, and surface only via the region roll-up.
   */
  online: boolean
}

// ── Region tree (over the wholesale regions dict) ───────────────────────────────

/** The minimal region-node shape the tree index needs (a subset of `RegionNode`). */
export type RegionTreeNode = {
  id: number
  slug: string
  /** Parent region id; `null`/absent for a country root. */
  parent?: number | null
}

/** Id + slug lookups over the wholesale region list (children derive via `childrenOf`). */
export type RegionIndex<T extends RegionTreeNode> = {
  byId: Map<number, T>
  bySlug: Map<string, T>
}

/**
 * Builds the id + slug lookup maps for a region tree in one pass. Slugs are
 * globally unique across levels, so `bySlug` is unambiguous.
 *
 * `bySlug` answers to both spellings of a slug. A lookup off a URL arrives NFC, through
 * `safeDecode`; `ancestorSlugs` hands a node's own raw slug back, and `getRegion` looks
 * that up here in turn. SahajCloud generates NFC slugs, so the two keys are the same one
 * for every slug it has ever generated, and this only bites for one typed by hand in NFD.
 */
export const indexRegions = <T extends RegionTreeNode>(nodes: readonly T[]): RegionIndex<T> => {
  const byId = new Map<number, T>()
  const bySlug = new Map<string, T>()

  for (const node of nodes) {
    byId.set(node.id, node)
    bySlug.set(node.slug, node)
    bySlug.set(node.slug.normalize('NFC'), node)
  }

  return { byId, bySlug }
}

const indexes = new WeakMap<readonly RegionTreeNode[], RegionIndex<RegionTreeNode>>()

/**
 * `indexRegions`, once per tree. The tree is cached wholesale, so its array is its identity, and
 * every reader of the same tree shares one index.
 */
export const regionIndexOf = <T extends RegionTreeNode>(nodes: readonly T[]): RegionIndex<T> => {
  const known = indexes.get(nodes) as RegionIndex<T> | undefined

  if (known) return known

  const index = indexRegions(nodes)

  indexes.set(nodes, index)

  return index
}

/**
 * A region's direct children (empty for a leaf), in the index's name-sorted order.
 * Only the region view reads this (once per navigation), so a filter beats
 * precomputing a parent→children map that `getCountries` would build and never read.
 */
export const childrenOf = <T extends RegionTreeNode>(index: RegionIndex<T>, id: number): T[] =>
  [...index.byId.values()].filter((node) => node.parent === id)

/**
 * Whether a region's page lists the places under it, as a country's or a region's does, rather
 * than its own classes, as a city's or a venue's does.
 */
export const listsPlaces = (level: RegionLevel): boolean =>
  level === 'country' || level === 'region'

/**
 * The subtitle a place page carries of its own. The chrome that stands in for the page while it
 * loads reads this too, so the line it draws cannot drift from the one that arrives (#494).
 */
export const ownSubtitle = (
  place: { level?: RegionLevel | null; subtitle?: string | null } | undefined,
): string | undefined => (place?.level === 'city' ? (place.subtitle ?? undefined) : undefined)

/**
 * `listsPlaces` for a page whose level may not be known yet (a deep link before the region tree
 * arrives). The route then guesses: nothing three levels down lists places. Wrong for a city
 * directly under its country (`/cz/prague`), which shows place rows a moment before its classes.
 */
export const guessListsPlaces = (path: string, level: RegionLevel | undefined): boolean =>
  level ? listsPlaces(level) : path.split('/').filter(Boolean).length < 3

/**
 * A region's full ancestry ids, self-inclusive (self → parent → … → country),
 * walked up the `parent` links. Replaces the feed's `breadcrumbs` chain now that
 * the wholesale regions dict carries every parent link. A `seen` guard stops a
 * malformed cycle from looping forever.
 */
export const ancestorIds = <T extends RegionTreeNode>(
  index: RegionIndex<T>,
  id: number,
): number[] => {
  const chain: number[] = []
  const seen = new Set<number>()
  let current: number | null | undefined = id

  while (current != null && !seen.has(current)) {
    seen.add(current)
    chain.push(current)
    current = index.byId.get(current)?.parent
  }

  return chain
}

/**
 * A region's ancestry as slugs, self-inclusive and nearest first (self → parent → … →
 * country). This is what a camera climbs when it cannot frame the region it was given:
 * `boundsUnder` drops placeless points, so a region whose only classes are online has no
 * bounds, and framing it moves nothing. Just the slug when the tree does not hold it, as
 * `ancestorIds` does with an id.
 */
export const ancestorSlugs = <T extends RegionTreeNode>(nodes: T[], slug: string): string[] => {
  const index = indexRegions(nodes)
  const node = index.bySlug.get(slug)

  if (!node) return [slug]

  return ancestorIds(index, node.id)
    .map((id) => index.byId.get(id)?.slug)
    .filter((ancestor): ancestor is string => ancestor != null)
}

/**
 * Every region id at or below `regionId`: the region itself plus all descendants
 * (self-inclusive, so a leaf yields just `{regionId}`). This drives the region
 * *filter*. An event is "under" the selection when its own region id is in this
 * set. It descends the tree from `regionId` (via a one-pass parent→children index),
 * instead of re-walking every node's ancestry, so it runs in O(regions), not
 * O(regions·depth).
 */
export const subtreeIds = <T extends RegionTreeNode>(
  index: RegionIndex<T>,
  regionId: number,
): Set<number> => {
  const childrenByParent = new Map<number, number[]>()

  for (const node of index.byId.values()) {
    if (node.parent == null) continue
    const siblings = childrenByParent.get(node.parent)

    if (siblings) siblings.push(node.id)
    else childrenByParent.set(node.parent, [node.id])
  }

  const ids = new Set<number>([regionId])
  const stack = [regionId]

  for (let current = stack.pop(); current !== undefined; current = stack.pop()) {
    for (const child of childrenByParent.get(current) ?? []) {
      if (!ids.has(child)) {
        ids.add(child)
        stack.push(child)
      }
    }
  }

  return ids
}

/** Events whose ancestry includes `regionId` (i.e. that fall under that region). */
export const eventsUnder = <T extends GeoEvent>(events: T[], regionId: number): T[] =>
  events.filter((event) => event.ancestorIds.includes(regionId))

/** Number of events under a region. */
export const countUnder = (events: GeoEvent[], regionId: number): number =>
  eventsUnder(events, regionId).length

/** Bounding box of the located events under a region, or `null` if none are located. */
export const boundsUnder = (events: GeoEvent[], regionId: number): BBox | null =>
  boundsOfPoints(
    eventsUnder(events, regionId)
      .map((event) => event.point)
      .filter((point): point is Position => point !== null),
  )

/** The events under a region, split into the buckets a region view renders. */
export type RegionPartition<T> = {
  /** Located events grouped by the direct child whose subtree contains them. */
  byChild: Map<number, T[]>
  /** Located events attached to the region itself, below no child. */
  direct: T[]
  /** Every online event under the region, for the roll-up (belongs to no child). */
  online: T[]
}

/**
 * Splits the events under `regionId` into its region view's buckets in a single
 * O(events) pass — replacing a per-child `countUnder` (O(children × events)):
 *
 * - `byChild` — located events keyed by the direct child (`childIds`) whose
 *   subtree holds them (the caller cards a child from its bucket size).
 * - `direct` — located events hanging off the region itself (for a childless
 *   leaf, `childIds: []`, this is every located event under it).
 * - `online` — every online event under the region, surfaced via the roll-up.
 *
 * A located event's ancestry meets `childIds` in exactly one place (the hierarchy
 * is a tree), so its attribution is unambiguous.
 */
export const partitionUnder = <T extends GeoEvent>(
  events: T[],
  regionId: number,
  childIds: number[],
): RegionPartition<T> => {
  const byChild = new Map<number, T[]>(childIds.map((id) => [id, []]))
  const direct: T[] = []
  const online: T[] = []

  for (const event of events) {
    if (!event.ancestorIds.includes(regionId)) continue

    if (event.online) {
      online.push(event)
      continue
    }

    const childId = event.ancestorIds.find((id) => byChild.has(id))
    const bucket = childId === undefined ? direct : byChild.get(childId)

    bucket?.push(event)
  }

  return { byChild, direct, online }
}
