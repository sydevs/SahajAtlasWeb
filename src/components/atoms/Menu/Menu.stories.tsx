import type { Story, StoryDefault } from '@ladle/react'

import { useState } from 'react'
import { Check, ChevronDown } from 'lucide-react'

import { StorySection, StoryWrapper } from '../../ladle'

import { Menu, menuChrome } from './Menu'

import { Button } from '@/components/atoms/Button'

export default { title: 'Atoms' } satisfies StoryDefault

const inline = menuChrome()
const stacked = menuChrome({ rows: 'stacked' })

const SORTS = [
  { value: 'recommended', label: 'Recommended' },
  { value: 'closest', label: 'Closest' },
  { value: 'soonest', label: 'Soonest' },
]

/**
 * Menu — the dropdown menu every menu in the app renders (SortMenu, AddToCalendar and an event's
 * action menus). Open each one: the surface portals into the theme root, so it
 * draws outside this section's box.
 *
 * The two live menus below are the two shapes the app asks for — a radio group, and a column of
 * link-outs on the taller `stacked` row. The panels under them are the same two skins laid out
 * flat, which is the only way to see both at once and so the only way an unintended difference
 * between them shows up without clicking.
 */
export const Default: Story = () => {
  const [sort, setSort] = useState('recommended')

  return (
    <StoryWrapper>
      <StorySection
        description="Each menu composes Radix through the atom's own parts — `Menu.RadioGroup` included — so a caller imports one name and the surface, rows and offsets come with it."
        title="Menu"
      >
        <div className="flex flex-wrap items-start gap-3">
          <Menu modal={false}>
            <Menu.Trigger asChild>
              <Button color="secondary" variant="flat">
                Sort
                <ChevronDown size={16} />
              </Button>
            </Menu.Trigger>
            <Menu.Content align="start">
              <Menu.RadioGroup value={sort} onValueChange={setSort}>
                {SORTS.map(({ label, value }) => (
                  <Menu.RadioItem key={value} value={value}>
                    {label}
                  </Menu.RadioItem>
                ))}
              </Menu.RadioGroup>
            </Menu.Content>
          </Menu>

          <Menu modal={false} rows="stacked">
            <Menu.Trigger asChild>
              <Button color="secondary" variant="flat">
                Add to calendar
                <ChevronDown size={16} />
              </Button>
            </Menu.Trigger>
            <Menu.Content align="start">
              <Menu.Label>Priya’s class</Menu.Label>
              <Menu.Item>Google Calendar</Menu.Item>
              <Menu.Item>Outlook.com</Menu.Item>
              <Menu.Separator />
              <Menu.Item>
                <span>Download .ics</span>
                <span className="text-xs text-gray-11">Apple Calendar and everything else</span>
              </Menu.Item>
            </Menu.Content>
          </Menu>
        </div>
      </StorySection>

      <StorySection
        background="neutral"
        description="The same two skins, drawn flat. Every panel is one call to the recipe the parts read, so an unintended difference between them is visible here without opening anything. The second row of each carries `data-highlighted`, which is the hover tint without a pointer."
        title="Menu chrome"
      >
        <div className="flex flex-wrap items-start gap-6">
          <figure className="flex flex-col gap-2">
            <figcaption className="text-xs text-gray-11">menuChrome() — the sort menu</figcaption>
            <div className={inline.surface()}>
              <div className={inline.row()}>
                <span className="flex w-4 shrink-0 justify-center">
                  <Check className="text-primary" size={16} />
                </span>
                <span>Recommended</span>
              </div>
              <div className={inline.row()} data-highlighted="">
                <span className="w-4 shrink-0" />
                <span>Closest</span>
              </div>
            </div>
          </figure>

          <figure className="flex flex-col gap-2">
            <figcaption className="text-xs text-gray-11">
              rows: &apos;stacked&apos; — add to calendar
            </figcaption>
            <div className={stacked.surface()}>
              <div className={stacked.row()}>
                <span>Google Calendar</span>
              </div>
              <div className={stacked.row()} data-highlighted="">
                <span>Download .ics</span>
                <span className="text-xs text-gray-11">Apple Calendar and everything else</span>
              </div>
            </div>
          </figure>
        </div>
      </StorySection>
    </StoryWrapper>
  )
}

Default.storyName = 'Menu'
