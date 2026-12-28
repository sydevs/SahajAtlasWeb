import type { Meta, StoryObj } from '@storybook/react-vite'

import { EventChips } from '@/components/molecules/EventChips'

const meta = {
  component: EventChips,
  args: { type: 'Weekly class', languages: ['en'] },
} satisfies Meta<typeof EventChips>

export default meta

type Story = StoryObj<typeof meta>

/** A class's page: the type is named and every language folds into one chip. */
export const Default: Story = {}

/** A class held in several languages. */
export const Languages: Story = { args: { languages: ['en', 'fr', 'es'] } }

/** A class meeting today carries a Today chip on its card. */
export const Today: Story = { args: { type: undefined, languages: ['fr'], today: true } }
