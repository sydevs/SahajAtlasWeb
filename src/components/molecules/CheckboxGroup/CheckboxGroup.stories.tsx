import type { Meta, StoryObj } from '@storybook/react-vite'

import { useState } from 'react'

import {
  CheckboxGroup,
  type CheckboxGroupOption,
  type CheckboxGroupProps,
} from '@/components/molecules/CheckboxGroup'

const LANGUAGES = [
  ['English', 333],
  ['French', 44],
  ['German', 43],
  ['Spanish', 38],
  ['Hindi', 31],
  ['Italian', 24],
  ['Portuguese', 19],
  ['Dutch', 19],
  ['Romanian', 12],
  ['Polish', 9],
  ['Swedish', 8],
  ['Čeština', 8],
  ['Japanese', 0],
] as const

const options = (n: number): CheckboxGroupOption[] =>
  LANGUAGES.slice(0, n).map(([label, count]) => ({
    value: label,
    label,
    count,
    disabled: count === 0,
  }))

// The group is controlled, so each story keeps the checked values itself.
function Controlled(args: CheckboxGroupProps) {
  const [value, setValue] = useState(args.value)

  return (
    <div className="w-72">
      <CheckboxGroup {...args} value={value} onChange={setValue} />
    </div>
  )
}

const meta = {
  component: CheckboxGroup,
  args: {
    'aria-label': 'Language',
    options: options(LANGUAGES.length),
    searchLabel: 'Search languages',
    value: ['Swedish', 'Polish'],
    onChange: () => {},
  },
  render: (args) => <Controlled {...args} />,
} satisfies Meta<typeof CheckboxGroup>

export default meta

type Story = StoryObj<typeof meta>

/**
 * The language filter in the search filters: each language with how many classes use it. A long
 * list gets a search box and lifts what is checked to its top; a language no class uses is disabled.
 */
export const Default: Story = {}

/** A short list, as a filter with few choices: no search box, and rows keep their order. */
export const ShortList: Story = { args: { options: options(5), value: ['French'] } }
