import { type Centre, type City, CITIES } from './data'

export type CityHit = {
  city: City
  /** The other spelling that matched, so the row can say "Also called Bangalore". */
  alias?: string
  count: number
}

export type CentreHit = {
  centre: Centre
  /** Set where the PIN code is what matched, so the row leads with it. */
  byPin: boolean
}

export type SearchResult = { cities: CityHit[]; centres: CentreHit[] }

const MAX_CENTRES = 8

// Folds case and Latin accents only: Kannada vowel signs are combining marks too, outside this
// block, and stripping them would change the word.
const fold = (text: string) =>
  text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()

/** Whether a word of `text` starts with `query`: "mal" finds Malleswaram, "nagar" finds VV Nagar. */
const startsAWord = (text: string, query: string) => {
  const folded = fold(text)

  return folded.startsWith(query) || folded.includes(` ${query}`)
}

const isPinQuery = (query: string) => /^\d{2,6}$/.test(query)

/**
 * The proposal's one search box: a city by any of its names (Bengaluru, Bangalore, ಬೆಂಗಳೂರು), a
 * centre by its area or street, or a PIN code by its leading digits. Searches only `centres`, so
 * the filters narrow what it finds.
 */
export function searchKarnataka(input: string, centres: readonly Centre[]): SearchResult {
  const query = fold(input)

  if (query.length < 2) return { cities: [], centres: [] }

  const pin = isPinQuery(query)
  const countIn = (city: City) => centres.filter((centre) => centre.cityId === city.id).length

  const cities = CITIES.flatMap((city): CityHit[] => {
    const count = countIn(city)

    if (count === 0) return []
    if (pin) {
      const hasPin = centres.some(
        (centre) => centre.cityId === city.id && centre.pin.startsWith(query),
      )

      return hasPin ? [{ city, count }] : []
    }
    if (startsAWord(city.name.en, query) || startsAWord(city.name.kn, query)) {
      return [{ city, count }]
    }

    const alias = city.aliases.find((name) => startsAWord(name, query))

    return alias ? [{ city, alias, count }] : []
  }).sort((a, b) => b.count - a.count)

  // A city that matched by name lists its centres under its own row, so they are not repeated.
  const shownCities = new Set(pin ? [] : cities.map(({ city }) => city.id))

  const found = centres.flatMap((centre): CentreHit[] => {
    if (shownCities.has(centre.cityId)) return []
    if (pin) return centre.pin.startsWith(query) ? [{ centre, byPin: true }] : []

    const matches =
      startsAWord(centre.area, query) || (query.length >= 3 && startsAWord(centre.street, query))

    return matches ? [{ centre, byPin: false }] : []
  })

  return { cities, centres: found.slice(0, MAX_CENTRES) }
}
