import { useEffect } from 'react'
import { Controls, Description, Primary, Stories, Title, useOf } from '@storybook/addon-docs/blocks'
import { UPDATE_STORY_ARGS } from 'storybook/internal/core-events'
import { addons } from 'storybook/preview-api'

/**
 * Storybook's own Docs page, less one repeat: its list of stories would show `Default` a second
 * time, directly under the adjustable copy of it.
 */
export function ComponentPage() {
  const { story } = useOf('story', ['story'])

  // The table first reads a setting AFTER its `mapping`, so a mapped one (`icon`, `onClose`)
  // opens with nothing chosen. An update that changes nothing makes Storybook send the table the
  // settings as the controls hold them.
  useEffect(() => {
    addons.getChannel().emit(UPDATE_STORY_ARGS, { storyId: story.id, updatedArgs: {} })
  }, [story.id])

  return (
    <>
      <Title />
      <Description />
      <Primary />
      <Controls />
      <Stories includePrimary={false} />
    </>
  )
}
