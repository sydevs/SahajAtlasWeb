import type { Story, StoryDefault } from '@ladle/react'

import { Funnel } from 'lucide-react'

import { StorySection, StoryWrapper } from '../../ladle'

import { ListToolbar } from './ListToolbar'

import { Button } from '@/components/atoms/Button'

export default { title: 'Molecules' } satisfies StoryDefault

// A stand-in for the view-level FilterButton, which drives the drawer
// stack. The toolbar only lays its children out, so the story supplies a
// plain ghost button.
const FiltersButton = () => (
  <Button size="sm" variant="ghost">
    <Funnel size={18} />
    Filters
  </Button>
)

/**
 * ListToolbar — the controls row above a results list: the Filters button
 * at the start. Where the filter buttons show, the view leaves it out.
 */
export const Default: Story = () => (
  <StoryWrapper>
    <StorySection description="A single Filters button, left-aligned." title="Filters">
      <div className="w-full max-w-sm rounded-lg border border-divider">
        <ListToolbar>
          <FiltersButton />
        </ListToolbar>
      </div>
    </StorySection>

    <div />
  </StoryWrapper>
)

Default.storyName = 'List Toolbar'
