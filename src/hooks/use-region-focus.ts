import type { Feature, MultiPolygon, Polygon, Position } from 'geojson'
import type { RegionNode } from '@/types'

import { useEffect, useMemo, useState } from 'react'
import { useLocation } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { create } from 'zustand'

import { regionsQuery } from '@/config/api'
import { resolveStack } from '@/lib/shape/path'

// shortcut: the region-focus prototype's switches, set by the Ladle story; drop the store once
// the owner picks a treatment, keeping only the chosen one.
export type RegionFocusOptions = {
  /** What marks the place itself: a faint brand tint, a line round it, or both. */
  highlight: 'none' | 'tint' | 'outline' | 'both'
  /** Keep the country's or state's focus on the cities and classes inside it. */
  carry: boolean
  /** What happens to the markers outside it. */
  markers: 'normal' | 'dim' | 'shrink' | 'hide'
  /** What happens to the map outside it. */
  outside: 'normal' | 'subtle' | 'fade' | 'strong'
  /** What a country's or state's page fits the camera to: its classes, or its whole shape. */
  frame: 'events' | 'shape'
  /** Where a country's shape comes from: Mapbox's free tileset, or the Natural Earth stand-in. */
  countryShapes: 'mapbox' | 'natural-earth'
}

export const REGION_FOCUS_OFF: RegionFocusOptions = {
  highlight: 'none',
  carry: false,
  markers: 'normal',
  outside: 'normal',
  frame: 'events',
  countryShapes: 'mapbox',
}

export const useRegionFocusOptions = create<RegionFocusOptions>(() => REGION_FOCUS_OFF)

/** The country or state the map gives its focus to. A city or a venue never takes it. */
export type RegionFocus = {
  id: number
  slug: string
  name: string
  level: 'country' | 'region'
  /** ISO 3166-1 alpha-2, upper case: a country's slug is its code (sydevs/SahajCloud#1341). */
  countryCode: string
}

const focusable = (node: RegionNode): node is RegionNode & { level: 'country' | 'region' } =>
  node.level === 'country' || node.level === 'region'

/**
 * The focus for a route: its deepest country or state. Without `carry`, only while that place is
 * itself the deepest place on the route and no class is open over it.
 */
export function regionFocusFor(
  pathname: string,
  tree: RegionNode[] | undefined,
  carry: boolean,
): RegionFocus | null {
  if (!tree?.length) return null

  const stack = resolveStack(pathname)
  const byId = new Map(tree.map((node) => [node.id, node]))
  const chain: RegionNode[] = []

  // Walked down the route, so a slug two places share (a Victoria state, a Victoria city) is
  // read under the parent the route names.
  for (const entry of stack) {
    if (entry.kind !== 'region') continue
    const parent = chain.at(-1)
    const node =
      tree.find((n) => n.slug === entry.slug && (parent ? n.parent === parent.id : !n.parent)) ??
      tree.find((n) => n.slug === entry.slug)

    if (node) chain.push(node)
  }

  const deepest = chain.at(-1)

  if (!deepest) return null
  if (!carry && (!focusable(deepest) || stack.some((entry) => entry.kind === 'event'))) return null

  const place = [...chain].reverse().find(focusable)

  if (!place) return null

  let root: RegionNode | undefined = place

  while (root?.parent) root = byId.get(root.parent)
  if (!root || !/^[a-z]{2}$/i.test(root.slug)) return null

  return {
    id: place.id,
    slug: place.slug,
    name: place.name ?? place.slug,
    level: place.level,
    countryCode: root.slug.toUpperCase(),
  }
}

export function useRegionFocus(): RegionFocus | null {
  const { pathname } = useLocation()
  const carry = useRegionFocusOptions((s) => s.carry)
  const { data: tree } = useQuery(regionsQuery())

  return useMemo(() => regionFocusFor(pathname, tree, carry), [pathname, tree, carry])
}

export type Shape = Feature<Polygon | MultiPolygon, { iso: string; level: string; name?: string }>

