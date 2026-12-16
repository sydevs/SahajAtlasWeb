import type { Story, StoryDefault } from '@ladle/react'

import { ChevronDown, MapPin } from 'lucide-react'

import { StoryWrapper, StorySection } from '../../ladle'
import { Checkbox } from '../Checkbox'

import { Popover } from './Popover'

export default {
  title: 'Atoms',
} satisfies StoryDefault

const sizes = ['sm', 'md', 'lg'] as const

// A plain styled trigger. The Popover wrapper makes it the focusable
// `role="button"`. So the trigger itself must not be an interactive element.
// Nesting a real <button> inside would give two focus stops for one control.
const triggerClass =
  'inline-flex cursor-pointer items-center gap-2 rounded-lg border border-gray-7 px-4 py-2 text-sm font-medium text-foreground pointer-coarse:min-h-11'

/**
 * Popover — a portaled popover shell with viewport-aware placement (flip and
 * shift), built on Floating UI. It frames arbitrary content and takes its
 * ARIA role from `role`. A menu renders the `Menu` atom's parts instead, which
 * bring Radix's roving focus and typeahead. Panel chrome uses the Radix
 * semantic tokens, so it follows light and dark mode and the accent theme.
 */
export const Default: Story = () => (
  <StoryWrapper>
    <StorySection description="Panel min-width scales with the size prop." title="Sizes">
      <div className="flex flex-wrap gap-4">
        {sizes.map((size) => (
          <StorySection key={size} title={size} variant="subsection">
            <Popover
              size={size}
              trigger={
                <span className={triggerClass}>
                  {size}
                  <ChevronDown size={16} />
                </span>
              }
            >
              <div className="p-3 text-sm text-foreground">Panel content ({size})</div>
            </Popover>
          </StorySection>
        ))}
      </div>
    </StorySection>

    <StorySection
      description="The panel opens on side and flips/shifts to stay on screen. Portaled, so it is never clipped by an overflow ancestor."
      title="Placement"
    >
      <div className="flex flex-wrap gap-6">
        {(['bottom', 'top', 'left', 'right'] as const).map((side) => (
          <StorySection key={side} title={`side="${side}"`} variant="subsection">
            <Popover
              align="center"
              side={side}
              trigger={<span className={triggerClass}>Open {side}</span>}
            >
              <div className="p-3 text-sm text-foreground">Opens {side}</div>
            </Popover>
          </StorySection>
        ))}
      </div>
    </StorySection>

    <StorySection
      description="`role` drives the ARIA contract. A rich content panel is a dialog and should carry an `ariaLabel` so it is announced."
      title="Roles"
    >
      <div className="flex flex-wrap gap-4">
        <Popover
          aria-label="Filters"
          role="dialog"
          trigger={<span className={triggerClass}>role=&quot;dialog&quot;</span>}
        >
          <div className="p-3 text-sm text-foreground">Rich panel content</div>
        </Popover>
        <Popover fullWidth trigger={<span className={triggerClass}>fullWidth</span>}>
          <div className="p-3 text-sm text-foreground">Panel matches the trigger width</div>
        </Popover>
      </div>
    </StorySection>

    <StorySection inContext={true} title="Examples">
      <div className="flex items-center gap-4 text-gray-12">
        <span className="text-sm">Filter</span>
        <Popover
          align="end"
          aria-label="Countries"
          role="dialog"
          trigger={
            <span className={triggerClass}>
              <MapPin size={18} />
              All countries
            </span>
          }
        >
          <div className="flex flex-col gap-2 p-3">
            <Checkbox appearance="checkbox">India</Checkbox>
            <Checkbox appearance="checkbox">France</Checkbox>
          </div>
        </Popover>
      </div>
    </StorySection>

    <div />
  </StoryWrapper>
)

Default.storyName = 'Popover'
