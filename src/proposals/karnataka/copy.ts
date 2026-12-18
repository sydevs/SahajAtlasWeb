// The proposal's own wording, English and Kannada. Plain strings rather than i18n keys: nothing
// here ships, and the live wording would come from SahajCloud once a version of this is built.
// ⚠ The Kannada is machine-translated: a Kannada speaker should check it before anyone quotes it.
import type { Language } from './data'

export const DEFAULT_INTRO: Record<Language, string> = {
  en: 'Search by location or use filters to find a meditation centre near you.',
  kn: 'ನಿಮ್ಮ ಹತ್ತಿರದ ಧ್ಯಾನ ಕೇಂದ್ರವನ್ನು ಹುಡುಕಲು ಸ್ಥಳದ ಮೂಲಕ ಹುಡುಕಿ ಅಥವಾ ಫಿಲ್ಟರ್‌ಗಳನ್ನು ಬಳಸಿ.',
}

export type Copy = {
  placeholder: string
  searchLabel: string
  calendar: string
  filters: string
  searchByCity: string
  cities: string
  centres: string
  alsoCalled: (name: string) => string
  pin: (pin: string) => string
  centresCount: (count: number) => string
  centresIn: (city: string) => string
  backTo: (place: string) => string
  allOfKarnataka: string
  backToSearch: string
  noMatch: (query: string) => string
  showCentres: (count: number) => string
  clearAll: string
  close: string
  expandMap: string
  directions: string
  weekly: (day: string, time: string) => string
}

export const COPY: Record<Language, Copy> = {
  en: {
    placeholder: 'City, centre or PIN code',
    searchLabel: 'Search by city, centre, address or PIN code',
    calendar: 'Calendar',
    filters: 'Filters',
    searchByCity: 'Search by city',
    cities: 'Cities',
    centres: 'Centres',
    alsoCalled: (name) => `Also called ${name}`,
    pin: (pin) => `PIN ${pin}`,
    centresCount: (count) => (count === 1 ? '1 centre' : `${count} centres`),
    centresIn: (city) => `Centres in ${city}`,
    backTo: (place) => `Back to ${place}`,
    allOfKarnataka: 'all of Karnataka',
    backToSearch: 'Back to search',
    noMatch: (query) => `No centre matches “${query}”. Try a nearby city, or Search by city below.`,
    showCentres: (count) => (count === 1 ? 'Show 1 centre' : `Show ${count} centres`),
    clearAll: 'Clear all',
    close: 'Close',
    expandMap: 'Expand map',
    directions: 'Directions',
    weekly: (day, time) => `Every ${day}, ${time}`,
  },
  kn: {
    placeholder: 'ನಗರ, ಕೇಂದ್ರ, ಪಿನ್ ಕೋಡ್',
    searchLabel: 'ನಗರ, ಕೇಂದ್ರ, ವಿಳಾಸ ಅಥವಾ ಪಿನ್ ಕೋಡ್ ಮೂಲಕ ಹುಡುಕಿ',
    calendar: 'ಕ್ಯಾಲೆಂಡರ್',
    filters: 'ಫಿಲ್ಟರ್‌ಗಳು',
    searchByCity: 'ನಗರದ ಮೂಲಕ ಹುಡುಕಿ',
    cities: 'ನಗರಗಳು',
    centres: 'ಕೇಂದ್ರಗಳು',
    alsoCalled: (name) => `${name} ಎಂದೂ ಕರೆಯುತ್ತಾರೆ`,
    pin: (pin) => `ಪಿನ್ ${pin}`,
    centresCount: (count) => `${count} ಕೇಂದ್ರಗಳು`,
    centresIn: (city) => `${city} ಕೇಂದ್ರಗಳು`,
    backTo: (place) => `${place} ಗೆ ಹಿಂತಿರುಗಿ`,
    allOfKarnataka: 'ಇಡೀ ಕರ್ನಾಟಕ',
    backToSearch: 'ಹುಡುಕಾಟಕ್ಕೆ ಹಿಂತಿರುಗಿ',
    noMatch: (query) => `“${query}” ಗೆ ಹೊಂದುವ ಕೇಂದ್ರವಿಲ್ಲ. ಹತ್ತಿರದ ನಗರವನ್ನು ಪ್ರಯತ್ನಿಸಿ.`,
    showCentres: (count) => `${count} ಕೇಂದ್ರಗಳನ್ನು ತೋರಿಸಿ`,
    clearAll: 'ಎಲ್ಲವನ್ನೂ ತೆರವುಗೊಳಿಸಿ',
    close: 'ಮುಚ್ಚಿ',
    expandMap: 'ದೊಡ್ಡ ನಕ್ಷೆ',
    directions: 'ದಾರಿ ತೋರಿಸಿ',
    weekly: (day, time) => `ಪ್ರತಿ ${day}, ${time}`,
  },
}
