import type { Story, StoryDefault } from '@ladle/react'

import { useMemo } from 'react'

import { SeedSearchParams, StorySection, StoryWrapper } from '../../ladle'

import { FilterNotice } from './FilterNotice'

import { DEFAULT_FILTERS, filtersToParams } from '@/lib/shape'

export default { title: 'Organisms' } satisfies StoryDefault

// Each case's answers go in the URL, the filters' own source of truth, so the counts behind the
// recovery offer are the story feed's real ones. One case at a time: there is one query to seed.
const EXAMPLES = {
  'Nothing matches': { format: 'online', languages: ['ja'] },
  'Nothing matches, one answer': { languages: ['ko'] },
  // The story feed holds no Korean class and no one-off class, so each removal still leaves nothing.
  'Nothing matches, no single way out': { languages: ['ko'], cadence: 'once' },
  'Filters hide classes': { daysOfWeek: [2] },
} as const satisfies Record<string, Partial<typeof DEFAULT_FILTERS>>

type Example = keyof typeof EXAMPLES

const DESCRIPTIONS: Record<Example, string> = {
  'Nothing matches':
    'Nothing matches, and removing one answer brings classes back: that removal leads.',
  'Nothing matches, one answer':
    'Removing the only answer is what Clear filters would do, so the removal stands alone.',
  'Nothing matches, no single way out':
    'No single removal brings any back, so Clear filters is the way out.',
  'Filters hide classes':
    "After a searched place's list, when the filters hide some of its in-person classes.",
}

/**
 * FilterNotice — what every list of classes says about its filters. Where they emptied the list,
 * one line and the ways out as links: the one removal that brings classes back, where a single one
 * does, and Clear filters beside it where that removal would leave another answer. Where they hide
 * some of the area's in-person classes, one line after the list. Clear keeps the place.
 */
export const Default: Story<{ example: Example }> = ({ example }) => {
  // Stable per case, so `SeedSearchParams` seeds once rather than on every render.
  const params = useMemo(
    () => filtersToParams({ ...DEFAULT_FILTERS, ...EXAMPLES[example] }),
    [example],
  )

  return (
    <SeedSearchParams params={params}>
      <StoryWrapper>
        <StorySection description={DESCRIPTIONS[example]} title={example}>
          {example === 'Filters hide classes' ? (
            <>
              <FilterNotice count={4} kind="hidden" />
              <FilterNotice count={1} kind="hidden" />
            </>
          ) : (
            <FilterNotice kind="no-match" />
          )}
        </StorySection>
        <div />
      </StoryWrapper>
    </SeedSearchParams>
  )
}

Default.storyName = 'Filter Notice'
Default.argTypes = {
  example: {
    name: 'Example',
    options: Object.keys(EXAMPLES),
    control: { type: 'radio' },
    defaultValue: 'Nothing matches',
  },
}
