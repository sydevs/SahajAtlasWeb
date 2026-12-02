import type { ListingDraft } from '@/lib/event-submission'

import { foldAccents } from '@/lib/shape'
import { weekdayNames } from '@/lib/time'

/**
 * Details a host types into the wrong field: a time in the room, a link in the building's name, a
 * phone number in the contact's name. Each belongs somewhere the listing already shows it.
 *
 * Two layers. Patterns run at once and decide what BLOCKS: only forms no room, building or name
 * holds by accident — `19:30`, `7pm`, `19h30`, `19 Uhr`, a link, an email address, the picked
 * street. Everything else only warns. The libraries, loaded with the form in the visitor's
 * language (`loadScanLibraries`), widen what is seen — "at 7", "Tuesdays", "Mardi soir", a link
 * with any real TLD — and a widened catch warns, never blocks.
 */

export type Issue = 'link' | 'email' | 'time' | 'day' | 'phone' | 'free' | 'address'

/** The free-text fields checked for what belongs elsewhere on the listing. */
export type TextField = 'title' | 'venueName' | 'room' | 'contactName' | 'description'

/** What a field holds that belongs elsewhere: `errors` stop the step, `warnings` never do. */
export type TextVerdict = { errors: Issue[]; warnings: Issue[] }

const NO_VERDICT: TextVerdict = { errors: [], warnings: [] }

type Chrono = {
  parse: (text: string) => {
    text: string
    start: {
      isCertain: (component: 'hour' | 'minute' | 'weekday' | 'day') => boolean
      get: (component: 'hour' | 'minute') => number | null
    }
  }[]
}
type Linkify = { match: (text: string) => { schema: string; url: string }[] | null }

/** The libraries, once loaded: chrono's parser for the visitor's language, if it has one, and linkify. */
export type ScanLibraries = { chronos: Chrono[]; linkify: Linkify }

/** What a scan found, in the shape both the field rules and the description's repeat check read. */
export type Scan = {
  links: string[]
  emails: string[]
  /** Each time's hour and minute, and whether it was written in a form that is never anything else. */
  times: { hour: number; minute: number; explicit: boolean }[]
  /** A weekday or a date: "Tuesdays", "every Monday", "am Montag". */
  day: boolean
  /** The digits of each run that reads as a phone number. */
  phones: string[]
  free: boolean
}

export type Scanner = (text: string) => Scan

// Times written as nothing else, in every language the atlas serves: `7pm`, `7.30 p.m.`, `19:30`,
// and French and German's `19h30` and `19 Uhr`. A bare `7.30` is left to the libraries, and only
// warns: "Room 1.05" is a university room.
const EXPLICIT_TIME =
  /(?<!\d)(\d{1,2})(?:(?:[:.](\d{2}))?\s*([ap])\.?\s?m\b\.?|:(\d{2})(?!\d)|h(\d{2})?(?![\p{L}\d])|\s?uhr\b)/giu
const LINK = /https?:\/\/\S+|www\.\S+|\b[\p{L}\d-]+\.(?:com|org|net|uk|co|io|info|de|fr|eu)\b\S*/giu
const EMAIL = /[\p{L}\d._%+-]+@[\p{L}\d-]+(?:\.[\p{L}\d-]+)+/giu
// Seven digits or more, with the separators a number is typed with. A room or a year is shorter.
const PHONE = /\+?\d[\d\s().-]{5,}\d/g

const digits = (text: string) => text.replace(/\D/g, '')
const words = (list: string[]) =>
  list
    .map((word) => foldAccents(word))
    .filter(Boolean)
    .map(
      (word) =>
        new RegExp(`(?<![\\p{L}])${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}])`, 'u'),
    )

const explicitTimes = (text: string): Scan['times'] =>
  [...text.matchAll(EXPLICIT_TIME)].flatMap((match) => {
    const hour = Number(match[1])
    const minute = Number(match[2] ?? match[4] ?? match[5] ?? 0)
    const meridiem = match[3]?.toLowerCase()

    if (hour > 24 || minute > 59 || (meridiem && hour > 12)) return []

    return [
      {
        hour:
          meridiem === 'p' && hour < 12 ? hour + 12 : meridiem === 'a' && hour === 12 ? 0 : hour,
        minute,
        explicit: true,
      },
    ]
  })

