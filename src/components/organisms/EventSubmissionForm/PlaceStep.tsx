import type { ListingDraft } from '@/lib/event-submission'
import type { Event } from '@/types'
import type { GeocodingFeature } from '@mapbox/search-js-core'

import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { MapPin, Monitor } from 'lucide-react'

import {
  type ChecksProp,
  type StepProps,
  CONTACT_MAX,
  DraftField,
  ListingPreview,
  RowAction,
} from './fields'

import { reveal } from '@/components/atoms/Drawer/reveal'
import { RadioGroup } from '@/components/atoms/RadioGroup'
import { EventFacts } from '@/components/molecules/EventFacts'
import { FormField } from '@/components/molecules/FormField'
import { MapSearch, type MapSearchProps } from '@/components/organisms/Mapbox/MapSearch'
import { PinMap, type PinPoint } from '@/components/organisms/Mapbox/PinMap'
import { useBuildingSearch } from '@/hooks/use-building-search'
import { useEventDisplay } from '@/hooks/use-event-display'
import { usePrefersReducedMotion } from '@/hooks/use-reduced-motion'
import { draftPlace, placeReadBack } from '@/lib/event-submission'

/**
 * Place: in person or online, then where. In person asks the address, the building's own name
 * and the room; online asks the city it is hosted from, then the join link.
 *
 * A correction's published address shows as a card with Change, so a room or a building can be
 * corrected without searching the address again. Under it the place reads back as the class
 * page's own where fact.
 */
export function PlaceStep({
  draft,
  errors = {},
  keepsLink,
  listing,
  proximity,
  checks,
  onChange,
  onPick,
}: StepProps &
  ChecksProp & {
    /** A class already online keeps its stored link when this is left blank: nobody can read it. */
    keepsLink: boolean
    /** The draft as it will publish, read back under the fields. */
    listing: Event
    proximity?: { lng: number; lat: number }
    onPick: (key: 'address' | 'city') => (feature: GeocodingFeature, building?: string) => void
  }) {
  const { t } = useTranslation()
  const strings = useEventDisplay(useMemo(() => placeReadBack(listing), [listing]))
  // An online line names its host city whatever is picked, so it waits for the pick, as an
  // address does.
  const placed = draftPlace(draft)
  // Where the picked address stands, for the pin. A pick Geocoding answered without coordinates
  // leaves the card alone, with no map under it.
  const pinned =
    draft.address?.latitude != null && draft.address.longitude != null
      ? { latitude: draft.address.latitude, longitude: draft.address.longitude }
      : undefined
  // Once an address is picked the search is gone, and the pin under it is what the line explains.
  const addressHelp = t(pinned ? 'submit.where.pin_help' : 'submit.where.address_help')

  return (
    <div className="flex flex-col gap-5">
      <FormField as="fieldset" label={t('submit.where.type_label')} name="submit-type">
        {(control) => (
          <RadioGroup
            {...control}
            name="submit-type"
            options={[
              {
                value: 'offline',
                label: t('common.format.offline'),
                hint: t('submit.where.offline_hint'),
                icon: MapPin,
              },
              {
                value: 'online',
                label: t('common.format.online'),
                hint: t('submit.where.online_hint'),
                icon: Monitor,
              },
            ]}
            value={draft.eventType}
            onChange={(value) => onChange({ eventType: value as ListingDraft['eventType'] })}
          />
        )}
      </FormField>

      {draft.eventType === 'offline' ? (
        <>
          <FormField
            as="fieldset"
            error={errors.address && t('submit.errors.address_required')}
            help={addressHelp}
            label={t('submit.where.venue_address_label')}
            name="submit-address"
          >
            {(control) => (
              <PlaceField
                key="address"
                buildings
                isInvalid={control.isInvalid}
                label={t('submit.where.address_placeholder')}
                picked={draft.address?.label}
                point={pinned}
                proximity={proximity}
                types="address"
                onClear={() => onChange({ address: null })}
                onMove={(point) =>
                  draft.address && onChange({ address: { ...draft.address, ...point } })
                }
                onSelect={onPick('address')}
              />
            )}
          </FormField>
          <DraftField
            optional
            checks={checks}
            draft={draft}
            field="venueName"
            help={t('submit.where.venue_name_help')}
            input={{
              maxLength: CONTACT_MAX,
              placeholder: t('submit.where.venue_name_placeholder'),
            }}
            label={t('submit.where.venue_name_label')}
            onChange={onChange}
          />
          <DraftField
            optional
            checks={checks}
            draft={draft}
            field="room"
            input={{ maxLength: CONTACT_MAX, placeholder: t('submit.where.room_placeholder') }}
            label={t('submit.where.room_floor_label')}
            onChange={onChange}
          />
        </>
      ) : (
        <>
          <FormField
            as="fieldset"
            error={errors.city && t('submit.errors.city_required')}
            help={t('submit.where.city_help')}
            label={t('submit.where.city_label')}
            name="submit-city"
          >
            {(control) => (
              <PlaceField
                key="city"
                isInvalid={control.isInvalid}
                label={t('submit.where.city_placeholder')}
                picked={draft.city?.label}
                proximity={proximity}
                types="place"
                onClear={() => onChange({ city: null })}
                onSelect={onPick('city')}
              />
            )}
          </FormField>
          <DraftField
            draft={draft}
            error={errors.onlineUrl && t('submit.errors.online_url')}
            field="onlineUrl"
            help={t(keepsLink ? 'submit.where.online_url_keep' : 'submit.where.online_url_help')}
            input={{ inputMode: 'url', placeholder: 'https://', type: 'url' }}
            label={t('submit.where.online_url_label')}
            optional={keepsLink}
            onChange={onChange}
          />
        </>
      )}

      <ListingPreview>
        {placed && strings.surfaces.page.where && (
          <EventFacts preview only="where" strings={strings} />
        )}
      </ListingPreview>
    </div>
  )
}

