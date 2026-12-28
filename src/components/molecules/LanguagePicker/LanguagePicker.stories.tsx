import type { Meta, StoryObj } from '@storybook/react-vite'

import { useArgs } from 'storybook/preview-api'

import { LanguagePicker } from '@/components/molecules/LanguagePicker'

const LANGUAGES = [
  { code: 'en', count: 333 },
  { code: 'fr', count: 44 },
  { code: 'de', count: 43 },
  { code: 'es', count: 38 },
  { code: 'hi', count: 31 },
  { code: 'it', count: 24 },
  { code: 'pt', count: 19 },
  { code: 'nl', count: 19 },
  { code: 'ro', count: 12 },
  { code: 'pl', count: 9 },
  { code: 'sv', count: 8 },
  { code: 'cs', count: 8 },
  { code: 'ja', count: 0 },
]

const meta = {
  component: LanguagePicker,
  parameters: { frame: 'panel' },
  args: {
    'aria-label': 'Language',
    languages: LANGUAGES.slice(0, 5),
    value: ['fr'],
    onChange: () => {},
  },
  // The checked values go back to the `value` control, so a click and the control agree.
  render: function Render(args) {
    const [, updateArgs] = useArgs()

    return <LanguagePicker {...args} onChange={(value) => updateArgs({ value })} />
  },
} satisfies Meta<typeof LanguagePicker>

export default meta

type Story = StoryObj<typeof meta>

/** The language filter with few languages: each with how many classes use it, in a fixed order. */
export const Default: Story = {}

/**
 * Past ten languages the list gets a search box and lifts what is checked to its top; a language
 * no class uses is disabled.
 */
export const Searchable: Story = { args: { languages: LANGUAGES, value: ['sv', 'pl'] } }
