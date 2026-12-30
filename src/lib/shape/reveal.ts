import { isoCountryCode } from './country'

// How much of the search results list is revealed. A presentation concern, so it stays out of
// `filtersToParams`/`filtersKey`/`activeFilterCount`, out of the events query key (a count there
// would refetch per press) and out of the URL: paging is a reading position, not a destination,
// and a reload starts at the first page. It lives in `useResultsReveal` (`src/config/store.ts`).

// The distance cut is a segment boundary here, not a filter: reaching the distant events takes an
// explicit press, and that press is the list's only distance affordance.

/** Events within this many km of the searched place are the "nearby" segment. */
export const NEARBY_KM = 300

/**
 * The nearby limit for an event in a different country from the searched one: half the regular
 * cut.
 *
 * Distance alone is a poor proxy for reachability across a border. Someone searching Lille does
 * not want Belgian and Dutch classes ahead of French ones 250 km away, and the further out the
 * ranking goes, the more of it is foreign. Halving the limit keeps genuinely local cross-border
 * results (a Basel search still reaches Germany) and pushes the rest into the distant segment,
 * where one press still reveals them. It applies only when both countries are known: an event
 * with no address country is never demoted on a fact we do not have.
 */
export const FOREIGN_NEARBY_KM = NEARBY_KM / 2

/** Rows revealed per press — also the first page. */
export const PAGE_SIZE = 25

/** The first page's row count — where every result set starts. @alias */
export const DEFAULT_REVEAL = PAGE_SIZE

// Why 400: the deepest list actually profiled smooth, rounded to a whole page. In the real vaul
// drawer at 6x CPU throttle over one 40px-per-frame scroll — 331 rows / 7,331 DOM nodes, fully
// revealed: median 8.3ms, p95 17.4ms, 0/100 frames >32ms; 50 rows / 1,079 nodes, actively paging:
// median 38.4ms, p95 175ms, 71/100 frames >32ms, the jank being the reveal's own `useTransition`.

// Six times the DOM scrolled BETTER: rendering a card costs, owning one does not. So windowing
// here is a likely regression, not a measured one (issue #98) — a virtualizer re-renders cards as
// they enter the viewport, and `content-visibility: auto`, which defers the same per-row work,
// made this list worse (p95 36→59ms, worst frame 61→307ms, against that run's own 36ms baseline).

/**
 * A hard ceiling on the revealed count: 16 presses' worth of rows, and the bound on `rows.length`
 * whichever segments are showing — `reveal.test.ts` ratchets it.
 *
 * **Why a ceiling at all: DOM hygiene in a page we do not own.** Every revealed row renders
 * unvirtualized, and dropping the fetcher's nearest-50 slice left nothing else bounding it — the
 * count is session state rather than a URL param, so no link jumps straight to a huge one, but
 * nothing else stands between a long session and a commit that builds the whole matching feed. The
 * old 1,000 rows produced about 22,000 nodes, where 400 produce about 8,900; that budget is ours,
 * not an external standard, since Lighthouse's DOM audit warns an order of magnitude lower.
 */
export const MAX_REVEAL = PAGE_SIZE * 16

// The cost sits at the other end, and it is the honest trade: a search with more than
// `MAX_NEARBY_REVEAL` nearby matches and a distant segment stops at 300 nearby rows, not 400. Some
// tail is unreachable at any finite ceiling; this makes it the far end of one segment, rather than
// the whole of the other.

/**
 * A ceiling on the nearby segment alone: 12 pages, applied only while there is a distant segment
 * to reserve the remaining 4 for. It must stay STRICTLY below `MAX_REVEAL` (issue #129).
 *
 * With enough nearby matches to reach `MAX_REVEAL` on their own, no press could add a distant row
 * without dropping a nearby one: `more` went null, the control unmounted, and everything past the
 * distance boundary became unreachable for that search — acknowledged only by the `sr-only` live
 * region, still counting to a total nothing could show. Reserving headroom fixes that **by
 * construction**: nearby paging stops with budget unspent, so the crossing press always has room.
 */
export const MAX_NEARBY_REVEAL = PAGE_SIZE * 12

