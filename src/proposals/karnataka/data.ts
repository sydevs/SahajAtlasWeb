// Illustrative Karnataka centres for the Ladle proposal: real towns at their real coordinates, with
// made-up centres, streets and class times. Nothing here is read by the widget.
import type { WeekdayNumbers } from 'luxon'
import type { FilterableEvent } from '@/lib/shape'

import { DateTime } from 'luxon'

import { WEEKDAY_CODES } from '@/mocks/events'

export type Language = 'en' | 'kn'

export type City = {
  id: string
  name: Record<Language, string>
  /** Older or other spellings visitors still type: Bangalore, Mysore, Hubli. */
  aliases: readonly string[]
  latitude: number
  longitude: number
}

export type Centre = {
  id: string
  cityId: string
  area: string
  street: string
  pin: string
  latitude: number
  longitude: number
  /** Luxon weekday, 1 (Monday) to 7 (Sunday). */
  weekday: WeekdayNumbers
  /** Local start, 24-hour "HH:mm". */
  time: string
  languages: readonly string[]
  /** The same class as the real filters read it, so the filter form's counts are the real ones. */
  event: FilterableEvent
}

const ZONE = 'Asia/Kolkata'

type CityRow = readonly [id: string, en: string, kn: string, lat: number, lng: number, aliases?: string[]] // prettier-ignore

const CITY_ROWS: CityRow[] = [
  ['bengaluru', 'Bengaluru', 'ಬೆಂಗಳೂರು', 12.9716, 77.5946, ['Bangalore']],
  ['mysuru', 'Mysuru', 'ಮೈಸೂರು', 12.2958, 76.6394, ['Mysore']],
  ['mangaluru', 'Mangaluru', 'ಮಂಗಳೂರು', 12.9141, 74.856, ['Mangalore', 'Kudla']],
  ['hubballi', 'Hubballi', 'ಹುಬ್ಬಳ್ಳಿ', 15.3647, 75.124, ['Hubli']],
  ['dharwad', 'Dharwad', 'ಧಾರವಾಡ', 15.4589, 75.0078],
  ['belagavi', 'Belagavi', 'ಬೆಳಗಾವಿ', 15.8497, 74.4977, ['Belgaum']],
  ['kalaburagi', 'Kalaburagi', 'ಕಲಬುರಗಿ', 17.3297, 76.8343, ['Gulbarga']],
  ['shivamogga', 'Shivamogga', 'ಶಿವಮೊಗ್ಗ', 13.9299, 75.5681, ['Shimoga']],
  ['tumakuru', 'Tumakuru', 'ತುಮಕೂರು', 13.3379, 77.1173, ['Tumkur']],
  ['davanagere', 'Davanagere', 'ದಾವಣಗೆರೆ', 14.4644, 75.9218, ['Davangere']],
  ['udupi', 'Udupi', 'ಉಡುಪಿ', 13.3409, 74.7421],
  ['hassan', 'Hassan', 'ಹಾಸನ', 13.0072, 76.0962],
  ['ballari', 'Ballari', 'ಬಳ್ಳಾರಿ', 15.1394, 76.9214, ['Bellary']],
  ['vijayapura', 'Vijayapura', 'ವಿಜಯಪುರ', 16.8302, 75.71, ['Bijapur']],
  ['mandya', 'Mandya', 'ಮಂಡ್ಯ', 12.5218, 76.8951],
]

type CentreRow = readonly [city: string, area: string, street: string, pin: string, lat: number, lng: number, weekday: WeekdayNumbers, time: string, languages: string[]] // prettier-ignore

