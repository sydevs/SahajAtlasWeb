import z from 'zod'

import { RegistrationQuestionNameSchema } from './event'

/** Why a name was refused, as the issue's message, so the form can say which (`RegistrationForm`). */
export type NameRefusal = 'short' | 'digits' | 'symbols'

// `abort`: one reason at a time, the most specific first.
const refuse = (message: NameRefusal) => ({ message, abort: true })

// Letters in any script, with the marks some scripts write them with (Devanagari's vowel signs),
// and the spaces, hyphens, apostrophes and full stops names carry ("O'Brien", "Jr.").
const NAME = z
  .string()
  .refine((name) => !/\p{N}/u.test(name), refuse('digits'))
  .refine((name) => /^[\p{L}\p{M}\s'’.-]*$/u.test(name), refuse('symbols'))
  .refine((name) => name.trim().length >= 3, refuse('short'))

export const RegistrationSchema = z.object({
  startingAt: z.coerce.date(),
  name: NAME,
  email: z.string().email(),
  // Answers keyed by the event's enabled questions. Keys are constrained to the
  // EVENT_REGISTRATION_QUESTIONS contract and values must be strings — mirroring
  // SahajCloud's server-side validation, which 400s a non-conforming payload.
  // `partialRecord`, not `record`: an event enables a SUBSET of the questions, and
  // zod's `record` over an enum key requires every member.
  questions: z.partialRecord(RegistrationQuestionNameSchema, z.string()).optional(),
  // The mailing-list opt-in. Offered only where the event's `offersMailingList` is true, so
  // an absent value and `false` both mean no.
  subscribe: z.boolean().optional(),
})

export type Registration = z.infer<typeof RegistrationSchema>

/**
 * What the FORM holds, which is not what a submission is: `startingAt` is typed `unknown` until
 * the coercion runs, so react-hook-form's field values are the schema's INPUT and only
 * `handleSubmit` sees a `Date`. Drop the distinction and the resolver stops type-checking.
 */
export type RegistrationInput = z.input<typeof RegistrationSchema>
