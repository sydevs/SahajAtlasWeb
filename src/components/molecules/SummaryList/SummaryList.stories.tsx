import type { Story, StoryDefault } from '@ladle/react'

import { StorySection, StoryWrapper } from '../../ladle'

import { SummaryList } from './SummaryList'

import { Button } from '@/components/atoms/Button'

export default { title: 'Molecules' } satisfies StoryDefault

const edit = (label: string) => (
  <Button aria-label={`Edit: ${label}`} color="primary" size="sm" variant="ghost">
    Edit
  </Button>
)

/**
 * Labelled lines with an action at each end. The add-a-class flow's Check reads a listing back
 * with it, and a correction's Check shows each change as Was and Now.
 */
export const Default: Story = () => (
  <StoryWrapper>
    <StorySection
      description="A new listing read back before it is sent: Edit on each line, and an optional part left empty as a muted 'Not added' with Add."
      title="Listing"
    >
      <SummaryList
        className="w-[352px]"
        rows={[
          {
            id: 'name',
            label: 'Class name',
            value: 'Evening Meditation at Balham Library',
            action: edit('Class name'),
          },
          {
            id: 'when',
            label: 'When',
            value: 'Every Thursday · 7:00 – 8:30 PM',
            action: edit('When'),
          },
          {
            id: 'where',
            label: 'Where',
            value: 'Balham Library, 16 Ramsden Rd, London · Upstairs hall',
            action: edit('Where'),
          },
          {
            id: 'website',
            label: 'Website',
            value: 'Not added',
            muted: true,
            action: (
              <Button color="primary" size="sm" variant="ghost">
                Add
              </Button>
            ),
          },
        ]}
      />
    </StorySection>

    <StorySection
      description="A correction's changes: each line as Was and Now, with Undo at its end."
      title="Changes"
    >
      <SummaryList
        changeLabels={{ previous: 'Was', current: 'Now' }}
        className="w-[352px]"
        rows={[
          {
            id: 'when',
            label: 'When',
            previous: 'Every Wednesday · 7:30 – 8:45 PM',
            value: 'Every Thursday · 7:30 – 8:45 PM',
            action: (
              <Button color="primary" size="sm" variant="ghost">
                Undo
              </Button>
            ),
          },
        ]}
      />
    </StorySection>
  </StoryWrapper>
)

Default.storyName = 'Summary List'
