import { Description, Primary, Title } from '@storybook/addon-docs/blocks'

/**
 * A view's Docs page: what the screen is, and its first case. Storybook's own page would replay
 * every case below it, each a whole widget in its own window, and each already has a page in
 * the sidebar.
 */
export function ViewPage() {
  return (
    <>
      <Title />
      <Description />
      <Primary />
    </>
  )
}
