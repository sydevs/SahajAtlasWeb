import type { Meta, StoryObj } from '@storybook/react-vite'

import { Monitor } from 'lucide-react'

import { FallbackAlert } from '@/components/organisms/Fallbacks/FallbackAlert'
import { ONLINE_CLASSES_PATH } from '@/lib/shape'
import { StoryAddress } from '@/storybook'
// The real geocoder, not a stand-in: a mocked field would prove nothing about the one thing
// worth seeing, that it fits the column and names itself without a prompt line. Views are
// leaves, since nothing imports a story, so this does not invert the component layering.
import { SearchField } from '@/views/shared'

/**
 * One story for each thing a row can offer. Offline, server and unknown differ from the default by
 * wording alone, and the three dead links from Empty, so none has a story of its own; change
 * `kind` to see any row.
 */
const meta = {
  component: FallbackAlert,
  args: { kind: 'server' },
  parameters: { frame: 'panel' },
} satisfies Meta<typeof FallbackAlert>

export default meta

type Story = StoryObj<typeof meta>

/** A failure that may pass: Try again, then a report where the atlas has a form. */
export const Default: Story = { args: { resetErrorBoundary: () => {} } }

/** The embed is misconfigured, so nothing a viewer presses can help: report only. */
export const Config: Story = { args: { kind: 'config' } }

/** A place with no classes, or a dead link: the nearest place to go, then a field to name another. */
export const Empty: Story = {
  args: { kind: 'empty', children: <SearchField label="Or search for a place" /> },
}

/** A class that cannot be joined: its caller's sentence, and the organiser to call. */
export const Unavailable: Story = {
  args: {
    kind: 'unavailable',
    message: 'This class is full.',
    offer: { kind: 'contact', phone: '+44 20 1234 5678', name: 'Anna' },
  },
}

/** A searched country with no classes listed: its own national site, in a new tab. */
export const CountrySite: Story = {
  args: {
    kind: 'country-site',
    offer: {
      kind: 'country-site',
      path: 'https://sahajayoga.is/',
      name: 'Iceland',
      countryCode: 'IS',
    },
  },
}

/**
 * A search with nothing near: a note above the list, which holds its own "Show distant events",
 * with the online classes as the note's one link.
 */
export const NoNearby: Story = {
  args: {
    kind: 'no-nearby',
    message: 'No classes within 300 km.',
    offer: { kind: 'link', label: 'Online classes', icon: Monitor, path: ONLINE_CLASSES_PATH },
  },
}

/**
 * A list the filters emptied: the one removal that brings most classes back, where a single one
 * does, and Clear filters. They act on the address, which the story holds.
 */
export const NoMatch: Story = {
  args: { kind: 'no-match' },
  render: (args) => (
    <StoryAddress path="/search?days=2&time=evening&format=online">
      <FallbackAlert {...args} />
    </StoryAddress>
  ),
}
