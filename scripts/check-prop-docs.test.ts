import { describe, expect, it } from 'vitest'

import { storyEntries } from '../.storybook/main'

import {
  findGaps,
  findLookGaps,
  findStoryGaps,
  isOurs,
  needsDescription,
} from './check-prop-docs.mjs'

const OURS = [{ fileName: 'src/components/atoms/Button/Button.tsx' }]
const RADIX = [{ fileName: 'node_modules/.pnpm/@radix-ui+react-dialog/dist/index.d.mts' }]

describe('the prop description check', () => {
  it('exempts only the settings whose name says it all', () => {
    expect([
      'className',
      'children',
      'disabled',
      'value',
      'id',
      'name',
      'onPress',
      'aria-label',
    ]).toSatisfy((names: string[]) => names.every((name) => !needsDescription(name)))
    // `once` and `online` start with "on" and are not handlers.
    expect(['size', 'once', 'online', 'isLoading'].every(needsDescription)).toBe(true)
  })

  it('leaves a setting a library declared to that library', () => {
    expect(isOurs({ declarations: RADIX })).toBe(false)
    expect(isOurs({ declarations: [...RADIX, ...OURS] })).toBe(true)
    // A `tv()` variant read through `VariantProps` records no declaration at all.
    expect(isOurs({})).toBe(true)
  })

  it('names each component and setting that says nothing', () => {
    const gaps = findGaps({
      'atoms-button': {
        name: 'Button',
        description: 'The one control.',
        reactComponentMeta: {
          props: {
            size: { description: '', declarations: OURS },
            color: { description: 'Which role it takes.', declarations: OURS },
            open: { description: '', declarations: RADIX },
            className: { description: '', declarations: OURS },
          },
        },
      },
      'atoms-chip': { name: 'Chip', description: ' ', reactComponentMeta: { props: {} } },
      'atoms-link': { name: 'Link', description: 'A link in copy.' },
    })

    expect(gaps).toEqual([
      { component: 'Button', undescribed: false, missing: ['size'] },
      { component: 'Chip', undescribed: true, missing: [] },
    ])
  })
})

describe('the shared looks', () => {
  const choices = (...values: string[]) => ({
    type: { value: values.map((value) => ({ value: `"${value}"` })) },
  })

  it("refuses a colour or size of a component's own", () => {
    expect(
      findLookGaps({
        'atoms-button': {
          name: 'Button',
          reactComponentMeta: {
            props: { color: choices('primary', 'brand'), size: choices('md', 'xl') },
          },
        },
        'atoms-alert': {
          name: 'Alert',
          reactComponentMeta: { props: { color: choices('neutral', 'danger') } },
        },
        // A `size` that is a number, or a `variant`, is no shared look.
        'atoms-icon': { name: 'Glyph', reactComponentMeta: { props: { size: {} } } },
      }),
    ).toEqual([
      'Button: `color="brand"` is not a shared color',
      'Button: `size="xl"` is not a shared size',
    ])
  })
})

describe('the stories every component carries', () => {
  const story = (title: string, exportName: string) => ({ type: 'story', title, exportName })

  it('wants `Default` first on a component and leaves a screen its named case', () => {
    expect(
      findStoryGaps([
        { type: 'docs', title: 'Atoms/Chip' },
        story('Atoms/Chip', 'Matrix'),
        story('Atoms/Chip', 'Default'),
        story('Atoms/Link', 'Default'),
        story('Atoms/Link', 'External'),
        story('Atoms/Icons', 'Lucide'),
        story('Views/EventView', 'InPerson'),
      ]),
    ).toEqual(['Atoms/Chip: the first story is `Matrix`, not `Default`'])
  })

  it('wants the three shared stories on every input', () => {
    expect(
      findStoryGaps([
        story('Atoms/Inputs/Select', 'Default'),
        story('Atoms/Inputs/Select', 'Disabled'),
        story('Atoms/Inputs/Input', 'Default'),
        story('Atoms/Inputs/Input', 'Invalid'),
        story('Atoms/Inputs/Input', 'Disabled'),
      ]),
    ).toEqual(['Atoms/Inputs/Select: an input has no `Invalid` story'])
  })
})

describe('the library sidebar', () => {
  // A section's own groups (`Atoms/Inputs`) sit under it, so each section is counted once.
  const titles = (withProposals: boolean) => [
    ...new Set(
      storyEntries(withProposals).map(
        (entry) => (('titlePrefix' in entry && entry.titlePrefix) || 'Foundations').split('/')[0],
      ),
    ),
  ]

  const SECTIONS = ['Foundations', 'Atoms', 'Molecules', 'Organisms', 'Views']

  it('holds the five sections, in order, and no mock-up', () => {
    expect(titles(false)).toEqual(SECTIONS)
  })

  it('adds Proposals only when asked', () => {
    expect(titles(true)).toEqual([...SECTIONS, 'Proposals'])
  })
})
