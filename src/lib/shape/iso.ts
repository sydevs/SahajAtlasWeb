import z from 'zod'

const ISO_DATE = z.iso.date()
const ISO_MINUTE = z.iso.time({ precision: z.TimePrecision.Minute })

/** A real calendar day written `YYYY-MM-DD`: `2026-02-30` is refused, not rolled into March. */
export const isDate = (value: string): boolean => ISO_DATE.safeParse(value).success

/** A time of day written `HH:MM`, from `00:00` to `23:59`. */
export const isTime = (value: string): boolean => ISO_MINUTE.safeParse(value).success
