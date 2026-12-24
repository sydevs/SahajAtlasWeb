import { describe, expect, it } from 'vitest'

import { SECTIONS, storyEntries } from '../.storybook/main'

import { findGaps, isOurs, needsDescription } from './check-prop-docs.mjs'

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

describe('the library sidebar', () => {
  const titles = (withProposals: boolean) =>
    storyEntries(withProposals).map((entry) =>
      'titlePrefix' in entry ? entry.titlePrefix : 'Foundations',
    )

  it('holds the five sections, in order, and no mock-up', () => {
    expect(titles(false)).toEqual([...SECTIONS])
  })

  it('adds Proposals only when asked', () => {
    expect(titles(true)).toEqual([...SECTIONS, 'Proposals'])
  })
})
