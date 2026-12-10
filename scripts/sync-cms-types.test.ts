import { describe, expect, it } from 'vitest'

import { readPackage } from './_wrangler-config.mjs'
import {
  DEFAULT_REF,
  RECORD_FLAG,
  REPOSITORY,
  SOURCES,
  UPSTREAM_MANIFEST,
  capture,
  commitFromLsRemote,
  describesSnapshot,
  hashOf,
  isCommitSha,
  isRefName,
  parseArgs,
  payloadVersionFrom,
  provenanceFor,
  rawUrl,
  readProvenance,
  readSnapshot,
  recordStep,
  serializeProvenance,
} from './sync-cms-types.mjs'

// The pure half of `pnpm types:cms`. Nothing here reaches the network: the script's own `main`
// runs only when it is the entry point, and the lane must never depend on GitHub answering.

const MAIN = '4037f5fe009358bdbae7130a0c33521eca572877'
const OTHER = '27f53951f1c1c5f92b35f60b819a733956e092cc'
const TAG_OBJECT = 'c4c0a4cd16ee1eef6aef768f1e2dd6bac28cce45'
const PAYLOAD = '3.94.2'

/** `git ls-remote` output: one `<sha>\t<ref>` per line. */
const listing = (...refs: [string, string][]) =>
  refs.map(([sha, name]) => `${sha}\t${name}`).join('\n') + '\n'

describe('the commit a ref resolves to', () => {
  it('reads the default ref off a real-shaped listing', () => {
    expect(commitFromLsRemote(listing([MAIN, 'refs/heads/main']), DEFAULT_REF)).toBe(MAIN)
  })

  // `git ls-remote <repo> main` lists every ref whose name ENDS in `/main`, so the first line
  // can be another branch's commit.
  it('matches the whole ref name, not the first line that ends in it', () => {
    const output = listing([OTHER, 'refs/heads/feature/main'], [MAIN, 'refs/heads/main'])

    expect(commitFromLsRemote(output, 'main')).toBe(MAIN)
    expect(commitFromLsRemote(listing([OTHER, 'refs/heads/feature/main']), 'main')).toBeNull()
  })

  it('takes a branch before a tag of the same name', () => {
    const output = listing([OTHER, 'refs/tags/release'], [MAIN, 'refs/heads/release'])

    expect(commitFromLsRemote(output, 'release')).toBe(MAIN)
  })

  // The bare tag line is the tag OBJECT. No file can be fetched at one.
  it('takes the commit an annotated tag points at, never the tag object', () => {
    const output = listing([TAG_OBJECT, 'refs/tags/v1'], [MAIN, 'refs/tags/v1^{}'])

    expect(commitFromLsRemote(output, 'v1')).toBe(MAIN)
    expect(commitFromLsRemote(output, 'refs/tags/v1')).toBe(MAIN)
  })

  it('answers null for a ref the remote does not list', () => {
    expect(commitFromLsRemote('', 'main')).toBeNull()
    expect(commitFromLsRemote(listing([MAIN, 'refs/heads/main']), 'staging')).toBeNull()
  })
})

describe('what the script accepts as an argument', () => {
  it('takes a full commit as given, in either case', () => {
    expect(isCommitSha(MAIN)).toBe(true)
    expect(isCommitSha(MAIN.toUpperCase())).toBe(true)
  })

  // A short SHA is not a ref, and raw.githubusercontent.com would be left to guess.
  it('does not read a shortened commit as one', () => {
    expect(isCommitSha(MAIN.slice(0, 7))).toBe(false)
    expect(isCommitSha(`${MAIN}0`)).toBe(false)
  })

  it('refuses a name git would read as an option', () => {
    expect(isRefName('main')).toBe(true)
    expect(isRefName('refs/heads/feat/a-b_c.1')).toBe(true)
    expect(isRefName('--upload-pack=touch')).toBe(false)
    expect(isRefName('-x')).toBe(false)
    expect(isRefName('main; rm')).toBe(false)
  })

  it('reads the flag apart from the ref, in either order', () => {
    expect(parseArgs([])).toEqual({ ref: DEFAULT_REF, starts: false })
    expect(parseArgs([MAIN])).toEqual({ ref: MAIN, starts: false })
    expect(parseArgs([RECORD_FLAG])).toEqual({ ref: DEFAULT_REF, starts: true })
    expect(parseArgs([RECORD_FLAG, MAIN])).toEqual({ ref: MAIN, starts: true })
    expect(parseArgs(['staging', RECORD_FLAG])).toEqual({ ref: 'staging', starts: true })
  })

  // Any other option stays the ref, where `isRefName` refuses it.
  it('takes no other option', () => {
    expect(isRefName(parseArgs(['--force']).ref)).toBe(false)
  })
})

