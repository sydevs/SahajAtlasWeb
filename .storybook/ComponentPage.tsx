import { Controls, Description, Primary, Stories, Title } from '@storybook/addon-docs/blocks'

/**
 * Storybook's own Docs page, less one repeat: its list of stories would show `Default` a second
 * time, directly under the adjustable copy of it.
 */
export function ComponentPage() {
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