/**
 * The identity of a result set, for `useResultsReveal`: a reveal belongs to the set it was made
 * against, so when this changes — a new place, an edited filter, a language switch — the list goes
 * back to its first page. Derived, not reset imperatively, so no call site that changes one of
 * those inputs can forget to clear the reveal.
 *
 * Built from the events query key rather than re-deriving its parts, so the two notions of "the
 * same search" cannot drift. That key already quantizes the centre (small map moves must not count
 * as a new search) and folds in the filters and locale.
 */
export const revealKey = (queryKey: readonly unknown[]): string =>
  // This uses `JSON.stringify`, not `join`. The key carries `filtersKey`, which embeds
  // raw URL values (a region slug, language tokens). Any separator those can contain
  // would let two different result sets collide on one key, and a collision hands one
  // search's reveal count to another. Structural encoding has no separator to forge.
  JSON.stringify(queryKey)

/**
 * The minimum an event needs for the distance segmentation below: its distance from
 * the search point, and the country it sits in. This type is structural, not
 * `EventSlim`, so this module stays free of the entity types, like the comparators in
 * `event.ts`.
 */
type Segmentable = { distance?: number; address?: { country?: string | null } | null }

/**
 * How far a class may be from a searched place and still count as nearby: half the cut for a
 * class across a border, the full cut otherwise. Both countries must be known to demote anything,
 * so a class with no address country (every online one) is judged on distance alone, rather than
 * on a fact we do not have. `isoCountryCode` lets a malformed CMS value degrade to unknown.
 */
const nearbyLimitKm = (event: Segmentable, searchCountry?: string): number => {
  const country = isoCountryCode(event.address?.country)

  return searchCountry && country && country !== searchCountry ? FOREIGN_NEARBY_KM : NEARBY_KM
}

/** Nearby, by the list's own rule. A class with no distance (online, or no point) always is. */
export const isNearby = (event: Segmentable, searchCountry?: string): boolean =>
  event.distance === undefined || event.distance <= nearbyLimitKm(event, searchCountry)

/**
 * The classes as their list shows them. A distance from the map's centre orders the list and names
 * no place the visitor chose ("5,652 km away" read as "from you"), so only a searched point's stays.
 */
export const keepSearchedDistances = <T extends Segmentable>(
  events: T[],
  searched: boolean,
): T[] => (searched ? events : events.map((event) => ({ ...event, distance: undefined })))

/**
 * Which control the foot of the list should offer next.
 *
 * `'farther'` covers both reaching the distant segment and every page within it. Once
 * the reader has asked for distant events, everything further down the list is one.
 * So the button keeps saying so, instead of reverting to a bare "Show more" that would
 * quietly stop describing what it fetches.
 */
export type RevealMore =
  /** More rows left in the nearby segment — "show more". */
  | 'more'
  /** Reaching, or paging through, the distant segment — "show distant events". */
  | 'farther'

export type Reveal<T> = {
  /** The rows to render — the revealed slice of the active segment(s). */
  rows: T[]
  /** What the button offers, or `null` when everything is revealed. */
  more: RevealMore | null
  /**
   * The reveal state a press moves to. This is `null` exactly when `more` is, so the
   * caller cannot reach for a reveal the list is not offering. It always holds
   * strictly more rows than are on screen, so no press can be a no-op.
   */
  next: { shown: number; showAll: boolean } | null
  /**
   * Every match, across both segments, not just the one on screen. The list counts up
   * to this value ("showing 60 of 100"). It has to include the distant segment, or the
   * count reads "60 of 60" at the very moment the only control offers 40 more.
   */
  total: number
  /**
   * The boundary the empty state should name: the smallest limit actually applied, so the
   * sentence stays true. "No classes within 300 km" is a lie when a cross-border match sits at
   * 200 km and the 150 km foreign limit is what excluded it; "within 150 km" holds either way,
   * because an empty nearby segment means nothing cleared either limit.
   */
  nearbyKm: number
}