/**
 * A scanner for the visitor's language. Without `libraries` it reads by pattern alone, which is
 * what runs while they load and wherever they cannot: weekday names come from `Intl` for any
 * locale. `freeWords` is the translated list of words for "free of charge".
 */
export const createScanner = ({
  locale,
  freeWords,
  libraries,
}: {
  locale: string
  freeWords: string[]
  libraries?: ScanLibraries | null
}): Scanner => {
  const free = words([...freeWords, 'free'])
  const days = words([...new Set([...weekdayNames(locale), ...weekdayNames('en')])])

  return (text) => {
    const folded = foldAccents(text)
    const found = libraries?.linkify.match(text) ?? []
    const times = explicitTimes(text)

    let chronoDay = false

    for (const result of (libraries?.chronos ?? []).flatMap((chrono) => chrono.parse(text))) {
      const hour = result.start.get('hour')

      if (result.start.isCertain('hour') && hour !== null) {
        const minute = result.start.get('minute') ?? 0

        if (!times.some((time) => time.hour === hour && time.minute === minute)) {
          times.push({ hour, minute, explicit: false })
        }
      } else if (result.start.isCertain('weekday') || result.start.isCertain('day')) {
        chronoDay = true
      }
    }
    const emails = libraries
      ? found.filter((match) => match.schema === 'mailto:').map((match) => match.url)
      : (text.match(EMAIL) ?? [])
    const links = libraries
      ? found.filter((match) => match.schema !== 'mailto:').map((match) => match.url)
      : (text.replace(EMAIL, ' ').match(LINK) ?? [])

    return {
      links,
      emails,
      times,
      day: chronoDay || days.some((day) => day.test(folded)),
      phones: (text.match(PHONE) ?? []).map(digits).filter((run) => run.length >= 7),
      free: free.some((word) => word.test(folded)),
    }
  }
}

// chrono-node's languages, by the atlas locale's language. The atlas's bg, cs, el, fa, hu, hy,
// pl, ro and tr have none, and read by pattern alone, as every language does until it loads.
// ⚠ Through a module of our own per language, not `chrono-node/<code>`: Ladle's Vite 6 cannot
// resolve that package's `./*` export pattern, though the app's Vite 8 can.
const CHRONO: Record<string, () => Promise<{ chrono: Chrono }>> = {
  en: () => import('./chrono/en'),
  de: () => import('./chrono/de'),
  es: () => import('./chrono/es'),
  fr: () => import('./chrono/fr'),
  it: () => import('./chrono/it'),
  nl: () => import('./chrono/nl'),
  pt: () => import('./chrono/pt'),
  ru: () => import('./chrono/ru'),
  uk: () => import('./chrono/uk'),
}

/**
 * chrono-node for `locale`'s language — only that one: English's parser reads the German "am
 * Montag" as 3am, so a second language is a source of false catches — and linkify-it. About
 * 15–20 KB gzipped, fetched only when the add-a-class form opens.
 */
export const loadScanLibraries = async (locale: string): Promise<ScanLibraries> => {
  const loaders = [CHRONO[locale.split('-')[0]]].filter(Boolean)
  const [{ LinkifyIt }, ...modules] = await Promise.all([
    import('linkify-it'),
    ...loaders.map((load) => load()),
  ])

  return {
    chronos: modules.map((module) => module.chrono),
    linkify: new LinkifyIt({ fuzzyLink: true }) as unknown as Linkify,
  }
}

const streetOf = (draft: ListingDraft) => foldAccents(draft.address?.street).replace(/\s+/g, ' ')
const postCodeOf = (draft: ListingDraft) => foldAccents(draft.address?.postCode).replace(/\s/g, '')

/** Whether `text` repeats the picked street, with its number, or the postcode. */
const repeatsAddress = (text: string, draft: ListingDraft): boolean => {
  const folded = foldAccents(text).replace(/\s+/g, ' ')
  const street = streetOf(draft)
  const postCode = postCodeOf(draft)

  return Boolean(
    (street && /\d/.test(street) && folded.includes(street)) ||
    (postCode.length >= 4 && folded.replace(/\s/g, '').includes(postCode)),
  )
}

