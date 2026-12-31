import type { Meta, StoryObj } from '@storybook/react-vite'

import { expect, userEvent, within } from 'storybook/test'

import { LanguageMenu } from '@/components/organisms/LanguageMenu'
import { atlasConfigQuery } from '@/config/api/fetch'
import embed from '@/config/embed'
import { queryClient } from '@/config/query-client'
import { useLocalePick } from '@/config/store'
import { OWN_FRAME_STORY } from '@/storybook'

// What the loader and SahajCloud would hand over: the host's list on its script, and the set
// SahajCloud publishes. The menu draws nothing without both.
function offerLanguages() {
  const { config } = embed
  const { queryKey } = atlasConfigQuery()

  embed.config = { ...config, locale: 'en,fr,de' }
  queryClient.setQueryData(queryKey, {
    availableLocales: ['en', 'fr', 'de'],
    reportIssueForm: null,
  })

  return () => {
    embed.config = config
    queryClient.removeQueries({ queryKey })
    useLocalePick.setState({ picked: null })
  }
}

const meta = {
  component: LanguageMenu,
  beforeEach: offerLanguages,
  parameters: { ...OWN_FRAME_STORY },
} satisfies Meta<typeof LanguageMenu>

export default meta

type Story = StoryObj<typeof meta>

/** Ending a toolbar's row: the globe, the current language's code and a chevron. */
export const Default: Story = {}

/**
 * The menu open: each listed language named in itself, with a check on the current one. A pick is
 * stored for the app to apply, so the button here keeps naming the language it opened in.
 */
export const Open: Story = {
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body)

    await userEvent.click(await body.findByRole('button', { name: /display language/i }))
    await expect(await body.findByRole('menuitemradio', { name: 'Français' })).toBeVisible()
  },
}
