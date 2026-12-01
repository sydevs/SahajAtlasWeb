import type { Event as EventSchema } from 'schema-dts'

import { useQuery } from '@tanstack/react-query'
import { Helmet } from 'react-helmet-async'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import atlasAuth from '@/config/api/auth'
import { clientQuery } from '@/config/api'
import { useLocale } from '@/hooks/use-locale'
import { isOnline, lexicalToText, resolveEventDisplay } from '@/lib/shape'
import { Event } from '@/types'

export type EventMetadataProps = {
  event: Event
}

export function EventMetadata({ event }: EventMetadataProps) {
  const { locale } = useLocale()
  // Cache-only. This renders inside the tree that already fetched the
  // client, so the record is there. Reading it with `enabled: false` keeps
  // a metadata block from ever becoming a fetch. `DrawerChrome` uses the
  // same contract for the event-titles sliver.
  const { data: client } = useQuery({ ...clientQuery(atlasAuth.apiKey), enabled: false })
  const { t } = useTranslation()

  const online = isOnline(event)
  const url = event.webUrl ?? ''
  const languageCode = event.languages[0] ?? locale
  const description = lexicalToText(event.description) || 'Free meditation class'
  // SEO reads the same resolver as the UI (issue #52): the rolled next
  // occurrence, not a stale [0], a status that matches what renders, and
  // availability that will track fullness once the CMS exposes it.
  const display = useMemo(() => resolveEventDisplay(event), [event])
  const startDate =
    (display.next ?? display.firstSession)?.toISO() ?? event.schedule?.firstDate.toISOString()
  const image = event.images.find((img) => img.url)?.url ?? undefined

  const schema: EventSchema = {
    '@type': 'Event',
    '@id': url,
    name: event.title,
    description,
    startDate,
    image,
    // Dateless or inactive events have no schedulable date. EventPostponed
    // is the closest truthful status. Everything else stays scheduled. An
    // ended event simply carries a past startDate.
    eventStatus: `https://schema.org/${display.status === 'inactive' ? 'EventPostponed' : 'EventScheduled'}`,
    eventAttendanceMode: `https://schema.org/${online ? 'OnlineEventAttendanceMode' : 'OfflineEventAttendanceMode'}`,
    offers: {
      '@type': 'Offer',
      url,
      price: 0,
      priceCurrency: 'USD',
      availability: `https://schema.org/${display.full ? 'SoldOut' : 'InStock'}`,
      validFrom: startDate,
    },
  }

  // **This is omitted entirely when the client record does not name one
  // (#156).** It used to hardcode this project's own name on every event in
  // the world, which was wrong twice over. It named the wrong organization
  // for anyone else's classes. It also put this project's own brand in
  // structured data that a tenant publishes under their own domain. An
  // absent optional property is better structured data than a confidently
  // false one, and `schema.org/Event` does not require `organizer`.
  //
  // This has no URL and no logo: the `/clients/me` select asks for neither.
  // Inventing one from `allowedDomains` would be a guess published as a
  // fact.
  if (client?.title) {
    schema.organizer = { '@type': 'Organization', name: client.title }
  }

  if (online) {
    schema.location = {
      '@type': 'VirtualLocation',
      url,
    }
  } else if (event.address) {
    schema.location = {
      '@type': 'Place',
      // A venue is not a locality, so this is its own rule rather than the display layer's
      // `localityName` (#572): `addressLocality` below already carries the town. A slug was the
      // third rung and is gone — no venue is called "r-do-catete-311".
      name: event.region?.name || event.address.street || undefined,
      address: {
        '@type': 'PostalAddress',
        streetAddress: event.address.street || undefined,
        addressLocality: event.address.city || undefined,
        addressRegion: event.address.region || undefined,
        addressCountry: event.address.country || undefined,
        postalCode: event.address.postCode || undefined,
      },
      geo:
        event.address.latitude != null && event.address.longitude != null
          ? {
              '@type': 'GeoCoordinates',
              latitude: event.address.latitude,
              longitude: event.address.longitude,
            }
          : undefined,
    }
  }

  return (
    <Helmet htmlAttributes={{ lang: locale }}>
      <title>{`${event.title} - ${t('event.display.free_meditation_class')}`}</title>
      {url && <link href={url} rel="canonical" />}
      <meta content={description} name="description" />
      <meta content="event" property="og:type" />
      <meta content={event.title} property="og:title" />
      <meta content={description} property="og:description" />
      {url && <meta content={url} property="og:url" />}
      <meta content={languageCode} property="og:locale:alternate" />
      {startDate && <meta content={startDate} property="og:event:start_time" />}
      {image && <meta content={image} property="og:image" />}
      <script type="application/ld+json">{JSON.stringify(schema)}</script>
    </Helmet>
  )
}
