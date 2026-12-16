import type z from 'zod'

/**
 * A zod shape that may name only fields `T` declares. `satisfies PartialZodShape<T>` on a shape
 * literal is how every schema mirroring a generated `./payload/` type is held to it. It pins NAMES,
 * never value types: a schema is often looser on purpose, and says why where it is.
 *
 * ⚠ **zod's own `satisfies z.ZodType<T>` cannot stand in here**, and neither can
 * `z.ZodType<Partial<T>>`: the first pins the whole output type, which every shape fails by design
 * (each is the subset a `select` asks for), and the second admits an undeclared field name.
 *
 * ⚠ It compares against a checked-in snapshot, so it only fires once the resync has been RUN
 * (#191). ⚠ An index signature accepts any name, so a type carrying one gets an unsatisfiable shape.
 */
export type PartialZodShape<T> = string extends keyof T
  ? { '⚠ This type has an index signature, so it can pin no field name.': never }
  : Partial<Record<keyof T, z.ZodTypeAny>>
