import type { Story, StoryDefault } from '@ladle/react'

import { CircleFlag } from 'react-circle-flags'
import { CalendarClock, MapPin, Plus } from 'lucide-react'

import { StoryWrapper, StorySection } from '../../ladle'

import { ListItem } from './ListItem'

import { FLAG_CDN_URL } from '@/lib/flag-cdn'
import { List } from '@/components/molecules/List'
import { MeditateFigure } from '@/components/atoms/Icons'

export default { title: 'Molecules / List' } satisfies StoryDefault

const FLAG_CLASS = 'h-full w-full rounded-full border border-divider bg-divider'

/**
 * ListItem — a single navigable row: an optional leading glyph, a label with
 * an optional line under it, a count, and a trailing arrow. It backs every
 * row in a region list: the country to region to area drill-down, and the
 * online-classes entry that belongs to no region at all. The card's fixed
 * icon slot keeps every row aligned, whatever goes in it.
 */
export const Default: Story = () => (
  <StoryWrapper>
    <StorySection title="Variants">
      <div className="flex max-w-md flex-col gap-6">
        <StorySection title="Minimal" variant="subsection">
          <List>
            <ListItem count={12} href="#area" label="Cambridge" />
          </List>
        </StorySection>

        <StorySection title="Maximal" variant="subsection">
          <List>
            <ListItem
              count={7}
              description="Includes nearby towns"
              href="#area"
              icon={<CircleFlag cdnUrl={FLAG_CDN_URL} className={FLAG_CLASS} countryCode="gb" />}
              label="Oxford"
            />
          </List>
        </StorySection>
      </div>
    </StorySection>

    <StorySection
      description="The slot sizes and spaces the glyph, so a filled circular flag and a line icon sit on the same baseline and the labels line up. Callers pass the bare glyph — no per-call-site margins."
      title="Icon slot"
    >
      <div className="max-w-md overflow-hidden rounded-lg border border-divider">
        <List>
          <ListItem
            count={41}
            href="#online"
            icon={<MeditateFigure className="text-contrast-10" size={24} />}
            label="Online classes"
          />
          <ListItem
            count={12}
            href="#country"
            icon={<CircleFlag cdnUrl={FLAG_CDN_URL} className={FLAG_CLASS} countryCode="in" />}
            label="India"
          />
          <ListItem count={3} href="#country" label="No flag available" />
        </List>
      </div>
    </StorySection>

    <StorySection
      description="An action row: the add-a-class row that ends a list, set off by a line, its glyph in a tinted circle and its line under the label at body weight."
      title="Action"
    >
      <div className="max-w-md overflow-hidden rounded-lg border border-divider">
        <List>
          <ListItem count={12} href="#country" label="London" />
          <ListItem
            action
            description="Run one, or know of one? Our admins check it before it appears."
            href="#add"
            icon={<Plus aria-hidden size={18} />}
            label="Add a class in London to the map"
          />
        </List>
      </div>
    </StorySection>

    <StorySection
      description="Given onClick instead of href, a row is a button in the same chrome: an answer that opens its own step, as “What needs fixing?” lists them."
      title="As a button"
    >
      <div className="max-w-md overflow-hidden rounded-lg border border-divider">
        <List>
          <ListItem
            icon={<CalendarClock aria-hidden className="text-primary-11" size={20} />}
            label="The day or time changed"
            onClick={() => {}}
          />
          <ListItem
            icon={<MapPin aria-hidden className="text-primary-11" size={20} />}
            label="It moved to a new place"
            onClick={() => {}}
          />
        </List>
      </div>
    </StorySection>

    <StorySection
      description="The country list: online classes lead as a placeless entry, then flagged countries."
      inContext={true}
      title="Examples"
    >
      <div className="max-w-md overflow-hidden rounded-lg border border-divider">
        <List>
          <ListItem
            count={41}
            description="Join from anywhere"
            href="#online"
            icon={<MeditateFigure className="text-contrast-10" size={24} />}
            label="Online classes"
          />
          <ListItem
            count={128}
            href="#country"
            icon={<CircleFlag cdnUrl={FLAG_CDN_URL} className={FLAG_CLASS} countryCode="in" />}
            label="India"
          />
          <ListItem
            count={64}
            href="#country"
            icon={<CircleFlag cdnUrl={FLAG_CDN_URL} className={FLAG_CLASS} countryCode="gb" />}
            label="United Kingdom"
          />
          <ListItem
            count={22}
            href="#country"
            icon={<CircleFlag cdnUrl={FLAG_CDN_URL} className={FLAG_CLASS} countryCode="it" />}
            label="Italy"
          />
        </List>
      </div>
    </StorySection>

    <StorySection
      description="Inside a region, the same card drills into sub-regions — no glyph, so the label starts at the row gutter."
      inContext={true}
      title="Examples"
    >
      <div className="max-w-md overflow-hidden rounded-lg border border-divider">
        <List>
          <ListItem count={12} href="#area" label="Cambridge" />
          <ListItem count={7} href="#area" label="Oxford" />
          <ListItem count={3} href="#area" label="London" />
        </List>
      </div>
    </StorySection>

    <div />
  </StoryWrapper>
)

Default.storyName = 'List Item'
