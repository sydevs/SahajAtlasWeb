import type { Story, StoryDefault } from '@ladle/react'
import type { SkeletonProps } from './Skeleton'

import { StoryWrapper, StorySection } from '../../ladle'

import { Skeleton, SkeletonBlock, SkeletonGroup, SkeletonLine } from './Skeleton'

export default { title: 'Organisms' } satisfies StoryDefault

const TEXT = ['text-xs', 'text-sm', 'text-base', 'text-lg', 'text-xl'] as const

// Each panel is named by the route that opens it, not by a shape written out here: the panel
// derives its own, so a story cannot show a combination no address produces.
const PANELS: { title: string; description: string; props: SkeletonProps }[] = [
  {
    title: 'First screen',
    description: 'The search field and Filters, over place rows.',
    props: {},
  },
  {
    title: 'Search results',
    description: 'The search field over Filters and Sort, then class cards.',
    props: { entry: { kind: 'search', path: '/search' } },
  },
  {
    title: 'A country or region',
    description: 'Back, the title, the search box under it, then its places.',
    props: { entry: { kind: 'region', slug: 'gb', path: '/gb' } },
  },
  {
    title: 'A city, or online classes',
    description:
      'Back and the title (with the search box on a city), then class cards. Before the region tree arrives, the route guesses rows or cards by its depth.',
    props: {
      entry: { kind: 'region', slug: 'london', path: '/gb/south-east/london' },
      level: 'city',
    },
  },
  {
    title: 'A class',
    description:
      'Back and the title, in the class page’s own header, then its chips, when and where, Register and its words. On the phone sheet Register pins to the foot, so the placeholder leaves it out.',
    props: { cta: true, entry: { kind: 'event', id: 1817, path: '/gb/south-east/london/1817' } },
  },
  {
    title: 'Registering for a class',
    description:
      'Back, the title and its reassurance line, then the class’s summary card over a labelled field each. Register pins to the foot, so the placeholder leaves it out.',
    props: {
      entry: {
        kind: 'register',
        eventPath: '/gb/south-east/london/1817',
        path: '/gb/south-east/london/1817/register',
      },
    },
  },
  {
    title: 'Filters',
    description:
      'The title beside its close button, then the questions in their order: where, format, days, and the times of day.',
    props: { entry: { kind: 'filters', path: '/filters' } },
  },
  {
    title: 'Calendar',
    description:
      'The calendar’s controls — Back, the view switch, the date and Filters — over a weekday row and the month grid.',
    props: { entry: { kind: 'calendar', path: '/calendar', view: 'month' } },
  },
  {
    title: 'Calendar — the week',
    description:
      'The same controls, with the week’s dates on their own line, over each day’s classes under its date.',
    props: { entry: { kind: 'calendar', path: '/calendar/week', view: 'week' } },
  },
]

/**
 * Skeleton — the loading panel: a few generic shapes every view draws while its data, or the
 * interface's code, is on its way. The boot panel draws a whole one before the code arrives; a
 * view loading inside the drawer keeps its real header (Back, Calendar and Filters work) over the
 * body.
 */
export const SkeletonStory: Story = () => (
  <StoryWrapper>
    {PANELS.map(({ title, description, props }) => (
      <StorySection key={title} description={description} title={title}>
        <div className="flex h-[560px] w-[384px] flex-col overflow-clip rounded-2xl border border-divider bg-background">
          <Skeleton {...props} />
        </div>
      </StorySection>
    ))}

    <StorySection
      description="The shapes the panel is built from. A line takes the text classes of the line it stands for, so it is exactly that line's height; each sits beside the text it stands in for. A block is any other shape, sized by the caller."
      title="Lines and blocks"
    >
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
      <SkeletonGroup className="mt-6 flex max-w-md items-center gap-3">
        <SkeletonBlock className="h-6 w-6 rounded-full" />
        <SkeletonBlock className="h-5 w-24" />
        <SkeletonBlock className="h-10 flex-1" />
      </SkeletonGroup>
    </StorySection>

    <div />
  </StoryWrapper>
)

SkeletonStory.storyName = 'Skeleton'
