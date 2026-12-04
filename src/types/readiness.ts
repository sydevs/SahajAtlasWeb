import type { RoutingMode } from '@/loader/config'
import type { ReadinessMarker } from '@/types/payload/payload-types'

/**
 * What the readiness marker attests, as SahajCloud generates it (`lib/readiness.ts` writes it).
 *
 * Every field is read by the verifier, so none of them is decorative. The generated type carries
 * SahajCloud's own field descriptions; what it cannot carry is why this repo writes them.
 *
 * `routing` is the point of the whole exercise: reading it off the rendered page rather than from
 * the client's own report is what makes routing *server-attested*. It is the URL shape the widget
 * uses, which is why a mount that degraded to memory routing still reports its configured shape
 * and says so through `urlWritable` instead — a canonical URL is built from the shape, and whether
 * this mount can carry one at all is the other two fields' job.
 *
 * `tooSmall` is the element's box while it is too small for the inline atlas and shows only its
 * heading and "Expand map" (`views/InlineEmbedView/fit.ts`). A working widget in a box nobody can
 * browse in is still worth telling the client about.
 * ⚠ **Absent until the inline view has measured its box**, which is a lazy chunk and a frame after
 * the mount is attested: a verifier that needs the answer waits for the key, not the attribute.
 * SahajCloud's verifier reads it to warn the client (sydevs/SahajCloud#1264).
 */
export type { ReadinessMarker }

/** The box while the widget is too small for it, `null` while it fits. */
export type Fit = Exclude<ReadinessMarker['tooSmall'], undefined>

/** What the mount attests, which the entry measures once. */
export type MountAttestation = Omit<ReadinessMarker, 'v' | 'tooSmall'>

/**
 * The marker's routing modes, pinned to the loader's own union in both directions.
 *
 * SahajCloud generates `routing` as a widened copy of `RoutingMode`, so the two drift silently: a
 * mode added upstream parses into a field no caller here can produce, and one added here is
 * attested as a value the verifier has no case for. Each `Pick` fails to satisfy
 * `K extends keyof T` the moment either side gains or renames a member.
 *
 * Exported because nothing consumes it — the type-checker reading it IS the check, and an
 * unexported one would fail `noUnusedLocals` instead of the drift it is watching for. Like every
 * pin against `src/types/payload/`, it compares against a checked-in snapshot, so it fires only
 * once the resync has been run.
 */
export type PinnedToSahajCloud = [
  Pick<Record<RoutingMode, true>, ReadinessMarker['routing']>,
  Pick<Record<ReadinessMarker['routing'], true>, RoutingMode>,
]
