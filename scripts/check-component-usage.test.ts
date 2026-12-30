import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { REPO_ROOT } from '../src/test-support/repo-source'

import {
  ALLOWED,
  analyze,
  formatFindings,
  isCaller,
  isSeam,
  isSkippedProp,
} from './check-component-usage.mjs'

const FILES: Record<string, string> = {
  'tsconfig.json': JSON.stringify({
    compilerOptions: {
      jsx: 'react-jsx',
      strict: true,
      module: 'ESNext',
      moduleResolution: 'bundler',
      target: 'ES2020',
      lib: ['ES2021', 'DOM'],
      skipLibCheck: true,
      noEmit: true,
      types: [],
    },
    include: ['src'],
  }),
  'src/components/atoms/props.ts': `
    export type ColorRole = 'a' | 'b'
    export type ValueProps<T> = { value?: T; onChange?: (value: T) => void }
  `,
  'src/components/atoms/Badge/Badge.tsx': `
    import type { Shape } from '../../../lib/shape'
    import type { ColorRole, ValueProps } from '../props'
    export type BadgeProps = ValueProps<string> & Shape & {
      used?: boolean
      unused?: boolean
      relayed?: boolean
      color?: ColorRole
      initialOpen?: boolean
      className?: string
    }
    export function Badge({ used, tone = 'z' }: BadgeProps) {
      return <span>{String(used)}{tone}</span>
    }
    export const Echo = () => <Badge {...{ unused: true }} />
  `,
  'src/components/atoms/Badge/Badge.stories.tsx': `
    import { Badge } from './Badge'
    export const All = () => <Badge unused initialOpen tone="y" value="v" />
  `,
  'src/components/atoms/Badge/Badge.test.tsx': `
    import { Badge } from './Badge'
    export const spec = () => <Badge unused />
  `,
  'src/lib/shape.ts': `
    export type Shape = { tone?: 'x' | 'y' | 'z' }
    export const hidden: Shape = { tone: 'y' }
  `,
  'src/components/molecules/Twin/Twin.tsx': `
    import type { BadgeProps } from '../../atoms/Badge/Badge'
    export function Twin(_: Pick<BadgeProps, 'unused'>) { return null }
  `,
  'src/components/molecules/Twin/Twin.stories.tsx': `
    import { Twin } from './Twin'
    export const All = () => <Twin unused />
  `,
  'src/components/molecules/Kept/KeptRow.tsx': `
    import { Kept } from './Kept'
    export const KeptRow = () => <Kept />
  `,
  'src/components/molecules/Kept/Kept.tsx': `
    export function Kept() { return <b /> }
  `,
  'src/components/molecules/Kept/Kept.stories.tsx': `
    import { Kept } from './Kept'
    export const All = () => <Kept />
  `,
  'src/components/molecules/index.ts': `
    export { Ghost } from './Ghost/Ghost'
  `,
  'src/components/atoms/Lonely/Lonely.tsx': `
    export function Lonely({ label }: { label: string; note?: string; size?: 'sm' | 'md' }) { return <i>{label}</i> }
  `,
  'src/components/atoms/Lonely/Lonely.stories.tsx': `
    import { Lonely } from './Lonely'
    export const All = () => <Lonely label="a" />
  `,
  'src/components/molecules/Panel/Panel.tsx': `
    import { Badge, type BadgeProps } from '../../atoms/Badge/Badge'
    export function Panel({ badge }: { badge: Omit<BadgeProps, 'used'> }) { return <Badge {...badge} /> }
  `,
  'src/components/molecules/Panel/Panel.stories.tsx': `
    import { Panel } from './Panel'
    export const All = () => <Panel badge={{ unused: true }} />
  `,
  'src/components/molecules/Ghost/Ghost.tsx': `
    export function Ghost({ text }: { text?: string }) { return <b>{text}</b> }
  `,
  'src/components/molecules/Ghost/Ghost.stories.tsx': `
    import { Ghost } from './Ghost'
    export const All = () => <Ghost text="a" />
  `,
  'src/views/Home.tsx': `
    import { Badge } from '../components/atoms/Badge/Badge'
    import { Lonely } from '../components/atoms/Lonely/Lonely'
    import { Panel } from '../components/molecules/Panel/Panel'
    import { Twin } from '../components/molecules/Twin/Twin'
    const extra = { note: 'n' }
    export const Home = () => (
      <>
        <Badge used tone="x" color="a" />
        <Lonely label="b" {...extra} />
        <Panel badge={{ relayed: true }} />
        <Twin unused />
      </>
    )
  `,
  'src/views/Peek.tsx': `
    import { Badge } from '../components/atoms/Badge/Badge'
    export const Peek = () => <Badge initialOpen />
  `,
  'src/mocks/demo.tsx': `
    import { Badge } from '../components/atoms/Badge/Badge'
    import { Ghost } from '../components/molecules/Ghost/Ghost'
    export const Demo = () => <><Badge unused /><Ghost text="a" /></>
  `,
}

let root = ''

beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), 'component-usage-'))
  symlinkSync(join(REPO_ROOT, 'node_modules'), join(root, 'node_modules'))
  for (const [path, text] of Object.entries(FILES)) {
    mkdirSync(dirname(join(root, path)), { recursive: true })
    writeFileSync(join(root, path), text)
  }
})