/**
 * The picked place as a card with Change, or the search that picks one. Its lookups are
 * permanent, since SahajCloud stores the ids it returns (`docs/rules/mapbox.md`).
 *
 * `buildings` adds the names a visitor knows a venue by, which Geocoding has none of. The rule
 * that only a Geocoding answer may be stored is kept here rather than in `MapSearch`, because
 * this is the mount whose answer is submitted.
 */
function PlaceField({
  picked,
  point,
  buildings,
  proximity,
  onClear,
  onMove,
  onSelect,
  ...field
}: {
  picked?: string
  /** Where the picked place stands, which the visitor may move. Absent for the city field. */
  point?: PinPoint
  buildings?: boolean
  onClear: () => void
  onMove?: (point: PinPoint) => void
  /** A building's pick also passes the building's name. */
  onSelect: (feature: GeocodingFeature, building?: string) => void
} & Omit<
  MapSearchProps,
  'value' | 'onChange' | 'suggest' | 'note' | 'onNoteDismiss' | 'onSelect'
>) {
  const { t } = useTranslation()
  const [text, setText] = useState('')
  const reduceMotion = usePrefersReducedMotion()
  const search = useBuildingSearch({ proximity, onSelect })

  if (picked) {
    return (
      <div className="flex flex-col gap-2">
        <div className="flex items-start gap-3 rounded-lg border border-divider bg-gray-2 px-3 py-2.5">
          <MapPin aria-hidden className="mt-0.5 shrink-0 text-gray-11" size={18} />
          <p className="min-w-0 flex-1 text-sm leading-snug">{picked}</p>
          <RowAction
            className="-my-1"
            name={picked}
            word={t('submit.chrome.change')}
            onClick={onClear}
          />
        </div>
        {point && onMove && (
          // Keyed on the address it stands at, so the next pick builds its map over that point
          // rather than leaving this one's camera where the last address was.
          <PinMap
            key={picked}
            announce={(moved) => t('submit.a11y.pin_moved', { ...moved })}
            label={t('submit.a11y.move_pin')}
            point={point}
            onMove={onMove}
          />
        )}
      </div>
    )
  }

  // The suggestions open in the page under the field (`inline`), so the body scrolls the field to
  // its top as it takes focus: the list then opens into view rather than below the fold.
  return (
    <div
      onFocus={(event) =>
        reveal(event.currentTarget, { edge: 'start', smooth: !reduceMotion, gap: 8 })
      }
    >
      <MapSearch
        inline
        permanent
        note={
          buildings && search.noStreetAddress !== null
            ? t('submit.errors.no_street_address', { building: search.noStreetAddress })
            : null
        }
        proximity={proximity}
        suggest={buildings ? search.suggest : undefined}
        value={text}
        onChange={setText}
        onNoteDismiss={search.clearNote}
        onSelect={buildings ? search.select : onSelect}
        {...field}
      />
    </div>
  )
}
