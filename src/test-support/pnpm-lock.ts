/**
 * The one reader of `pnpm-lock.yaml`'s `engines.node` records (#627).
 *
 * Both regexes it replaces were `src/config/api/payload-pins.test.ts`'s, asking about `payload`'s
 * own range. `scripts/ci-workflows.test.ts` is the second caller, asking the same file about the
 * whole installed tree — so this module is justified by two consumers, not by duplication it
 * found. The narrower regex read to the closing brace, which hands `semver` the `npm` range of
 * any package declaring both; it survived only because `payload` declares `node` alone.
 * `src/test-support/source-tree.ts`'s header records this repo's verdict on the same situation
 * at nine walkers.
 *
 * No YAML parser is a dependency here, and adding one for two specs would cost more than the
 * ~2 ms this takes over the 5,583 lines of the `packages:` section.
 */

/** One package the lockfile records an `engines.node` for, with the fields pnpm installs by. */
export type LockedEngine = { id: string; node: string; os?: string[]; cpu?: string[] }

/**
 * One entry of a top-level section: its key, and every line indented under it. Matching whole
 * entries rather than walking line by line is what keeps the fields order-independent — their
 * order is pnpm's writer's to change, not this repo's.
 */
const ENTRY = /^ {2}(\S.*):\n((?: {4}.*\n)*)/gm

/**
 * ⚠ The `engines` member is a YAML flow mapping, and `node` is neither always alone nor always
 * first in it — `destroy@1.2.0` records `{node: '>= 0.8', npm: 1.2.8000 || >= 1.4.16}`. A read
 * to the closing brace hands `semver` the `npm` range as well, and throws.
 */
const NODE_ENGINE = /^ {4}engines: \{(?:.*?[{,] ?)?node: (?:'([^']*)'|"([^"]*)"|([^,}]+))/m

const unquoted = (value: string) => value.replace(/^'(.*)'$/, '$1')

const platform = (fields: string, key: 'os' | 'cpu') =>
  new RegExp(`^ {4}${key}: \\[(.+)\\]$`, 'm').exec(fields)?.[1].split(', ').map(unquoted)

/**
 * Every `engines.node` the `packages:` section records. `snapshots:` repeats each key and
 * records no `engines`, so it is left out.
 */
export function lockedEngines(lockfile: string): LockedEngine[] {
  const section = lockfile.split(/^packages:$/m)[1]?.split(/^snapshots:$/m)[0]

  if (!section) throw new Error('pnpm-lock.yaml has no `packages:` section')

  return [...section.matchAll(ENTRY)].flatMap(([, id, fields]) => {
    const node = NODE_ENGINE.exec(fields)

    if (!node) return []

    return {
      id: unquoted(id),
      node: (node[1] ?? node[2] ?? node[3]).trim(),
      os: platform(fields, 'os'),
      cpu: platform(fields, 'cpu'),
    }
  })
}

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
