/**
 * The readiness marker's wire shape, taken from SahajCloud rather than restated (`lib/readiness.ts`
 * writes it). The generated type carries the field descriptions; what it cannot carry is why this
 * repo writes them.
 *
 * `routing` is the point of the whole exercise: reading it off the rendered page rather than from
 * the client's own report is what makes routing *server-attested*. It is the URL shape the widget
 * uses, which is why a mount that degraded to memory routing still reports its configured shape
 * and says so through `urlWritable` instead — a canonical URL is built from the shape, and whether
 * this mount can carry one at all is the other two fields' job.
 *
 * ⚠ **`tooSmall` is absent until the inline view has measured its box**, which is a lazy chunk and
 * a frame after the mount is attested: a verifier that needs the answer waits for the key, not the
 * attribute. SahajCloud's verifier reads it to warn the client (sydevs/SahajCloud#1264).
 */
import type { RoutingMode } from '@/loader/config'
import type { ReadinessMarker } from '@/types/payload/payload-types'

export type { ReadinessMarker }

/** The box while the widget is too small for it, `null` while it fits. */
export type Fit = Exclude<ReadinessMarker['tooSmall'], undefined>

/** What the mount attests, which the entry measures once. */
export type MountAttestation = Omit<ReadinessMarker, 'v' | 'tooSmall'>

/**
 * The marker's routing modes, pinned to the loader's own union in both directions.
 *
 * SahajCloud generates `routing` as a widened copy of `RoutingMode`, so the two drift silently: a
 * mode added upstream is attested by nothing here, and one added here is attested as a value the
 * verifier has no case for. Each `Pick` fails its `K extends keyof T` constraint the moment either
 * side gains or renames a member. `src/types/report.ts`'s pin carries why it is exported and why
 * it fires only after a resync.
 */
export type PinnedToSahajCloud = [
  Pick<Record<RoutingMode, true>, ReadinessMarker['routing']>,
  Pick<Record<ReadinessMarker['routing'], true>, RoutingMode>,
]
