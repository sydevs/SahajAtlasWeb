import type { StorybookConfig } from '@storybook/react-vite'

/**
 * The sidebar, in order. A component's place follows the folder its file lives in — no story
 * file declares a `title` — so the menu cannot drift from the tree (sydevs/SahajCloud#902).
 */
export const SECTIONS = ['Foundations', 'Atoms', 'Molecules', 'Organisms', 'Views'] as const

/**
 * Proposals are mock-ups, not components the app ships (sydevs/SahajCloud#910). Their folder is
 * read only when `STORYBOOK_PROPOSALS` is set, so a normal build's sidebar and component manifest
 * hold none of them, and an agent asking what exists is never offered one.
 */
export const storyEntries = (withProposals: boolean) => [
  { directory: '../src/storybook/foundations', files: '*.stories.tsx' },
  { directory: '../src/components/atoms', titlePrefix: 'Atoms', files: '**/*.stories.tsx' },
  { directory: '../src/components/molecules', titlePrefix: 'Molecules', files: '**/*.stories.tsx' },
  { directory: '../src/components/organisms', titlePrefix: 'Organisms', files: '**/*.stories.tsx' },
  { directory: '../src/views', titlePrefix: 'Views', files: '**/*.stories.tsx' },
  ...(withProposals
    ? [{ directory: '../src/proposals', titlePrefix: 'Proposals', files: '**/*.stories.tsx' }]
    : []),
]

const config: StorybookConfig = {
  framework: {
    name: '@storybook/react-vite',
    options: { builder: { viteConfigPath: '.storybook/vite.config.ts' } },
  },
  stories: storyEntries(Boolean(process.env.STORYBOOK_PROPOSALS)),
  addons: ['@storybook/addon-docs', '@storybook/addon-a11y'],
  // The crawler refusal the published library answers with.
  // ⚠ Never `../public`: that is the app's deploy directory, and its `_headers` are the app's.
  staticDirs: ['./static'],
  core: { disableTelemetry: true },
  // The Actions tab logs callbacks as you click. A story that cares whether one fired says so
  // in its script, where a check reads it.
  features: { actions: false },
}

export default config
