import type { Meta, StoryObj } from '@storybook/react-vite'

import {
  Skeleton,
  SkeletonBlock,
  SkeletonGroup,
  SkeletonLine,
} from '@/components/organisms/Skeleton/Skeleton'

const meta = {
  component: Skeleton,
  args: { cta: true, direction: 'left' },
  // A panel's content: the drawer supplies this box around it.
  render: (args) => (
    <div className="flex h-[560px] w-[384px] flex-col overflow-clip rounded-2xl border border-divider bg-background">
      <Skeleton {...args} />
    </div>
  ),
} satisfies Meta<typeof Skeleton>

export default meta

type Story = StoryObj<typeof meta>

/** The first screen: the search field and Filters, over place rows. */
export const Default: Story = {}

/** The search field over Filters and Sort, then class cards. */
export const SearchResults: Story = {
  args: { entry: { kind: 'search', path: '/search' } },
}

/** Back, the title, the search box under it, then its places. */
export const CountryOrRegion: Story = {
  args: { entry: { kind: 'region', slug: 'gb', path: '/gb' } },
}

/**
 * Back and the title, with the search box under it on a city, then class cards. Before the region
 * tree arrives the route guesses rows or cards by its depth, which `level` corrects: a city
 * directly under its country would show place rows.
 */
export const City: Story = {
  args: { entry: { kind: 'region', slug: 'prague', path: '/cz/prague' }, level: 'city' },
}

/** Back and the title, then class cards: there is no search box on a place's online classes. */
export const OnlineClasses: Story = {
  args: { entry: { kind: 'online', regionSlug: 'gb', path: '/gb/online' } },
}

/**
 * Back and the title in the class page's own header, then its chips, when and where, Register and
 * its words. On the phone sheet Register pins to the foot, so the placeholder leaves it out.
 */
export const ClassPage: Story = {
  args: { entry: { kind: 'event', id: 1817, path: '/gb/south-east/london/1817' } },
}

/**
 * Back, the title and its reassurance line, then the class's summary card over a labelled field
 * each. Register pins to the foot, so the placeholder leaves it out.
 */
export const Registering: Story = {
  args: {
    entry: {
      kind: 'register',
      eventPath: '/gb/south-east/london/1817',
      path: '/gb/south-east/london/1817/register',
    },
  },
}

/** The title beside its close button, then the questions in their order. */
export const Filters: Story = {
  args: { entry: { kind: 'filters', path: '/filters' } },
}

/** The calendar's controls over a weekday row and the month grid. */
export const CalendarMonth: Story = {
  args: { entry: { kind: 'calendar', path: '/calendar', view: 'month' } },
}

/** The same controls, with the week's dates on their own line over each day's classes. */
export const CalendarWeek: Story = {
  args: { entry: { kind: 'calendar', path: '/calendar/week', view: 'week' } },
}

const TEXT = ['text-xs', 'text-sm', 'text-base', 'text-lg', 'text-xl'] as const

/**
 * The shapes a panel is built from, for a view that draws its own loading state. A line takes the
 * text classes of the line it stands for, so it is exactly that line's height; a block is any
 * other shape, sized by the caller.
 */
export const LinesAndBlocks: Story = {
  argTypes: {
    cta: { control: false },
    direction: { control: false },
    entry: { control: false },
    level: { control: false },
  },
  render: () => (
    <div className="flex flex-col gap-6">
      <div className="grid max-w-xl grid-cols-[auto_1fr_1fr] items-start gap-x-6 gap-y-2">
        {TEXT.map((size) => (
          <div key={size} className="contents">
            <code className="text-xs text-gray-11">{size}</code>
            <SkeletonGroup className="border-y border-dashed border-divider">
              <SkeletonLine className={size} width="w-3/4" />
            </SkeletonGroup>
            <div className={`border-y border-dashed border-divider ${size}`}>
              Evening meditation
            </div>
          </div>
        ))}
      </div>
      <SkeletonGroup className="flex max-w-md items-center gap-3">
        <SkeletonBlock className="h-6 w-6 rounded-full" />
        <SkeletonBlock className="h-5 w-24" />
        <SkeletonBlock className="h-10 flex-1" />
      </SkeletonGroup>
    </div>
  ),
}
