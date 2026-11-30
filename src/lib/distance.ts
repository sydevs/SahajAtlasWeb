/**
 * List-card distance formatting (issue #52): metres below 1 km, one decimal
 * below 10 km, integers above, and miles where that is the road-distance
 * convention (the US and the UK), with kilometres everywhere else. Values format
 * through `Intl.NumberFormat`'s unit style, so separators and unit labels
 * localize.
 */

const KM_PER_MILE = 1.609344

/**
 * Whether the visitor's region drives in miles. `region` is the visitor's own (`browserRegion`),
 * because a format locale's region is picked for date order and reads `en-GB` for a pt-BR
 * visitor. Without one the locale's own region decides, and only a stated one counts, so a bare
 * `en` reads kilometres.
 */
export const usesMiles = (locale: string, region?: string): boolean => {
  const where = region ?? new Intl.Locale(locale).region

  return where === 'US' || where === 'GB'
}

// Intl.NumberFormat construction is the expensive part (~0.1 ms) and this runs
// per card in a 50-row results list — cache formatters per locale/unit/digits
// (the same pattern luxon uses for its Intl objects).
const formatters = new Map<string, Intl.NumberFormat>()

const format = (locale: string, value: number, unit: string, maximumFractionDigits: number) => {
  const key = `${locale}|${unit}|${maximumFractionDigits}`
  let formatter = formatters.get(key)

  if (!formatter) {
    formatter = new Intl.NumberFormat(locale, {
      style: 'unit',
      unit,
      unitDisplay: 'short',
      maximumFractionDigits,
    })
    formatters.set(key, formatter)
  }

  return formatter.format(value)
}

export function formatDistance(km: number, locale: string, region?: string): string {
  if (usesMiles(locale, region)) {
    const miles = km / KM_PER_MILE

    return format(locale, miles, 'mile', miles < 10 ? 1 : 0)
  }

  // Sub-kilometre distances read better as metres, rounded to tens.
  if (km < 1) return format(locale, Math.round((km * 1000) / 10) * 10, 'meter', 0)

  return format(locale, km, 'kilometer', km < 10 ? 1 : 0)
}
