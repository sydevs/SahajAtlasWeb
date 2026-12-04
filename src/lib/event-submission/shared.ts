/**
 * The primitives the rest of the flow shares: the two formats a draft's own date and time
 * fields are written in, and the leaf algebra the patch and the live preview both compare with.
 */

import z from 'zod'

const ISO_DATE = z.iso.date()
const ISO_MINUTE = z.iso.time({ precision: -1 })

/** A real calendar day written `YYYY-MM-DD`: `2026-02-30` is refused, not rolled into March. */
export const isDate = (value: string): boolean => ISO_DATE.safeParse(value).success

/** A time of day written `HH:MM`, from `00:00` to `23:59`. */
export const isTime = (value: string): boolean => ISO_MINUTE.safeParse(value).success

/** A blank optional field is `null`, which is how a correction clears a value. */
export const text = (value: string): string | null => value.trim() || null

export const isGroup = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value) && !('root' in value)

export const same = (a: unknown, b: unknown) =>
  JSON.stringify(a ?? null) === JSON.stringify(b ?? null)

/** Drops absent and `null` leaves, and any group left empty. */
export const compact = <T extends Record<string, unknown>>(patch: T): T =>
  Object.fromEntries(
    Object.entries(patch).flatMap(([key, value]) => {
      if (value === undefined || value === null) return []
      if (isGroup(value)) {
        const inner = compact(value)

        return Object.keys(inner).length > 0 ? [[key, inner]] : []
      }

      return [[key, value]]
    }),
  ) as T
