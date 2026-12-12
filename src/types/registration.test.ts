import { describe, it, expect } from 'vitest'

import { RegistrationSchema } from './registration'

const base = { startingAt: '2026-07-04T09:30:00Z', name: 'Jane Doe', email: 'jane@example.com' }

describe('RegistrationSchema', () => {
  it('parses a valid registration and coerces the start date', () => {
    const parsed = RegistrationSchema.parse(base)

    expect(parsed.startingAt).toBeInstanceOf(Date)
  })

  it('accepts accented names', () => {
    const parsed = RegistrationSchema.parse({ ...base, name: 'José Müller' })

    expect(parsed.name).toBe('José Müller')
  })

  it.each(['Анна Петрова', 'अनिल कुमार', "Seán O'Brien", 'Martin Luther King Jr.', '李明', 'Li'])(
    'accepts %s',
    (name) => {
      expect(RegistrationSchema.parse({ ...base, name }).name).toBe(name)
    },
  )

  it.each([
    ['Agent007', 'symbols'],
    ['A1', 'symbols'],
    ['Jane @ Doe', 'symbols'],
    // The one case that fails both checks, so it is what pins `abort` on the first.
    ['9', 'symbols'],
    ['J', 'short'],
    ['  ', 'short'],
    ['...', 'short'],
    ['- -', 'short'],
  ])('refuses %j as %s, and says only that', (name, reason) => {
    const result = RegistrationSchema.safeParse({ ...base, name })

    expect(result.error?.issues.map((issue) => issue.message)).toEqual([reason])
  })

  it('rejects an invalid email', () => {
    expect(() => RegistrationSchema.parse({ ...base, email: 'not-an-email' })).toThrow()
  })
})

// The `questions` payload must match SahajCloud's EVENT_REGISTRATION_QUESTIONS
// contract (keys ∈ the known names, string values). A non-conforming payload 400s
// server-side, so we reject it client-side too rather than let it reach the wire.
describe('RegistrationSchema questions', () => {
  it('accepts answers keyed by enabled question names', () => {
    const parsed = RegistrationSchema.parse({
      ...base,
      questions: { experience: 'A little', referral: 'A friend' },
    })

    expect(parsed.questions).toEqual({ experience: 'A little', referral: 'A friend' })
  })

  it('accepts an empty-string answer for an enabled-but-unanswered question', () => {
    // The form submits '' for enabled-but-blank fields. SahajCloud accepts it and
    // drops the blank from the notification email.
    expect(RegistrationSchema.parse({ ...base, questions: { aspirations: '' } }).questions).toEqual(
      { aspirations: '' },
    )
  })

  it('omits questions entirely when the event enables none', () => {
    expect(RegistrationSchema.parse(base).questions).toBeUndefined()
  })

  it('rejects a key outside EVENT_REGISTRATION_QUESTIONS', () => {
    expect(() =>
      RegistrationSchema.parse({ ...base, questions: { priorExperience: 'A little' } }),
    ).toThrow()
  })

  it('rejects a non-string answer value', () => {
    expect(() => RegistrationSchema.parse({ ...base, questions: { questions: 2 } })).toThrow()
  })
})
