import type { Meta, StoryObj } from '@storybook/react-vite'

import { useState } from 'react'
import { ClipboardList, ExternalLink } from 'lucide-react'

import { Input } from '@/components/atoms/Input'
import { RadioGroup } from '@/components/atoms/RadioGroup'
import { Textarea } from '@/components/atoms/Textarea'
import { InputField } from '@/components/molecules/InputField'

const meta = {
  component: InputField,
  parameters: { frame: 'panel' },
  args: { label: 'Your name', name: 'if-default', children: <Input /> },
} satisfies Meta<typeof InputField>

export default meta

type Story = StoryObj<typeof meta>

/** A field that may be left empty says "(optional)". */
export const Default: Story = {}

/** A field the form needs: a label over the input, with no marker. */
export const Required: Story = {
  args: {
    label: 'Your question',
    name: 'if-required',
    required: true,
    children: <Textarea rows={2} />,
  },
}

/** A line under the input that says what it is for, as the sign-up form's email field has. */
export const WithHelp: Story = {
  args: {
    label: 'Email address',
    name: 'if-help',
    help: 'We send the joining details here.',
    children: <Input type="email" />,
  },
}

/** A caution that never blocks, such as a date that looks unlikely: it takes the help's place. */
export const Warning: Story = {
  args: {
    label: 'First class',
    name: 'if-warning',
    warning: 'That date is more than a year away.',
    children: <Input defaultValue="2028-03-01" />,
  },
}

/**
 * A field that failed validation: the error replaces the help while it shows, and announces itself
 * unless the form validates as the visitor types.
 */
export const Invalid: Story = {
  args: {
    label: 'Email address',
    name: 'if-error',
    error: 'Enter a valid email address.',
    help: 'We send the joining details here.',
    children: <Input defaultValue="anna@" type="email" />,
  },
}

/** A group of choices is named by the field's label, with no fieldset. */
export const Group: Story = {
  args: {
    label: 'Where do people sign up?',
    name: 'if-group',
    children: <SignupChoice />,
  },
}

function SignupChoice() {
  const [signup, setSignup] = useState('elsewhere')

  return (
    <RadioGroup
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
