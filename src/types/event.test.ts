import { describe, it, expect } from 'vitest'

import {
  AgnosticFeedEventSchema,
  EventDocSchema,
  EventSchema,
  EventSlimSchema,
  EventTitleSchema,
  FeedEventSchema,
  REGISTRATION_QUESTION_NAMES,
  RegistrationQuestionNameSchema,
  RegistrationQuestionsSchema,
} from './event'

import { enabledQuestions } from '@/lib/shape'
import { mockEvent, mockEventSlim, mockEventSlimList } from '@/mocks/events'

// The fetchers parse every response through these schemas (src/config/api/fetch.ts),
// so a SahajCloud shape change should surface here as a parse error, not a runtime
// crash deep in the UI. We reuse the Ladle mocks (typed against the same schemas)
// as the happy-path fixtures and add a raw-wire payload to prove date coercion.

describe('EventSlimSchema', () => {
  it('parses the slim list fixtures', () => {
    expect(EventSlimSchema.array().parse(mockEventSlimList)).toHaveLength(mockEventSlimList.length)
  })

  it('coerces ISO date strings in the schedule into Date objects', () => {
    const parsed = EventSlimSchema.parse({
      ...mockEventSlim,
      schedule: {
        firstDate: '2026-01-10T09:30:00Z',
        firstDate_tz: 'Europe/London',
        upcomingDates: ['2026-07-04T09:30:00Z'],
      },
    })

    expect(parsed.schedule?.firstDate).toBeInstanceOf(Date)
    expect(parsed.schedule?.upcomingDates?.[0].toISOString()).toBe('2026-07-04T09:30:00.000Z')
  })

  it('rejects an unknown recurrence type', () => {
    expect(() =>
      EventSlimSchema.parse({
        ...mockEventSlim,
        schedule: { ...mockEventSlim.schedule, recurrenceType: 'FORTNIGHTLY' },
      }),
    ).toThrow()
  })

  it('rejects an unknown event type', () => {
    expect(() => EventSlimSchema.parse({ ...mockEventSlim, eventType: 'hybrid' })).toThrow()
  })
})

describe('an all-null schedule group', () => {
  // What SahajCloud sends an inactive listing such as Stirling (event 1505).
  const allNull = { firstDate: null, firstDate_tz: null, recurrenceType: null, upcomingDates: null }

  it.each([
    ['the feed', AgnosticFeedEventSchema, { ...mockEventSlim, schedule: allNull }],
    ['an event read', EventDocSchema, { ...mockEvent, schedule: allNull }],
  ] as const)('reads as no schedule in %s, not one dated 1970', (_, schema, wire) => {
    expect(schema.parse(wire).schedule).toBeNull()
  })
})

describe('FeedEventSchema', () => {
  it('parses a feed event (the geojson feature properties), dropping derived fields', () => {
    const parsed = FeedEventSchema.parse(mockEventSlim)

    expect(parsed.id).toBe(mockEventSlim.id)
    expect('path' in parsed).toBe(false)
  })
})

describe('AgnosticFeedEventSchema', () => {
  it('parses agnostic feed properties and strips the localized title', () => {
    const parsed = AgnosticFeedEventSchema.parse({
      id: 1,
      title: 'stripped',
      eventType: 'offline',
      languages: ['en'],
      region: { id: 9, slug: 'brussels', level: 'city' },
    })

    expect('title' in parsed).toBe(false)
    expect(parsed.eventType).toBe('offline')
    expect(parsed.region.slug).toBe('brussels')
  })
})

describe('EventTitleSchema', () => {
  it('parses an id→title sliver row', () => {
    expect(EventTitleSchema.parse({ id: 5, title: 'Class' })).toEqual({ id: 5, title: 'Class' })
  })

  it('tolerates a null title so one bad row cannot fail the whole titles read', () => {
    expect(EventTitleSchema.parse({ id: 6, title: null }).title).toBeNull()
  })
})

describe('EventSchema', () => {
  it('parses the full event fixture (schedule / region / images / description)', () => {
    const parsed = EventSchema.parse(mockEvent)

    expect(parsed.id).toBe(mockEvent.id)
    expect(parsed.region?.slug).toBe('cambridge')
  })

  // A live-preview proposal for a NEW event carries no region: SahajCloud resolves one from
  // the submission row only when a manager accepts it (#163). Every fetched event still has
  // one, so this tolerance is the preview's, not a relaxed contract for the feed.
  it('parses an event with no region, for the live-preview proposal arm', () => {
    const parsed = EventSchema.parse({ ...mockEvent, region: undefined })

    expect(parsed.region).toBeUndefined()
  })

  it('rejects a missing required field', () => {
    expect(() => EventSchema.parse({ ...mockEvent, title: undefined })).toThrow()
  })
})

// Every CMS-authored href goes through `SafeUrlSchema`. A value it refuses drops to null, so
// the event still reads and the surface renders no link, rather than one nobody can open.
describe('CMS-authored hrefs', () => {
  it.each([
    'javascript:alert(1)',
    'data:text/html,x',
    // A scheme with no `//` is a path relative to the host page, which `new URL` parses happily.
    'http:example.org',
    'https:/classes',
  ])('drops %s', (website) => {
    expect(EventSchema.parse({ ...mockEvent, website }).website).toBeNull()
  })

  it('keeps an http(s) address', () => {
    expect(EventSchema.parse({ ...mockEvent, website: 'http://example.org/classes' }).website).toBe(
      'http://example.org/classes',
    )
  })
})