/**
 * Slices the sorted matches to what is revealed, and works out what the button does next.
 *
 * The order of operations is filter, then sort, then **segment, then slice**: the caller sorts the
 * FULL matching set, so its order ranks all the matches rather than an arbitrary nearest-N, and
 * this splits the result into the nearby and far segments, preserving that order within each.
 * Paging is clamped at the segment boundary, so a press can never roll silently past "nearby" into
 * events a thousand km away. Without a searched place there is no meaningful distance cut, so
 * everything is one segment; `searchCountry` (the geocoder's `?cc`) tightens the boundary to
 * `FOREIGN_NEARBY_KM`, and without it every event is judged on distance alone.
 */
export function revealRows<T extends Segmentable>(
  sorted: T[],
  {
    shown,
    showAll,
    searched,
    searchCountry,
  }: { shown: number; showAll: boolean; searched: boolean; searchCountry?: string },
): Reveal<T> {
  const limitFor = (event: T) => nearbyLimitKm(event, searchCountry)
  const isNear = (event: T) => isNearby(event, searchCountry)
  const near = searched ? sorted.filter(isNear) : sorted
  const far = searched ? sorted.filter((event) => !isNear(event)) : []
  // This is the smallest limit any excluded event was held to. It is what the empty
  // state can name without lying (see `nearbyKm` on the return type).
  const nearbyKm = far.some((event) => limitFor(event) === FOREIGN_NEARBY_KM)
    ? FOREIGN_NEARBY_KM
    : NEARBY_KM

  // The nearby segment gets its own ceiling whenever something sits past the
  // boundary, so paging through it always stops with budget left for the crossing —
  // see `MAX_NEARBY_REVEAL`. With no distant segment, there is nothing to reserve
  // for, and the list keeps the full ceiling.
  const nearRevealable = far.length > 0 ? near.slice(0, MAX_NEARBY_REVEAL) : near

  // Before the distant segment is revealed, the list is the nearby one, so the slice
  // below clamps at the boundary for free. No press can overshoot it.
  const active = showAll ? [...nearRevealable, ...far] : nearRevealable
  // This clamps here, instead of at the call site, so the ceiling holds for every
  // caller.
  const rows = active.slice(0, Math.min(shown, MAX_REVEAL))

  // Everything below reasons about `rows.length`, what is actually on screen, never the requested
  // count: the two diverge whenever the nearby segment is shorter than the count, so a count of
  // 99999 renders the 50 nearby matches, not `MAX_REVEAL` of them. Ceiling-gating on the raw count
  // would then hide the control while a whole distant segment sat unreached.
  const revealed = rows.length
  // Every match, both segments. `near` and `far` partition `sorted`, so this is what
  // the list counts up to, whether or not the distant segment is showing yet.
  const total = sorted.length
  // Every match this list can put on screen: `total` less the nearby tail the reserve holds back.
  // The two count different things — the announcement counts matches, `next` counts rows — and
  // this is what keeps a stored count describing rows that exist rather than pointing past the end
  // of the list. It does not keep a press non-empty; only the strict reserve does that.
  const reachable = nearRevealable.length + far.length

  // Whether the active segment(s) have anything left. `false` does not mean the list
  // has ended. The crossing into the distant segment may still be on offer, and the
  // reserve above guarantees the ceiling has left room for it.
  const hasMoreActive = revealed < Math.min(active.length, MAX_REVEAL)
  // The one press that changes which segments are active. It is never automatic (see
  // `auto` in `DynamicEventsList`). The distance boundary is crossed on purpose.
  const crossing = !showAll && far.length > 0

  // Rows still to come. `'farther'` once the distant segment is involved, either because this
  // press reaches it or because it is already showing and everything below is distant; `null` only
  // when nothing is left that a press could reveal, since offering a press the clamp would undo is
  // the one thing worse than stopping.
  const more: RevealMore | null = hasMoreActive
    ? showAll
      ? 'farther'
      : 'more'
    : crossing
      ? 'farther'
      : null

  return {
    rows,
    more,
    // Reaching the distant segment continues the count, instead of resetting it. The
    // rows already read stay on screen, and the distant ones append below them.
    next: more
      ? {
          shown: Math.min(revealed + PAGE_SIZE, reachable, MAX_REVEAL),
          showAll: showAll || more === 'farther',
        }
      : null,
    total,
    nearbyKm,
  }
}