const hostAndPath = (url: string) =>
  url
    .trim()
    .toLowerCase()
    .replace(/^[a-z]+:\/\//, '')
    .replace(/^www\./, '')
    .replace(/\/+$/, '')

const sameTime = (time: { hour: number; minute: number }, hhmm: string) => {
  const [hour, minute] = hhmm.split(':').map(Number)

  return time.hour === hour && time.minute === minute
}

/**
 * What the description repeats of what the listing already shows: the start or end time, the
 * street or postcode, the website or join link, the contact's phone. Only exact repeats: a
 * description is where the extra details go, but a repeated time goes stale the day the schedule
 * is corrected and the description is not.
 */
const repeatsIn = (found: Scan, text: string, draft: ListingDraft): Issue[] => {
  const repeats: Issue[] = []
  const links = [draft.website, draft.onlineUrl].filter((url) => url.trim()).map(hostAndPath)
  const phone = digits(draft.contactPhone)
  const times = [draft.startTime, draft.endTime].filter(Boolean)

  if (found.times.some((time) => times.some((hhmm) => sameTime(time, hhmm)))) repeats.push('time')
  if (draft.eventType === 'offline' && repeatsAddress(text, draft)) repeats.push('address')
  if (found.links.some((url) => links.includes(hostAndPath(url)))) repeats.push('link')
  if (phone.length >= 7 && found.phones.some((run) => run.endsWith(phone.slice(-7)))) {
    repeats.push('phone')
  }

  return repeats
}

/** Everything a scan found, in the order the messages read. */
const issuesIn = (found: Scan, text: string, draft: ListingDraft): Issue[] =>
  [
    found.links.length > 0 && 'link',
    found.emails.length > 0 && 'email',
    found.times.length > 0 && 'time',
    found.day && 'day',
    found.phones.length > 0 && 'phone',
    found.free && 'free',
    repeatsAddress(text, draft) && 'address',
  ].filter((issue): issue is Issue => Boolean(issue))

/** What a field is never checked for: a person's name says nothing about price or place. */
const ALLOWED: Partial<Record<TextField, Issue[]>> = {
  contactName: ['free', 'address'],
}

/**
 * One rule for every one-line field: what cannot be meant is an error at once, and what could be
 * is a warning — a hall may be called "Monday Club", a class "Free Your Mind". Sure catches are a
 * link, an email address, a time written as one, the picked street or postcode, and a phone number
 * in a person's name.
 *
 * The description holds the extra details, so only an exact repeat of what the listing already
 * shows is an error there, and every other catch warns.
 */
export const textVerdict = (
  field: TextField,
  text: string,
  scan: Scanner,
  draft: ListingDraft,
): TextVerdict => {
  if (!text.trim()) return NO_VERDICT

  const found = scan(text)
  const all = issuesIn(found, text, draft).filter((issue) => !ALLOWED[field]?.includes(issue))
  const sure: Issue[] =
    field === 'description'
      ? repeatsIn(found, text, draft)
      : all.filter(
          (issue) =>
            issue === 'link' ||
            issue === 'email' ||
            issue === 'address' ||
            (issue === 'time' && found.times.some((time) => time.explicit)) ||
            (issue === 'phone' && field === 'contactName'),
        )

  return { errors: sure, warnings: all.filter((issue) => !sure.includes(issue)) }
}

// Where a meeting is joined: a link on one of these is a join link, and the website is public.
const MEETING_HOSTS =
  /(^|\.)(zoom\.us|meet\.google\.com|teams\.microsoft\.com|teams\.live\.com|whereby\.com|webex\.com|meet\.jit\.si)$/i

/** Whether `website` would publish a join link, which the listing keeps private. */
export const isJoinLink = (website: string, draft: Pick<ListingDraft, 'onlineUrl'>): boolean => {
  const typed = website.trim()

  if (!typed) return false
  if (draft.onlineUrl.trim() && hostAndPath(typed) === hostAndPath(draft.onlineUrl)) return true

  try {
    return MEETING_HOSTS.test(new URL(typed).hostname)
  } catch {
    return false
  }
}
