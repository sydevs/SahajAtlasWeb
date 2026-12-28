import type { Meta, StoryObj } from '@storybook/react-vite'
import type { GeocodingFeature } from '@mapbox/search-js-core'
import type { MapSearchProps } from '@/components/organisms/Mapbox/MapSearch'
import type { SearchArea } from '@/types'

import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { LocateFixed } from 'lucide-react'
import { MapProvider } from 'react-map-gl/mapbox'
import { fn, userEvent, waitFor, within } from 'storybook/test'

import { MapSearch } from '@/components/organisms/Mapbox'
import { NeedsToken } from '@/storybook'

// The Mapbox geocoder: it needs VITE_MAPBOX_ACCESSTOKEN. Without one the example says so.
const hasToken = Boolean(import.meta.env.VITE_MAPBOX_ACCESSTOKEN)

// Toscana's stored box, which reaches past the region to villages near Bologna.
const TOSCANA: SearchArea = { name: 'Toscana', bounds: [9.686, 42.237, 12.372, 44.473] }

const LONDON = { lng: -0.1276, lat: 51.5072 }

const PLACE_LABEL = 'Enter your city or postcode'
const ADDRESS_LABEL = 'Search for the address'

// A building as the add-a-class form's own search lists it, so the story opens no billed session.
const BALHAM_LIBRARY = {
  syBuilding: true,
  type: 'Feature',
  geometry: { type: 'Point', coordinates: [0, 0] },
  properties: {
    name: 'Balham Library',
    place_formatted: 'London, England, United Kingdom',
    full_address: '16 Ramsden Road, London, SW12 8QY, United Kingdom',
  },
} as unknown as GeocodingFeature

// The field is only itself once it can be typed in, so this holds its text as its owner would,
// starting over from the `value` setting when that changes.
function Field(props: MapSearchProps) {
  const [text, setText] = useState(props.value)

  return hasToken ? (
    <MapProvider>
      {/* Room under the field for the list it floats or opens. */}
      <div className="pb-[360px]">
        <MapSearch {...props} value={text} onChange={setText} />
      </div>
    </MapProvider>
  ) : (
    <NeedsToken what="geocoder" />
  )
}

function FindMyLocation() {
  const { t } = useTranslation()

  return (
    <button
      className="flex w-full items-center gap-2.5 px-4 py-3 text-start text-sm text-foreground focus-ring hover:bg-gray-3"
      type="button"
    >
      <LocateFixed aria-hidden className="shrink-0 text-primary-11" size={18} />
      <span className="truncate">{t('countries.find_my_location')}</span>
    </button>
  )
}

// Mapbox answers over the network, so a script waits this long for it, and never fails a story
// that has no token or no connection: the field is still there to type in.
const ANSWER_MS = 15_000

async function typeInto(canvasElement: HTMLElement, label: string, text?: string) {
  if (!hasToken) return

  const input = await within(canvasElement).findByLabelText(label, {}, { timeout: ANSWER_MS })

  await userEvent.click(input)
  if (!text) return

  await userEvent.type(input, text, { delay: 60 })
  await waitFor(
    () => {
      if (!canvasElement.querySelector('[role="option"]')) throw new Error('No suggestions yet')
    },
    { timeout: ANSWER_MS },
  ).catch(() => undefined)
}

const meta = {
  component: MapSearch,
  parameters: { frame: 'panel' },
  args: { value: '', onChange: fn(), onSelect: fn() },
  render: (args) => <Field key={args.value} {...args} />,
} satisfies Meta<typeof MapSearch>

export default meta

type Story = StoryObj<typeof meta>

/** The place search over every list. Type a town, a country or a postcode and pick a row. */
export const Default: Story = {}

/**
 * On a place's page the search looks inside that place first. Toscana's box holds one "Venezia",
 * so the world's rows follow it under a band naming the place.
 */
export const SearchInAPlace: Story = {
  args: { within: TOSCANA },
  play: ({ canvasElement }) => typeInto(canvasElement, PLACE_LABEL, 'Venezia'),
}

/** Focused and still empty, the field offers "Find my location" where its suggestions will be. */
export const NearMeOffer: Story = {
  args: { whenEmpty: <FindMyLocation /> },
  play: ({ canvasElement }) => typeInto(canvasElement, PLACE_LABEL),
}

/**
 * The venue field of the add-a-class form: street addresses only, ranked near the visitor, with
 * the form's own building names first, and the list opens in the page. The form also sets
 * `permanent`, which bills each search, so this story leaves it off.
 */
export const VenueAddress: Story = {
  args: {
    inline: true,
    label: ADDRESS_LABEL,
    types: 'address',
    proximity: LONDON,
    suggest: (text) => Promise.resolve(text.length > 2 ? [BALHAM_LIBRARY] : []),
  },
  play: ({ canvasElement }) => typeInto(canvasElement, ADDRESS_LABEL, 'Balham Library'),
}

/** The form's own line under the field, shown when a picked building has no street address. */
export const NoStreetAddress: Story = {
  args: {
    inline: true,
    label: ADDRESS_LABEL,
    types: 'address',
    note: "We couldn't find a street address for Balham Library. Type its street and house number instead.",
    onNoteDismiss: fn(),
  },
}

/** A form's field sent without a place: its border is drawn in the danger colour. */
export const Invalid: Story = {
  args: { inline: true, label: ADDRESS_LABEL, types: 'address', invalid: true },
}
