import type { Meta, StoryObj } from '@storybook/react-vite'

import { LoadingFallback } from '@/components/molecules/Fallbacks/Fallbacks'
import { FallbackPanel } from '@/components/molecules/Fallbacks/FallbackPanel'
import { countrySite } from '@/lib/country-sites'
import { mockLeafRegion } from '@/mocks/regions'
// The real geocoder, not a stand-in: a mocked field would prove nothing about the one thing
// worth seeing, that it fits the column and names itself without a prompt line. Views are
// leaves, since nothing imports a story, so this does not invert the component layering.
import { SearchField } from '@/views/shared'
import { ViewStory, type StoryErrorKey } from '@/views/story-harness'

const meta = {
  component: FallbackPanel,
  args: { kind: 'empty', align: 'start' },
  // The geocoder is an element, and the report text and onward control are the caller's.
  argTypes: {
    children: { control: false },
    onward: { control: false },
    reportContext: { control: false },
  },
  parameters: { layout: 'padded' },
  render: (args) => (
    <div className="h-80 w-full">
      <FallbackPanel {...args} />
    </div>
  ),
} satisfies Meta<typeof FallbackPanel>

export default meta

type Story = StoryObj<typeof meta>

/**
 * A region whose programs have all ended, as the events list shows it: the body of a drawer, from
 * the top-left, with the onward link and a search field of its own.
 */
export const Default: Story = {
  args: { children: <SearchField label="Or search for a place" /> },
}

/** Shown via Suspense while a panel's data loads. */
export const Loading: Story = {
  parameters: { controls: { disable: true } },
  render: () => (
    <div className="h-80 w-full">
      <LoadingFallback />
    </div>
  ),
}

/** A dead link, in the register an empty list uses. */
export const NotFoundRegion: Story = {
  args: { kind: 'not-found-region', children: <SearchField label="Or search for a place" /> },
}

/** A class that is running but cannot be joined: full, ended, or registration closed. The organiser's number leads. */
export const Unavailable: Story = {
  args: {
    kind: 'unavailable',
    message: 'This class is full.',
    contact: { phone: '+44 20 1234 5678', name: 'Anna' },
  },
}

/** The same with nobody to call: the viewer is pointed at another class nearby. */
export const UnavailableNoContact: Story = {
  args: { kind: 'unavailable', message: 'This class is full.' },
}

/** A search with nothing near: the only row that offers nothing, since "Show distant events" sits below it. */
export const NoNearby: Story = {
  args: { kind: 'no-nearby', values: { km: 300 } },
}

/** A searched country listing no programs at all: the one link that leaves the widget. */
export const CountrySite: Story = {
  args: {
    kind: 'country-site',
    values: { country: 'Iceland' },
    offer: {
      kind: 'country-site',
      path: countrySite('IS') ?? 'https://sahajayoga.is/',
      name: 'Iceland',
      countryCode: 'IS',
    },
  },
}

/** The window a failure is drawn in: a whole drawer, as the harness draws every view. */
const FAILURE_PARAMETERS = {
  layout: 'fullscreen',
  controls: { disable: true },
  docs: { story: { inline: false, height: '720px' } },
}

// A fetch failure thrown inside the drawer's own boundary, exactly as a failing view's query
// throws it, so `DrawerErrorFallback` classifies it for real. Every view reaches these, so they
// are shown here once rather than on each view.
const failure = (state: StoryErrorKey): Story => ({
  parameters: FAILURE_PARAMETERS,
  render: () => (
    <ViewStory example="fallbacks" path={mockLeafRegion.path} state={state}>
      {null}
    </ViewStory>
  ),
})

/** The connection dropped: try again only, since connectivity is not ours to fix. */
export const Offline = failure('Offline')

/** A 5xx, or an empty body: try again, with the report action beneath it. */
export const Server = failure('Server')

/** The embed's API key was rejected: report only, since nothing a viewer can press will help. */
export const Config = failure('Config')

/** Anything unrecognized, a schema mismatch included: both try again and report. */
export const Unknown = failure('Unknown')
