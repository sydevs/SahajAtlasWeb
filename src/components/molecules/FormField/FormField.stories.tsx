import type { Story, StoryDefault } from '@ladle/react'

import { useState } from 'react'
import { ClipboardList, ExternalLink, MapPin, Monitor } from 'lucide-react'

import { StorySection, StoryWrapper } from '../../ladle'

import { FormField } from './FormField'

import { Checkbox } from '@/components/atoms/Checkbox'
import { Input } from '@/components/atoms/Input'
import { RadioGroup } from '@/components/atoms/RadioGroup'
import { Select, SelectItem } from '@/components/atoms/Select'
import { Textarea } from '@/components/atoms/Textarea'
import { ToggleGroup, ToggleGroupItem } from '@/components/atoms/ToggleGroup'

export default { title: 'Molecules' } satisfies StoryDefault

const DAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']

/** The set every form is built from, each control in its field: the "Form atoms" section. */
function FormKit() {
  const [place, setPlace] = useState('offline')
  const [day, setDay] = useState('')
  const [signup, setSignup] = useState('elsewhere')
  const [topic, setTopic] = useState('')

  return (
    <div className="flex max-w-sm flex-col gap-5">
      <FormField htmlFor="kit-text" label="Text — Input">
        {(control) => <Input {...control} defaultValue="Balham Library" />}
      </FormField>
      <FormField optional htmlFor="kit-long" label="Long text — Textarea">
        {(control) => <Textarea {...control} rows={2} />}
      </FormField>
      <FormField htmlFor="kit-select" label="A list to pick from — Select">
        {(control) => (
          <Select {...control} placeholder="Choose one" value={topic} onValueChange={setTopic}>
            <SelectItem value="wrong">Something is wrong</SelectItem>
            <SelectItem value="idea">An idea</SelectItem>
          </Select>
        )}
      </FormField>
      <FormField as="fieldset" label="One tap, with a hint — RadioGroup cards" name="kit-place">
        {(control) => (
          <RadioGroup
            {...control}
            className="grid grid-cols-2"
            name="kit-place"
            options={[
              { value: 'offline', label: 'In person', hint: 'At a venue', icon: MapPin },
              { value: 'online', label: 'Online', hint: 'Zoom or similar', icon: Monitor },
            ]}
            value={place}
            onChange={setPlace}
          />
        )}
      </FormField>
      <FormField
        as="fieldset"
        error={day ? undefined : 'Choose the day it meets.'}
        label="Short choices — ToggleGroup"
        name="kit-day"
      >
        {(control) => (
          <ToggleGroup
            {...control}
            required
            className="grid grid-cols-7 gap-0.5"
            size="md"
            type="single"
            value={day}
            onValueChange={setDay}
          >
            {DAYS.map((label, index) => (
              <ToggleGroupItem key={index} value={String(index + 1)}>
                {label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        )}
      </FormField>
      <FormField as="fieldset" label="Longer choices — RadioGroup" name="kit-signup">
        {(control) => (
          <RadioGroup
            {...control}
            name="kit-signup"
            options={[
              {
                value: 'here',
                label: 'On the class’s page',
                hint: 'People fill in a short form there.',
                icon: ClipboardList,
              },
              {
                value: 'elsewhere',
                label: 'On Meetup or another site',
                hint: 'We’ll ask our admins to link the button to your page.',
                icon: ExternalLink,
              },
            ]}
            value={signup}
            onChange={setSignup}
          />
        )}
      </FormField>
      <Checkbox appearance="checkbox">Yes or no — Checkbox</Checkbox>
    </div>
  )
}

/**
 * FormField — the shell every form shares: a label over the control, and help text under it that
 * an error replaces while it shows. A group of choices is a fieldset named by its legend.
 */
export const Default: Story = () => (
  <StoryWrapper>
    <StorySection description="A label over the control, and nothing else." title="Variants">
      <StorySection title="Minimal" variant="subsection">
        <div className="max-w-sm">
          <FormField htmlFor="ff-name" label="Your name">
            {(control) => <Input {...control} />}
          </FormField>
        </div>
      </StorySection>
      <StorySection title="Maximal" variant="subsection">
        <div className="max-w-sm">
          <FormField
            help="We send the joining details here."
            htmlFor="ff-email"
            label="Email address"
          >
            {(control) => <Input {...control} type="email" />}
          </FormField>
        </div>
      </StorySection>
    </StorySection>

    <StorySection
      description="An error replaces the help text while it shows, and announces itself unless the form validates as the visitor types."
      title="States"
    >
      <div className="max-w-sm">
        <FormField
          error="Enter a valid email address."
          help="We send the joining details here."
          htmlFor="ff-invalid"
          label="Email address"
        >
          {(control) => <Input {...control} defaultValue="anna@" type="email" />}
        </FormField>
      </div>
    </StorySection>

    <StorySection
      description="Every field is needed unless it says otherwise: a needed field carries no marker, and one that may be left empty says “(optional)” after its label. A filter’s question is neither."
      title="Needed or optional"
    >
      <div className="flex max-w-sm flex-col gap-4">
        <FormField htmlFor="ff-need-name" label="Your name">
          {(control) => <Input {...control} />}
        </FormField>
        <FormField optional htmlFor="ff-need-question" label="Your question">
          {(control) => <Textarea {...control} rows={2} />}
        </FormField>
        <FormField filter htmlFor="ff-need-filter" label="Language">
          {(control) => <Input {...control} placeholder="Any language" />}
        </FormField>
      </div>
    </StorySection>

    <StorySection description="Every control a form uses, each in its field." title="Form atoms">
      <FormKit />
    </StorySection>

    <StorySection
      description="A short form, as the report-issue form lays it out."
      inContext={true}
      title="Examples"
    >
      <div className="flex max-w-sm flex-col gap-4">
        <FormField htmlFor="ff-ex-name" label="Your name">
          {(control) => <Input {...control} defaultValue="Anna" />}
        </FormField>
        <FormField
          optional
          help="Only if you'd like a reply."
          htmlFor="ff-ex-email"
          label="Email address"
        >
          {(control) => <Input {...control} type="email" />}
        </FormField>
        <FormField htmlFor="ff-ex-message" label="What's wrong?">
          {(control) => <Textarea {...control} rows={3} />}
        </FormField>
      </div>
    </StorySection>

    <div />
  </StoryWrapper>
)

Default.storyName = 'Form Field'