afterAll(() => rmSync(root, { recursive: true, force: true }))

describe('the component usage check', () => {
  it('reports a prop only a story, a spec or a mock passes, and one nobody passes', () => {
    const { findings } = analyze(root, { allowed: {} })

    expect(findings.unusedProps.map((f) => `${f.component}.${f.prop}`).sort()).toEqual([
      'Badge.unused',
      'Ghost.text',
    ])
  })

  it('counts a prop passed in an app file, through an object, or a prop of a shared type', () => {
    const { findings } = analyze(root, { allowed: {} })
    const unused = findings.unusedProps.map((f) => f.prop)

    // `used` is a JSX attribute, `relayed` sits in an object typed as the props, and the
    // wrapper's `{...badge}` spread of the whole type must not count as passing `unused`.
    expect(unused).not.toContain('used')
    expect(unused).not.toContain('relayed')
    expect(unused).not.toContain('note')
    // `value` comes from `ValueProps` in `atoms/props.ts`: kept whole, so never reported.
    expect(unused).not.toContain('value')
    expect(unused).not.toContain('className')
  })

  it('places a finding at its declaration', () => {
    const { findings } = analyze(root, { allowed: {} })

    expect(findings.unusedProps.find((f) => f.prop === 'unused')?.where).toBe(
      'src/components/atoms/Badge/Badge.tsx:6',
    )
  })

  it('names a choice nobody passes, counting the signature default and skipping a shared set', () => {
    const { findings } = analyze(root, { allowed: {} })

    // `x` is passed, `z` is the default, `y` only a story passes. `color` is a `ColorRole`.
    expect(findings.unusedValues).toEqual([
      expect.objectContaining({ component: 'Badge', prop: 'tone', values: ['y'] }),
    ])
  })

  it('reports a seam an app file passes, and none a story passes', () => {
    const { findings } = analyze(root, { allowed: {} })

    expect(findings.seams).toEqual([
      expect.objectContaining({
        component: 'Badge',
        prop: 'initialOpen',
        path: 'src/views/Peek.tsx',
      }),
    ])
  })

  it('reports a component nobody draws, and an atom with one caller', () => {
    const { findings } = analyze(root, { allowed: {} })

    // The mock draws `Ghost`, which is no caller. `Kept` is drawn by a part of its own folder.
    expect(findings.noCaller.map((f) => f.component)).toEqual(['Ghost'])
    expect(findings.oneCaller).toEqual([
      expect.objectContaining({ component: 'Lonely', path: 'src/views/Home.tsx' }),
    ])
  })

  it('lets an ALLOWED entry stand in for a finding, and refuses one that matches none', () => {
    const { findings } = analyze(root, {
      allowed: { 'Ghost.text': 'a reason', Ghost: 'a reason', 'Nope.prop': 'a reason' },
    })

    expect(findings.unusedProps.map((f) => f.prop)).toEqual(['unused'])
    expect(findings.noCaller).toEqual([])
    expect(findings.staleAllowed).toEqual(['Nope.prop'])
  })

  it('counts the components and the props it read', () => {
    const { components, propsRead } = analyze(root, { allowed: {} })

    // Badge: used, unused, relayed, tone, color, initialOpen. Lonely: label, note, size. Panel: badge.
    // Ghost: text. Twin: unused. Kept: none.
    expect(components).toBe(6)
    expect(propsRead).toBe(12)
  })
})

describe('what counts as a caller', () => {
  it('leaves out stories, specs and the folders that only show or test', () => {
    // ⚠ Paths no file has: a quoted path that resolves selects this spec for that file's edits.
    for (const path of [
      'src/components/atoms/Probe/Probe.stories.tsx',
      'src/components/atoms/Probe/Probe.test.tsx',
      'src/lib/probe.test.ts',
      'src/mocks/probe.ts',
      'src/storybook/Probe.tsx',
      'src/test-support/probe.ts',
      '.storybook/Probe.tsx',
    ])
      expect(isCaller(path), path).toBe(false)

    expect(isCaller('src/views/Probe.tsx')).toBe(true)
    expect(isCaller('src/components/molecules/Probe/Probe.tsx')).toBe(true)
  })

  it('exempts the passed-through names and a seam, and nothing else', () => {
    for (const name of [
      'className',
      'children',
      'ref',
      'id',
      'name',
      'key',
      'aria-label',
      'data-x',
    ])
      expect(isSkippedProp(name), name).toBe(true)
    expect(isSkippedProp('initialOpen')).toBe(false)
    expect(isSeam('initialOpen')).toBe(true)
    // A word that merely starts with "initial" is not a seam.
    expect(isSeam('initials')).toBe(false)
    expect(isSkippedProp('size')).toBe(false)
  })
})

describe('the report', () => {
  it('groups findings by component and omits an empty group', () => {
    const lines = formatFindings({
      unusedProps: [{ component: 'Badge', prop: 'unused', where: 'a.tsx:1' }],
      unusedValues: [],
      noCaller: [],
      oneCaller: [],
      seams: [],
      staleAllowed: [],
    })

    expect(lines).toEqual(['Props nobody passes:', '  Badge', '    a.tsx:1  unused'])
  })

  it('keeps ALLOWED closed, each entry with a reason', () => {
    expect(Object.values(ALLOWED).every((reason) => reason.trim().length > 0)).toBe(true)
  })
})