describe('where each file is fetched from', () => {
  // Two fetches of a branch name can straddle a push. Every URL carries the one resolved commit.
  it('names the resolved commit in every URL, and no branch', () => {
    const urls = [...SOURCES.map(({ upstream }) => upstream), UPSTREAM_MANIFEST].map((upstream) =>
      rawUrl(MAIN, upstream),
    )

    expect(urls).toEqual([
      `https://raw.githubusercontent.com/sydevs/SahajCloud/${MAIN}/src/payload-types.ts`,
      `https://raw.githubusercontent.com/sydevs/SahajCloud/${MAIN}/src/collections/Events/endpoints/responseTypes.ts`,
      `https://raw.githubusercontent.com/sydevs/SahajCloud/${MAIN}/package.json`,
    ])
    expect(urls.join('\n')).not.toMatch(/refs\/heads|\/main\//)
  })

  // `execFileSync` throws `ENOBUFS` past 1 MiB of output unless told otherwise, and the script
  // reports any throw as a failed download. Node stands in for curl: the lane spawns nothing else.
  it('takes a file larger than the 1 MiB a child process is allowed by default', () => {
    const bytes = 2 * 1024 * 1024
    const output = capture(process.execPath, ['-e', `process.stdout.write('x'.repeat(${bytes}))`])

    expect(output.length).toBe(bytes)
  })
})

describe("the payload version read off SahajCloud's manifest", () => {
  // SahajCloud declares a `payload` SCRIPT as well as the dependency, so a reader that took the
  // first match would record `"payload"` and the pins spec would assert against it.
  it('reads the dependency, not a script of the same name', () => {
    const manifest = JSON.stringify({
      scripts: { payload: 'payload' },
      dependencies: { payload: PAYLOAD },
    })

    expect(payloadVersionFrom(manifest)).toBe(PAYLOAD)
  })

  // A range is handed on as written: the pins spec refuses it, where a guess here would pick a
  // release SahajCloud never resolved.
  it('hands on whatever the dependency declares', () => {
    expect(payloadVersionFrom(JSON.stringify({ dependencies: { payload: '^3.94.2' } }))).toBe(
      '^3.94.2',
    )
  })

  it('answers null for a manifest that declares none, or does not parse', () => {
    expect(payloadVersionFrom(JSON.stringify({ devDependencies: { payload: PAYLOAD } }))).toBeNull()
    expect(payloadVersionFrom(JSON.stringify({ dependencies: { payload: 3 } }))).toBeNull()
    expect(payloadVersionFrom(JSON.stringify({}))).toBeNull()
    expect(payloadVersionFrom('null')).toBeNull()
    expect(payloadVersionFrom('<!doctype html>')).toBeNull()
  })
})

describe('the provenance record', () => {
  const contents = Object.fromEntries(SOURCES.map(({ file }, index) => [file, `// ${index}\n`]))
  const record = provenanceFor({ ref: DEFAULT_REF, commit: MAIN, payload: PAYLOAD, contents })

  it('names the repository, what was asked for, and the commit that resolved to', () => {
    expect(record).toMatchObject({
      repository: REPOSITORY,
      ref: DEFAULT_REF,
      commit: MAIN,
      payload: PAYLOAD,
    })
    expect(Object.keys(record.files)).toEqual(SOURCES.map(({ file }) => file))
    expect(record.files['payload-types.ts'].upstream).toBe('src/payload-types.ts')
  })

  it('survives a round trip through the file it is written to', () => {
    const text = serializeProvenance(record)

    expect(text.endsWith('}\n')).toBe(true)
    expect(describesSnapshot(JSON.parse(text), contents)).toBe(true)
  })

  // This is what keeps the record still while upstream moves without changing a type.
  it('still describes the same files fetched at a later commit', () => {
    expect(describesSnapshot(record, { ...contents })).toBe(true)
  })

  it('stops describing the snapshot when one generated file changes', () => {
    const [{ file }] = SOURCES

    expect(describesSnapshot(record, { ...contents, [file]: `${contents[file]}// more\n` })).toBe(
      false,
    )
  })

  it('does not describe a snapshot with a file missing, or read from another upstream path', () => {
    const [{ file }] = SOURCES
    const { [file]: dropped, ...rest } = record.files

    expect(dropped).toBeDefined()
    expect(describesSnapshot(record, { ...contents, [file]: undefined })).toBe(false)
    expect(describesSnapshot({ ...record, files: rest }, contents)).toBe(false)
    expect(
      describesSnapshot(
        { ...record, files: { ...rest, [file]: { ...dropped, upstream: 'src/elsewhere.ts' } } },
        contents,
      ),
    ).toBe(false)
  })

  it('treats a missing or shapeless record as describing nothing', () => {
    expect(describesSnapshot(null, contents)).toBe(false)
    expect(describesSnapshot({}, contents)).toBe(false)
    expect(describesSnapshot({ files: 'x' }, contents)).toBe(false)
  })

  it('matches a checkout that converted the line endings', () => {
    expect(hashOf('a\r\nb\r\n')).toBe(hashOf('a\nb\n'))
    expect(hashOf('a\nb\n')).not.toBe(hashOf('a\nb'))
  })

  // The shared re-sync commits only the paths its own list names. A record a plain run started
  // would sit untracked in every checkout that ran the contract step, and one committed from
  // there would go stale on the bot's next re-sync.
  it('is not started by a plain run', () => {
    expect(recordStep({ previous: null, contents, payload: PAYLOAD, starts: false })).toBe('none')
  })

  it('is started when the run asks for one', () => {
    expect(recordStep({ previous: null, contents, payload: PAYLOAD, starts: true })).toBe('write')
  })

  it('is kept while it describes the files, and rewritten once it does not', () => {
    const [{ file }] = SOURCES
    const moved = { ...contents, [file]: `${contents[file]}// more\n` }

    for (const starts of [false, true]) {
      expect(recordStep({ previous: record, contents, payload: PAYLOAD, starts })).toBe('keep')
      expect(recordStep({ previous: record, contents: moved, payload: PAYLOAD, starts })).toBe(
        'write',
      )
      // What an unreadable record is read as.
      expect(recordStep({ previous: {}, contents, payload: PAYLOAD, starts })).toBe('write')
    }
  })

  // The second half of the rule. A payload bump that changed no generated type is the common
  // case, and on the types alone the recorded version would lag it with every gate green.
  it('is rewritten when the payload version moved and the files did not', () => {
    for (const starts of [false, true]) {
      expect(recordStep({ previous: record, contents, payload: '3.95.0', starts })).toBe('write')
    }

    // A record predating the field has none to compare, so the first run after it writes one.
    const { payload: dropped, ...older } = record

    expect(dropped).toBe(PAYLOAD)
    expect(recordStep({ previous: older, contents, payload: PAYLOAD, starts: false })).toBe('write')
  })

  // Nothing else would ever carry a reworded `$comment` to a checkout: the record is generated,
  // so no edit reaches it, and every other field would still match.
  it('is rewritten when its own comment was reworded', () => {
    const stale = { ...record, $comment: 'Written by something that has since been reworded.' }

    expect(recordStep({ previous: stale, contents, payload: PAYLOAD, starts: false })).toBe('write')
  })
})

describe('what is checked in', () => {
  // The contract step in `.claude/workflow.json`, and automation outside this repo, run this
  // command by name with no argument.
  it('is still reached as `pnpm types:cms`', () => {
    expect(readPackage().scripts['types:cms']).toBe('node scripts/sync-cms-types.mjs')
  })

  it('holds every file the script generates', () => {
    const snapshot = readSnapshot()

    expect(SOURCES.filter(({ file }) => snapshot[file] === undefined)).toEqual([])
  })

  // A record that parses but no longer matches is the failure this is for: types that were
  // edited by hand, or fetched some other way, while the record still names the old commit.
  // A missing record fails too: skipping on one would let a deleted record turn the check off.
  const record = readProvenance()

  it('has a record that describes exactly those files', () => {
    expect(
      record,
      'No provenance.json is checked in. `pnpm types:cms --record` writes one.',
    ).not.toBeNull()
    expect(
      describesSnapshot(record, readSnapshot()),
      'src/types/payload/ no longer matches its provenance.json. Regenerate both with `pnpm types:cms`, and commit them together.',
    ).toBe(true)
    expect(isCommitSha(record?.commit ?? '')).toBe(true)
  })

  // `src/config/api/payload-pins.test.ts` asserts the three pins equal this, so a record without
  // it would turn that spec off rather than fail it.
  // A range would reach the pins spec as a version no pin can equal, so it is refused here,
  // where the message can say that SahajCloud stopped pinning `payload` exactly.
  it('records one exact payload version for the pins to equal', () => {
    expect(
      record?.payload,
      `provenance.json records ${record?.payload ?? 'no payload version'}, not one exact version. \`pnpm types:cms\` writes what SahajCloud's package.json declares.`,
    ).toMatch(/^\d+\.\d+\.\d+$/)
  })
})