const CENTRE_ROWS: CentreRow[] = [
  ['bengaluru', 'Jayanagar', '12th Main Road, 4th Block', '560041', 12.925, 77.5938, 4, '18:30', ['kn', 'en']], // prettier-ignore
  ['bengaluru', 'Indiranagar', '100 Feet Road', '560038', 12.9719, 77.6412, 7, '10:00', ['en']], // prettier-ignore
  ['bengaluru', 'Malleswaram', '8th Cross Road', '560003', 13.0035, 77.5709, 3, '18:00', ['kn']], // prettier-ignore
  ['bengaluru', 'Koramangala', '80 Feet Road, 6th Block', '560095', 12.9352, 77.6245, 6, '17:30', ['en', 'hi']], // prettier-ignore
  ['bengaluru', 'Whitefield', 'ITPL Main Road', '560066', 12.9698, 77.75, 2, '19:00', ['en']], // prettier-ignore
  ['bengaluru', 'Basavanagudi', 'Bull Temple Road', '560004', 12.9406, 77.5738, 7, '08:00', ['kn']], // prettier-ignore
  ['mysuru', 'Saraswathipuram', '4th Main Road', '570009', 12.3051, 76.6264, 3, '18:00', ['kn', 'en']], // prettier-ignore
  ['mysuru', 'Kuvempunagar', 'Kuvempunagar Main Road', '570023', 12.2847, 76.6316, 7, '09:30', ['kn']], // prettier-ignore
  ['mysuru', 'Vijayanagar', '2nd Stage', '570017', 12.3317, 76.6175, 5, '18:30', ['kn']], // prettier-ignore
  ['mysuru', 'Gokulam', '3rd Stage', '570002', 12.3285, 76.637, 6, '17:00', ['en']], // prettier-ignore
  ['mangaluru', 'Kadri', 'Kadri Temple Road', '575002', 12.8855, 74.8557, 4, '18:00', ['kn', 'en']], // prettier-ignore
  ['mangaluru', 'Bejai', 'Bejai Main Road', '575004', 12.8862, 74.8396, 7, '10:00', ['en']], // prettier-ignore
  ['hubballi', 'Vidyanagar', 'PB Road', '580021', 15.3637, 75.1068, 3, '18:30', ['kn']], // prettier-ignore
  ['dharwad', 'Saptapur', 'Saptapur Main Road', '580001', 15.46, 75.008, 6, '17:30', ['kn']], // prettier-ignore
  ['belagavi', 'Tilakwadi', 'Congress Road', '590006', 15.8361, 74.511, 7, '10:00', ['kn', 'en']], // prettier-ignore
  ['belagavi', 'Shahapur', 'Khade Bazar', '590003', 15.848, 74.516, 4, '18:00', ['mr', 'kn']], // prettier-ignore
  ['kalaburagi', 'Brahmpur', 'Station Road', '585103', 17.3297, 76.8343, 2, '18:00', ['kn', 'hi']], // prettier-ignore
  ['shivamogga', 'Vinoba Nagar', 'Police Chowki Road', '577204', 13.9416, 75.5772, 5, '18:00', ['kn']], // prettier-ignore
  ['tumakuru', 'SIT Extension', 'BH Road', '572103', 13.3276, 77.1269, 7, '09:00', ['kn']], // prettier-ignore
  ['davanagere', 'PJ Extension', 'Hadadi Road', '577002', 14.4664, 75.9203, 3, '18:00', ['kn']], // prettier-ignore
  ['udupi', 'Manipal', 'Tiger Circle', '576104', 13.3525, 74.7868, 6, '18:00', ['en', 'kn']], // prettier-ignore
  ['hassan', 'Vidyanagar', 'Salagame Road', '573201', 13.0122, 76.1004, 1, '18:00', ['kn']], // prettier-ignore
  ['ballari', 'Cowl Bazaar', 'Station Road', '583102', 15.1446, 76.9262, 4, '18:30', ['kn', 'te']], // prettier-ignore
  ['vijayapura', 'Jalnagar', 'Station Road', '586101', 16.8246, 75.7154, 7, '17:00', ['kn']], // prettier-ignore
  ['mandya', 'VV Nagar', 'Bengaluru–Mysuru Road', '571401', 12.5231, 76.8977, 5, '18:00', ['kn']], // prettier-ignore
]

export const CITIES: readonly City[] = CITY_ROWS.map(
  ([id, en, kn, latitude, longitude, aliases]) => ({
    id,
    name: { en, kn },
    aliases: aliases ?? [],
    latitude,
    longitude,
  }),
)

export const cityById = (id: string): City => {
  const city = CITIES.find((candidate) => candidate.id === id)

  if (!city) throw new Error(`Unknown Karnataka city "${id}"`)

  return city
}

/** A weekly class's next three sessions from now, as SahajCloud would list them. */
const weeklyClass = (
  weekday: WeekdayNumbers,
  time: string,
  languages: string[],
): FilterableEvent => {
  const [hour, minute] = time.split(':').map(Number)
  const now = DateTime.now().setZone(ZONE)
  let next = now.set({ weekday, hour, minute, second: 0, millisecond: 0 })

  if (next < now) next = next.plus({ weeks: 1 })

  return {
    eventType: 'offline',
    languages,
    schedule: {
      firstDate: next.toJSDate(),
      firstDate_tz: ZONE,
      endTime: next.plus({ minutes: 75 }).toFormat('HH:mm'),
      recurrenceType: 'WEEKLY',
      interval: 1,
      weekdays: [WEEKDAY_CODES[weekday - 1]],
      upcomingDates: [0, 1, 2].map((weeks) => next.plus({ weeks }).toJSDate()),
    },
  }
}

export const CENTRES: readonly Centre[] = CENTRE_ROWS.map(
  ([cityId, area, street, pin, latitude, longitude, weekday, time, languages], index) => ({
    id: `centre-${index + 1}`,
    cityId,
    area,
    street,
    pin,
    latitude,
    longitude,
    weekday,
    time,
    languages,
    event: weeklyClass(weekday, time, languages),
  }),
)
