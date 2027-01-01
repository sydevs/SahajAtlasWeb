/**
 * The readiness marker's wire shape, taken from SahajCloud rather than restated. The generated
 * type carries the field descriptions; `lib/embed-report/marker.ts`, which writes the marker, carries why.
 */
import type { RoutingMode } from '@/loader/config'
import type { ReadinessMarker } from '@/types/payload/payload-types'

export type { ReadinessMarker }

/**
 * The box while the widget is too small for it, `null` while it fits.
 *
 * ⚠ Absent from the marker until the inline view has measured, so a verifier waits for the key
 * rather than for the attribute (sydevs/SahajCloud#1264).
 */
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
 *
 * @typecheckOnly
 */
export type PinnedToSahajCloud = [
  Pick<Record<RoutingMode, true>, ReadinessMarker['routing']>,
  Pick<Record<ReadinessMarker['routing'], true>, RoutingMode>,
]
