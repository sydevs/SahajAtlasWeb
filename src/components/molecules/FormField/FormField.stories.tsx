import type { Meta, StoryObj } from '@storybook/react-vite'

import { useState } from 'react'
import { fn } from 'storybook/test'
import { ClipboardList, ExternalLink } from 'lucide-react'

import { Input } from '@/components/atoms/Input'
import { RadioGroup } from '@/components/atoms/RadioGroup'
import { Textarea } from '@/components/atoms/Textarea'
import { FormField } from '@/components/molecules/FormField'

const meta = {
  component: FormField,
  args: {
    label: 'Your name',
    htmlFor: 'ff-default',
    announceError: true,
    children: (control) => <Input {...control} />,
  },
  // The text slots take words here. The control and its wiring are fixed by each story.
  argTypes: {
    label: { control: 'text' },
    help: { control: 'text' },
    warning: { control: 'text' },
    error: { control: 'text' },
    children: { control: false },
    htmlFor: { control: false },
    as: { control: false },
    filter: { control: 'boolean' },
    clear: { control: false },
  },
  decorators: [
    (Story) => (
      <div className="max-w-sm">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof FormField>

export default meta

// The props are a union (a single control or a fieldset), which `StoryObj` cannot infer from `meta`.
type Story = StoryObj<typeof FormField>

/** A field the form needs: a label over the control, with no marker. */
export const Default: Story = {}

/** A line under the control that says what it is for, as the sign-up form's email field has. */
export const Help: Story = {
  args: {
    help: 'We send the joining details here.',
    htmlFor: 'ff-help',
    label: 'Email address',
    children: (control) => <Input {...control} type="email" />,
  },
}

/** A caution that never blocks, such as a date that looks unlikely: it takes the help's place. */
export const Warning: Story = {
  args: {
    warning: 'That date is more than a year away.',
    htmlFor: 'ff-warning',
    label: 'First class',
    children: (control) => <Input {...control} defaultValue="2028-03-01" />,
  },
}

/**
 * A field that failed validation: the error replaces the help while it shows, and announces itself
 * unless the form validates as the visitor types.
 */
export const WithError: Story = {
  args: {
    error: 'Enter a valid email address.',
    help: 'We send the joining details here.',
    htmlFor: 'ff-error',
    label: 'Email address',
    children: (control) => <Input {...control} defaultValue="anna@" type="email" />,
  },
}

/** A field that may be left empty says "(optional)"; a needed one carries no marker. */
export const Optional: Story = {
  args: {
    optional: true,
    htmlFor: 'ff-optional',
    label: 'Your question',
    children: (control) => <Textarea {...control} rows={2} />,
  },
}

/** A filter's question is neither needed nor optional, so it carries no marker either way. */
export const Filter: Story = {
  args: {
    filter: true,
    htmlFor: 'ff-filter',
    label: 'Language',
    children: (control) => <Input {...control} placeholder="Any language" />,
  },
}

/** A filter question with its own Clear link, which resets just that question. */
export const Clearable: Story = {
  args: {
    filter: true,
    htmlFor: 'ff-clear',
    label: 'Language',
    clear: { label: 'Clear', active: true, onClear: fn() },
    children: (control) => <Input {...control} defaultValue="French" />,
  },
}

/** One question with several controls or choices: a fieldset, named by its legend. */
export const Fieldset: Story = {
  args: {
    as: 'fieldset',
    label: 'Where do people sign up?',
    name: 'ff-signup',
    children: (control) => <SignupChoice {...control} />,
  },
}

function SignupChoice(control: object) {
  const [signup, setSignup] = useState('elsewhere')

  return (
    <RadioGroup
      {...control}
      name="ff-signup"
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
  )
}