// shortcut: Natural Earth stand-in shapes for the demo atlas only; production needs a real source
// (our own tileset, SahajCloud polygons, or a Mapbox Boundaries licence) before this ships.
let shapes: Promise<Shape[]> | undefined
let loaded: Shape[] | undefined
const loadShapes = () =>
  (shapes ??= import('@/mocks/region-shapes.json').then(
    (module) => (loaded = (module.default as unknown as { features: Shape[] }).features),
  ))

/** The stand-in shapes, once their file has loaded; it starts loading the first time it is wanted. */
export function useRegionShapes(wanted: boolean): Shape[] | undefined {
  const [all, setAll] = useState(loaded)

  useEffect(() => {
    if (!wanted || all) return
    let live = true

    void loadShapes().then((ready) => live && setAll(ready))

    return () => {
      live = false
    }
  }, [wanted, all])

  return wanted ? all : undefined
}

/** A place's own shape: a country's by its code, a state's by its name as well. */
export const shapeOf = (
  all: Shape[],
  place: { countryCode: string; level: string; name: string },
): Shape | undefined =>
  all.find(
    (shape) =>
      shape.properties.iso === place.countryCode &&
      shape.properties.level === place.level &&
      (place.level === 'country' || shape.properties.name === place.name),
  )

/** The stand-in shape for a focus; undefined until its file loads, and where it has none. */
export function useRegionShape(focus: RegionFocus | null, wanted: boolean): Shape | undefined {
  const all = useRegionShapes(wanted)

  return useMemo(() => (focus && all ? shapeOf(all, focus) : undefined), [focus, all])
}

type Bbox = [number, number, number, number]

const outerRings = (shape: Shape) =>
  shape.geometry.type === 'Polygon'
    ? [shape.geometry.coordinates[0]]
    : shape.geometry.coordinates.map((polygon) => polygon[0])

const ringBox = (ring: Position[]): Bbox =>
  ring.reduce<Bbox>(
    ([w, s, e, n], [x, y]) => [Math.min(w, x), Math.min(s, y), Math.max(e, x), Math.max(n, y)],
    [Infinity, Infinity, -Infinity, -Infinity],
  )

const joined = ([w, s, e, n]: Bbox, [w2, s2, e2, n2]: Bbox): Bbox => [
  Math.min(w, w2),
  Math.min(s, s2),
  Math.max(e, e2),
  Math.max(n, n2),
]

const boxArea = ([w, s, e, n]: Bbox) => (e - w) * (n - s)

/**
 * What a place framed by its shape fits: the parts of it its classes reach, or its largest part
 * where it has none. The whole shape would frame France with Guiana and Réunion, and the United
 * States from the Aleutians round the world.
 */
export function shapeFrame(shape: Shape, classes: Bbox | null): Bbox {
  const parts = outerRings(shape).map(ringBox)
  const reached = classes
    ? parts.filter(
        ([w, s, e, n]) => w <= classes[2] && classes[0] <= e && s <= classes[3] && classes[1] <= n,
      )
    : []

  return reached.length
    ? reached.reduce(joined)
    : parts.reduce((a, b) => (boxArea(b) > boxArea(a) ? b : a))
}

const WORLD: Position[] = [
  [-180, -85],
  [180, -85],
  [180, 85],
  [-180, 85],
  [-180, -85],
]

const signedArea = (ring: Position[]) =>
  ring.reduce((sum, [x1, y1], i) => {
    const [x2, y2] = ring[(i + 1) % ring.length]

    return sum + (x2 - x1) * (y2 + y1)
  }, 0)

/**
 * The world with the shape cut out, for the wash outside it. Each hole winds against the world's
 * ring, which is how Mapbox tells a hole from a second polygon.
 */
export function outsideOf(shape: Shape): Feature<Polygon> {
  const worldWinding = Math.sign(signedArea(WORLD))
  const holes = outerRings(shape).map((ring) =>
    Math.sign(signedArea(ring)) === worldWinding ? [...ring].reverse() : ring,
  )

  return {
    type: 'Feature',
    properties: {},
    geometry: { type: 'Polygon', coordinates: [WORLD, ...holes] },
  }
}
