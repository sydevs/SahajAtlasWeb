import { parse } from 'yaml'

/**
 * The one reader of `pnpm-lock.yaml`'s `packages:` section (#627).
 *
 * Both regexes it replaces were `src/config/api/payload-pins.test.ts`'s, asking about `payload`'s
 * own range. `scripts/ci-workflows.test.ts` is the second caller, asking the same file about the
 * whole installed tree — so this module is justified by two consumers, not by duplication it
 * found. The narrower regex read to the closing brace, which hands `semver` the `npm` range of
 * any package declaring both; it survived only because `payload` declares `node` alone.
 * `src/test-support/source-tree.ts`'s header records this repo's verdict on the same situation
 * at nine walkers.
 *
 * `yaml` is vite's own optional dependency, already resolved in this tree, so declaring it adds
 * no package — and a parser cannot mistake one key for another the way the regexes could.
 */

/** One `packages:` entry, as far as the two consumers read it. */
type LockedPackage = { engines?: { node?: string }; os?: string[]; cpu?: string[] }

/**
 * Every resolved package the lockfile holds, keyed by `<name>@<version>`. ⚠ `snapshots:` repeats
 * each key and records no `engines`, so nothing here reads it.
 */
export function lockedPackages(lockfile: string): Record<string, LockedPackage | null> {
  const { packages } = parse(lockfile) as {
    packages?: Record<string, LockedPackage | null>
  }

  if (!packages) throw new Error('pnpm-lock.yaml has no `packages:` section')

  return packages
}

/** One package the lockfile records an `engines.node` for, with the fields pnpm installs by. */
export type LockedEngine = { id: string; node: string; os?: string[]; cpu?: string[] }

/** Every `engines.node` the lockfile records. A package declaring none is left out. */
export const lockedEngines = (lockfile: string): LockedEngine[] =>
  Object.entries(lockedPackages(lockfile)).flatMap(([id, locked]) =>
    locked?.engines?.node
      ? [{ id, node: locked.engines.node, os: locked.os, cpu: locked.cpu }]
      : [],
  )

/**
 * Whether pnpm installs this package on the running machine. A package it does not install
 * bounds nothing this repo may run: `@img/sharp-win32-ia32` declares `^20.9.0`, which no Node 22
 * declaration can be a subset of.
 *
 * ⚠ npm reads a leading `!` as "every platform but this one", so an allow-list read of
 * `os: ['!win32']` would drop the package everywhere — a silent hole in a gate built to refuse
 * silence. No entry in this tree uses the form today.
 */
export const installedHere = (
  { os, cpu }: LockedEngine,
  platformName = process.platform,
  arch = process.arch,
) => allows(os, platformName) && allows(cpu, arch)

const allows = (values: string[] | undefined, actual: string) =>
  !values ||
  (values.some((value) => value.startsWith('!'))
    ? !values.includes(`!${actual}`)
    : values.includes(actual))
