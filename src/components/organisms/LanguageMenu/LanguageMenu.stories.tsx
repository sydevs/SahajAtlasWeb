import type { Story, StoryDefault } from '@ladle/react'

import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'

import { StorySection, StoryWrapper } from '../../ladle'

import { LanguageMenu } from './LanguageMenu'

import embed from '@/config/embed'
import { atlasConfigQuery } from '@/config/api/fetch'

export default { title: 'Organisms' } satisfies StoryDefault

/**
 * The atlas's own language, where a host lists several on its script (`locale=en,fr,de`). Each
 * row it ends: a toolbar's, the map's floating buttons, and a drawer header's icons. Picking
 * stores the choice; the app applies it, so the button here keeps naming the language it opened in.
 */
export const Default: Story = () => {
  const client = useQueryClient()

  // What the loader and SahajCloud would hand over: the host's list, and the published set.
  useState(() => {
    embed.config = { ...embed.config, locale: 'en,fr,de' }
    client.setQueryData(atlasConfigQuery().queryKey, {
      availableLocales: ['en', 'fr', 'de'],
      reportIssueForm: null,
    })

    return null
  })

  return (
    <StoryWrapper>
      <StorySection title="In a toolbar">
        <div className="flex justify-end">
          <LanguageMenu />
        </div>
      </StorySection>
      <StorySection title="Over the map">
        <div className="flex justify-end rounded-lg bg-gray-4 p-4">
          <LanguageMenu variant="floating" />
        </div>
      </StorySection>
      <StorySection title="In a drawer header">
        <div className="flex justify-end">
          <LanguageMenu
            headerProps={{ isIconOnly: true, size: 'sm', variant: 'ghost' }}
            variant="header"
          />
        </div>
      </StorySection>
    </StoryWrapper>
  )
}

Default.storyName = 'Language Menu'
