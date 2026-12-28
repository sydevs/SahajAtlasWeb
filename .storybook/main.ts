import type { StorybookConfig } from '@storybook/react-vite'

/**
 * The sidebar, in order. A component's place follows the folder its file lives in — no story
 * file declares a `title` — so the menu cannot drift from the tree (sydevs/SahajCloud#902).
 */
export const SECTIONS = ['Foundations', 'Atoms', 'Molecules', 'Organisms', 'Views'] as const

/** The form controls, listed together under `Atoms/Inputs` while their folders stay flat. */
const INPUTS = 'Checkbox|Input|RadioGroup|Select|Switch|Textarea|ToggleGroup'

/** The full-width rows, listed together under `Molecules/Lists` while their folders stay flat. */
const LISTS = 'EventCard|List|ListItem'

/**
 * Organism folders that hold several components, and the sidebar group each lists them under, side
 * by side; with no group they are listed among the organisms. ⚠ A group is never named like its
 * folder: Storybook folds a file named like its folder into the group itself, and nests the
 * folder's other components under that one.
 */
const GROUPS: Record<string, string | undefined> = { Fallbacks: undefined, Mapbox: 'Map' }

/**
 * Proposals are mock-ups, not components the app ships (sydevs/SahajCloud#910). Their folder is
 * read only when `STORYBOOK_PROPOSALS` is set, so a normal build's sidebar and component manifest
 * hold none of them, and an agent asking what exists is never offered one.
 */
export const storyEntries = (withProposals: boolean) => [
  { directory: '../src/storybook/foundations', files: '*.stories.tsx' },
  // Pages of prose, each placed by its own `<Meta title>`.
  { directory: '../src/storybook', files: '*.mdx' },
  {
    directory: '../src/components/atoms',
    titlePrefix: 'Atoms',
    files: `!(${INPUTS})/*.stories.tsx`,
  },
  {
    directory: '../src/components/atoms',
    titlePrefix: 'Atoms/Inputs',
    files: `@(${INPUTS})/*.stories.tsx`,
  },
  {
    directory: '../src/components/molecules',
    titlePrefix: 'Molecules',
    files: `!(${LISTS})/*.stories.tsx`,
  },
  {
    directory: '../src/components/molecules',
    titlePrefix: 'Molecules/Lists',
    files: `@(${LISTS})/*.stories.tsx`,
  },
  {
    directory: '../src/components/organisms',
    titlePrefix: 'Organisms',
    files: `!(${Object.keys(GROUPS).join('|')})/*.stories.tsx`,
  },
  ...Object.entries(GROUPS).map(([folder, group]) => ({
    directory: `../src/components/organisms/${folder}`,
    titlePrefix: group ? `Organisms/${group}` : 'Organisms',
    files: '*.stories.tsx',
  })),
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
