import { describe, expect, it } from 'vitest'

import { installedHere, lockedEngines } from './pnpm-lock'
import { readRepoSource } from './repo-source'

/** `packages:` and `snapshots:` are the two sections the reader has to tell apart. */
const lockfile = (packages: string, snapshots = '') =>
  `lockfileVersion: '9.0'\n\npackages:\n\n${packages}\nsnapshots:\n\n${snapshots}`

describe('the engines.node records read off a lockfile', () => {
  it('reads a package that declares node alone', () => {
    const text = lockfile(`  payload@3.94.2:\n    engines: {node: ^22.23.5 || >=24.0.0}\n`)

    expect(lockedEngines(text)).toEqual([
      { id: 'payload@3.94.2', node: '^22.23.5 || >=24.0.0', os: undefined, cpu: undefined },
    ])
  })

  // The defect the one reader exists to prevent: handing `semver` the `npm` range.
  it('reads node out of a flow mapping holding other engines, in either position', () => {
    const text = lockfile(
      `  destroy@1.2.0:\n    engines: {node: '>= 0.8', npm: 1.2.8000 || >= 1.4.16}\n\n` +
        `  other@1.0.0:\n    engines: {npm: '>=8.0.0', node: '>=18.0.0'}\n`,
    )

    expect(lockedEngines(text).map(({ node }) => node)).toEqual(['>= 0.8', '>=18.0.0'])
  })

  it('reads the platform fields whichever side of engines they sit', () => {
    const text = lockfile(
      `  a@1.0.0:\n    engines: {node: '>=20'}\n    cpu: [ia32]\n    os: [win32]\n\n` +
        `  b@1.0.0:\n    os: [darwin]\n    engines: {node: '>=20'}\n`,
    )

    expect(lockedEngines(text)).toEqual([
      { id: 'a@1.0.0', node: '>=20', os: ['win32'], cpu: ['ia32'] },
      { id: 'b@1.0.0', node: '>=20', os: ['darwin'], cpu: undefined },
    ])
  })

  // 57 packages here declare `os` or `cpu` and no `engines.node`. One leaking onto a neighbour
  // would skip a package the gate has to judge.
  it('skips a package declaring no engines.node, and keeps its platform off the next', () => {
    const text = lockfile(
      `  skipped@1.0.0:\n    os: [win32]\n\n  kept@1.0.0:\n    engines: {node: '>=20'}\n`,
    )

    expect(lockedEngines(text)).toEqual([
      { id: 'kept@1.0.0', node: '>=20', os: undefined, cpu: undefined },
    ])
  })

  it('leaves the snapshots section alone, and unquotes a quoted key', () => {
    const text = lockfile(
      `  '@img/sharp@0.35.5':\n    engines: {node: '>=20'}\n`,
      `  '@img/sharp@0.35.5':\n    optional: true\n`,
    )

    expect(lockedEngines(text).map(({ id }) => id)).toEqual(['@img/sharp@0.35.5'])
  })

  it('refuses a file with no packages section rather than reading none', () => {
    expect(() => lockedEngines("lockfileVersion: '9.0'\n")).toThrow(/packages/)
  })
})

describe('whether pnpm installs a package here', () => {
  const entry = (os?: string[], cpu?: string[]) => ({ id: 'x@1.0.0', node: '>=20', os, cpu })

  it('installs a package that names no platform', () => {
    expect(installedHere(entry(), 'linux', 'x64')).toBe(true)
  })

  it('reads a list as the platforms it names', () => {
    expect(installedHere(entry(['linux', 'darwin']), 'linux', 'x64')).toBe(true)
    expect(installedHere(entry(['win32']), 'linux', 'x64')).toBe(false)
    expect(installedHere(entry(undefined, ['ia32']), 'win32', 'x64')).toBe(false)
  })

  // An allow-list read of npm's negated form drops the package on every platform, which is a
  // hole rather than a failure.
  it('reads a negated list as every platform but those', () => {
    expect(installedHere(entry(['!win32']), 'linux', 'x64')).toBe(true)
    expect(installedHere(entry(['!win32']), 'win32', 'x64')).toBe(false)
  })
})

// The shapes above are hand-written, so one of them agreeing with nothing real would leave both
// consumers reading a file this never saw.
describe('the lockfile this repo checks in', () => {
  const locked = lockedEngines(readRepoSource('pnpm-lock.yaml'))

  it('yields a record for most of the tree, and some of them platform-bound', () => {
    expect(locked.length).toBeGreaterThan(100)
    expect(locked.filter(({ os, cpu }) => os || cpu).length).toBeGreaterThan(0)
    expect(locked.filter(({ node }) => !node.trim())).toEqual([])
  })
})
