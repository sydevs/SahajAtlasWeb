import type { ListingDraft } from '@/lib/event-submission'
import type { Event } from '@/types'
import type { GeocodingFeature } from '@mapbox/search-js-core'

import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { MapPin, Monitor } from 'lucide-react'

import { type StepProps, CONTACT_MAX, ListingPreview, StepHeading, useRoomIssues } from './fields'

import { Button } from '@/components/atoms/Button'
import { Input } from '@/components/atoms/Input'
import { RadioGroup } from '@/components/atoms/RadioGroup'
import { EventFacts } from '@/components/molecules/EventFacts'
import { FormField } from '@/components/molecules/FormField'
import { MapSearch, type MapSearchProps } from '@/components/organisms/Mapbox/MapSearch'
import { useEventDisplay } from '@/hooks/use-event-display'
import { usePrefersReducedMotion } from '@/hooks/use-reduced-motion'
import { textIssues } from '@/lib/event-submission'

/**
 * Place: in person or online, then where. In person asks the address, the building's own name
 * and the room; online asks the join link and the city it is hosted from.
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
  showRoomIssues,
  onChange,
  onPick,
}: StepProps & {
  /** A class already online keeps its stored link when this is left blank: nobody can read it. */
  keepsLink: boolean
  /** The draft as it will publish, read back under the fields. */
  listing: Event
  proximity?: { lng: number; lat: number }
  /** The room's issues show once Continue has been tried, as every other error does. */
  showRoomIssues: boolean
  onPick: (key: 'address' | 'city') => (feature: GeocodingFeature) => void
}) {
  const { t } = useTranslation()
  const roomIssues = useRoomIssues(showRoomIssues ? textIssues(draft.room) : [])
  const strings = useEventDisplay(listing)
  // An online line names its host city whatever is picked, so it waits for the pick, as an
  // address does.
  const placed = draft.eventType === 'online' ? draft.city : draft.address

  return (
    <div className="flex flex-col gap-5">
      <StepHeading title={t('submit.where.title')} />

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
            help={t('submit.where.address_help')}
            label={t('submit.where.venue_address_label')}
            name="submit-address"
          >
            <PlaceField
              key="address"
              label={t('submit.where.address_placeholder')}
              picked={draft.address?.label}
              proximity={proximity}
              types="address"
              onClear={() => onChange({ address: null })}
              onSelect={onPick('address')}
            />
          </FormField>
          <FormField
            optional
            help={t('submit.where.venue_name_help')}
            htmlFor="submit-venue-name"
            label={t('submit.where.venue_name_label')}
          >
            {(control) => (
              <Input
                {...control}
                maxLength={CONTACT_MAX}
                placeholder={t('submit.where.venue_name_placeholder')}
                value={draft.venueName}
                onChange={(event) => onChange({ venueName: event.target.value })}
              />
            )}
          </FormField>
          <FormField
            optional
            error={roomIssues}
            help={t('submit.where.room_help')}
            htmlFor="submit-room"
            label={t('submit.where.room_floor_label')}
          >
            {(control) => (
              <Input
                {...control}
                maxLength={CONTACT_MAX}
                placeholder={t('submit.where.room_placeholder')}
                value={draft.room}
                onChange={(event) => onChange({ room: event.target.value })}
              />
            )}
          </FormField>
        </>
      ) : (
        <>
          <FormField
            error={errors.onlineUrl && t('submit.errors.online_url')}
            help={t(keepsLink ? 'submit.where.online_url_keep' : 'submit.where.online_url_help')}
            htmlFor="submit-online-url"
            label={t('submit.where.online_url_label')}
            optional={keepsLink}
          >
            {(control) => (
              <Input
                {...control}
                inputMode="url"
                placeholder="https://"
                type="url"
                value={draft.onlineUrl}
                onChange={(event) => onChange({ onlineUrl: event.target.value })}
              />
            )}
          </FormField>
          <FormField
            as="fieldset"
            error={errors.city && t('submit.errors.city_required')}
            help={t('submit.where.city_admins_help')}
            label={t('submit.where.city_label')}
            name="submit-city"
          >
            <PlaceField
              key="city"
              label={t('submit.where.city_placeholder')}
              picked={draft.city?.label}
              proximity={proximity}
              types="place"
              onClear={() => onChange({ city: null })}
              onSelect={onPick('city')}
            />
          </FormField>
        </>
      )}

      <ListingPreview>
        {placed && strings.whereLine ? (
          <EventFacts preview only="where" strings={strings} />
        ) : (
          <p className="text-sm text-gray-11">{t('submit.where.summary_empty')}</p>
        )}
      </ListingPreview>
    </div>
  )
}

/**
 * The picked place as a card with Change, or the search that picks one. Its lookups are
 * permanent, since SahajCloud stores the ids it returns (`docs/rules/mapbox.md`).
 */
function PlaceField({
  picked,
  onClear,
  ...field
}: {
  picked?: string
  onClear: () => void
} & Omit<MapSearchProps, 'value' | 'onChange'>) {
  const { t } = useTranslation()
  const [text, setText] = useState('')
  const [searching, setSearching] = useState(false)
  const reduceMotion = usePrefersReducedMotion()

  if (picked) {
    return (
      <div className="flex items-start gap-3 rounded-lg border border-divider bg-gray-2 px-3 py-2.5">
        <MapPin aria-hidden className="mt-0.5 shrink-0 text-gray-11" size={18} />
        <p className="min-w-0 flex-1 text-sm leading-snug">{picked}</p>
        <Button
          aria-label={`${t('submit.chrome.change')}: ${picked}`}
          className="-my-1"
          color="primary"
          size="sm"
          variant="ghost"
          onClick={onClear}
        >
          {t('submit.chrome.change')}
        </Button>
      </div>
    )
  }

  // The suggestion list opens under the field, inside the panel's scrolling body, so a field low
  // in the panel had its list cut off. While the field has focus, room the size of the list is
  // held under the step, and the body scrolls the field to its top so the list opens into it.
  return (
    <div
      className={searching ? 'pb-64' : undefined}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setSearching(false)
      }}
      onFocus={(event) => {
        setSearching(true)

        const field = event.currentTarget
        const body = field.closest<HTMLElement>('[data-band="body"]')

        // After the room is laid out, so there is somewhere to scroll to.
        requestAnimationFrame(() => {
          if (!body) return
          body.scrollTo({
            top:
              body.scrollTop +
              field.getBoundingClientRect().top -
              body.getBoundingClientRect().top -
              8,
            behavior: reduceMotion ? 'auto' : 'smooth',
          })
        })
      }}
    >
      <MapSearch permanent value={text} onChange={setText} {...field} />
    </div>
  )
}