describe('EventDocSchema images', () => {
  // The real wire shape: `getEvent` selects `filename` (so SahajCloud's virtual
  // `url` resolves) and the dev backend returns a relative `url`. `filename` is
  // not part of the schema — it is dropped — and `url` is retained as-is.
  it('parses an image with filename + relative url, keeping url and dropping filename', () => {
    const parsed = EventDocSchema.parse({
      ...mockEvent,
      images: [
        { id: 2, filename: 'picture-9.jpg', url: '/api/images/file/picture-9.jpg', alt: 'Hall' },
      ],
    })

    expect(parsed.images[0].url).toBe('/api/images/file/picture-9.jpg')
    expect(parsed.images[0]).not.toHaveProperty('filename')
    expect(parsed.images[0].alt).toBe('Hall')
  })

  it('keeps the stored width and height, and tolerates an image without them', () => {
    const parsed = EventDocSchema.parse({
      ...mockEvent,
      images: [
        { id: 2, url: '/a.jpg', alt: 'Hall', width: 1200, height: 800 },
        { id: 3, url: '/b.jpg', alt: 'Garden', width: null },
      ],
    })

    expect(parsed.images[0]).toMatchObject({ width: 1200, height: 800 })
    expect(parsed.images[1].width).toBeNull()
  })

  it('tolerates a null image url so a file-less image cannot crash the event read', () => {
    const parsed = EventDocSchema.parse({
      ...mockEvent,
      images: [{ id: 3, url: null, alt: 'no file' }],
    })

    expect(parsed.images[0].url).toBeNull()
  })
})

// Both reads carry the stage now: the event read so the panel can badge it, the feed so
// the recommended score and the region partition can rank it down. The schema is
// deliberately not an enum — see the note beside it.
describe('verificationStage', () => {
  it('parses on the feed event and on the full document', () => {
    expect(
      AgnosticFeedEventSchema.parse({ ...mockEventSlim, verificationStage: 'unverified' })
        .verificationStage,
    ).toBe('unverified')
    expect(
      EventDocSchema.parse({ ...mockEvent, verificationStage: 'unverified' }).verificationStage,
    ).toBe('unverified')
  })

  // A stage SahajCloud adds after this ships must reach the UI intact and simply not
  // match, rather than failing the whole read and blanking the page.
  it('keeps a stage this widget does not recognise', () => {
    expect(
      EventDocSchema.parse({ ...mockEvent, verificationStage: 'some-future-stage' })
        .verificationStage,
    ).toBe('some-future-stage')
  })

  // The other half of tolerant: a live-preview proposal for a new event carries no stage
  // at all (#163), and a shape change degrades to null instead of throwing.
  it('degrades an absent or non-string stage instead of throwing', () => {
    expect(EventDocSchema.parse({ ...mockEvent }).verificationStage).toBeUndefined()
    expect(
      EventDocSchema.parse({ ...mockEvent, verificationStage: 42 }).verificationStage,
    ).toBeNull()
  })
})

describe('registration question names', () => {
  // The key set is derived from the synced CMS types. This pins the concrete list so
  // a `pnpm types:cms` resync that changes SahajCloud's EVENT_REGISTRATION_QUESTIONS
  // surfaces here (alongside the compile-time `satisfies` guard on the schema).
  it('exposes the EVENT_REGISTRATION_QUESTIONS key set, in schema order', () => {
    expect(REGISTRATION_QUESTION_NAMES).toEqual([
      'experience',
      'referral',
      'aspirations',
      'questions',
    ])
  })

  it('validates a known question name and rejects an unknown one', () => {
    expect(RegistrationQuestionNameSchema.parse('aspirations')).toBe('aspirations')
    expect(() => RegistrationQuestionNameSchema.parse('priorExperience')).toThrow()
  })

  // The #191 regression, at the seam that hid it. `RegistrationQuestionsSchema` is a
  // plain `z.object`, so zod STRIPS a key it does not declare rather than raising —
  // a schema naming the pre-rename questions parsed `{aspirations: true}` to `{}`,
  // and every event rendered an empty form with nothing anywhere reporting a problem.
  // Assert the enabled key SURVIVES the parse, not merely that the parse succeeds:
  // a `.toBeDefined()` on the result would pass against the stale schema too.
  it('keeps an enabled CMS question through the parse, rather than stripping it', () => {
    const parsed = RegistrationQuestionsSchema.parse({ aspirations: true, experience: false })

    expect(parsed.aspirations).toBe(true)
    expect(parsed.experience).toBe(false)
  })

  // The whole chain RegistrationView walks: parse the CMS payload, then hand it to
  // the SAME `enabledQuestions` the view calls. Re-implementing that filter here
  // instead would leave the view's own half uncovered — it would stay green with the
  // real one broken, which is the shape `docs/testing.md` warns about.
  it('resolves the questions a CMS payload enables, in schema order', () => {
    const registrationQuestions = RegistrationQuestionsSchema.parse({
      questions: true,
      referral: true,
    })

    expect(enabledQuestions({ registrationQuestions })).toEqual(['referral', 'questions'])
  })

  // The stale-schema case end to end, which is what #191 actually looked like: the
  // CMS enables a question the schema does not declare, zod strips it, and the view
  // resolves an empty form. Asserting the parse alone would not reach the view's half.
  it('resolves nothing when the schema and the CMS payload disagree', () => {
    const registrationQuestions = RegistrationQuestionsSchema.parse({ priorExperience: true })

    expect(enabledQuestions({ registrationQuestions })).toEqual([])
  })

  // Every question renders its label from `registration.questions.<name>`, so a key outside the
  // CMS set is copy nothing can reach and a missing one is a raw key on screen. Since #198 that
  // pairing is asserted against the committed snapshot rather than ten hand-maintained bundles,
  // and it lives with the rest of the key gate — `src/config/translations.test.ts`, which derives
  // its expectation from `REGISTRATION_QUESTION_NAMES` exactly as this did. SahajCloud pins the
  // same list on its own side (its `atlas-translations-schema` spec).
})
