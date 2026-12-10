// These workflows name things that live elsewhere, inside expressions no local run can
// evaluate: the domain the production lane reads, the Worker whose build fires it, and the
// wrangler the preview publish uploads with. Nothing couples any of those spellings to its
// source, and every one of the failures is silent — the lane would read a host nobody embeds
// from, or wait on a check run nobody posts again. Silence is the thing issue #244 exists to
// end.

import { spawnSync } from 'node:child_process'
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { satisfies, subset } from 'semver'
import { afterAll, describe, expect, it } from 'vitest'

import { REPO_ROOT, readRepoSource } from '../src/test-support/repo-source'

import { APP_CONFIG, appWorkerName, readPackage } from './_wrangler-config.mjs'

/** A missing match must fail, not pass vacuously on `undefined`. */
const match = (text: string, re: RegExp) => {
  const found = re.exec(text)?.[1]

  expect(found, `nothing matched ${re}`).toBeTruthy()

  return found as string
}

/** The events under a workflow's `on:` block, sorted. */
const workflowEvents = (workflow: string) => {
  const lines = workflow.split('\n')
  const opens = lines.indexOf('on:')

  if (opens < 0) throw new Error('the workflow has no `on:` block — the assertion would vacuum')

  const after = lines.slice(opens + 1)
  const closes = after.findIndex((line) => /^\S/.test(line))

  return (closes < 0 ? after : after.slice(0, closes))
    .flatMap((line) => /^ {2}(\w+):/.exec(line)?.[1] ?? [])
    .sort()
}

/**
 * One job's text, up to the next job at column 2, so no assertion can be satisfied by a
 * neighbouring job's steps. A renamed job throws rather than leaving a slice every negative
 * assertion passes against.
 */
const jobIn = (workflow: string, name: string) => {
  const at = workflow.indexOf(`\n  ${name}:\n`)

  if (at < 0) throw new Error(`no \`${name}:\` job — every assertion about it would vacuum`)

  const rest = workflow.slice(at + 1)
  const next = rest.slice(1).search(/^ {2}\S/m)

  return next < 0 ? rest : rest.slice(0, next + 1)
}

/** A job's steps, one per `- ` at step indentation. */
const steps = (job: string) => job.split(/^ {6}- /m).slice(1)

/**
 * The one `if:` a gated step may carry: the light lane's (`ci.yml`, "Docs-only changes take the
 * light lane"). A step that is the whole point of a required check may skip on a docs-only change
 * and on no other condition, so every pin below strips this line and still refuses any other.
 */
const SCOPE_IF = /^\s*if: \$\{\{ steps\.scope\.outputs\.full == 'true' \}\}\n/gm

/** The `actions/cache*` actions a workflow or a job uses, in order. */
const cacheActions = (scope: string) =>
  [...scope.matchAll(/^\s*(?:- )?uses: (actions\/cache\S*)@/gm)].map((m) => m[1])

/** `browser-cache.yml`, the one writer of the browser cache both `ci.yml` consumers restore. */
const warmWorkflow = readRepoSource('.github/workflows/browser-cache.yml')

/** The accessibility gate, whose launch call the two blocks below read for different reasons. */
const a11yGate = readRepoSource('scripts/check-a11y.mjs')

/** The wrangler this repo pins, with any range prefix stripped. Two blocks below read it. */
const pinnedWrangler = readPackage().devDependencies.wrangler.replace(/^[^\d]*/, '')

/** Every workflow, by path from the repo root. Two blocks below walk all of them. */
const WORKFLOWS = readdirSync(join(REPO_ROOT, '.github/workflows'))
  .filter((name) => /\.ya?ml$/.test(name))
  .map((name) => `.github/workflows/${name}`)

/** Every `uses:` across them, with the comment beside it. Two blocks below read it. */
const uses = WORKFLOWS.flatMap((file) =>
  [
    ...readRepoSource(file).matchAll(
      /^[ \t]*(?:-[ \t]+)?uses:[ \t]*['"]?([^'"\s#]+)['"]?[ \t]*(#.*)?$/gm,
    ),
  ].map((m) => ({ ref: m[1], comment: m[2] ?? '' })),
)

describe('production-smoke.yml', () => {
  const lane = readRepoSource('.github/workflows/production-smoke.yml')
  const target = match(lane, /^\s*PREVIEW_URL: (\S+)$/m)

  // `docs/embedding.md` is the host-facing contract, so its table decides
  // which host "production" means. Reading a vendor host instead is how #148
  // stayed invisible: it and the custom domain served one build and two sets
  // of headers, and only the domain hosts embed from.
  it('reads the host the embedding guide calls the production domain', () => {
    expect(target).toBe(
      match(readRepoSource('docs/embedding.md'), /`(\S+)`\s*\|\s*the production domain/),
    )
  })

  // The trigger is the app's own Cloudflare build, never the `-design` playground's, which
  // deploys from this repo too. ⚠ The anchor is the app Worker's `name`, so a rename fails this
  // spec at collection. The `ci.yml` environment value that used to carry it went with the
  // discovery subsystem (#282).
  //
  // ⚠ The integration prefix is part of the match: while the `sahajatlas` Pages project and a
  // Worker of the same name both posted, `Workers Builds: sahajatlas` and
  // `Cloudflare Pages: sahajatlas` differed in nothing else (#280, #297). And the comparison must
  // stay `==`: a `startsWith` or a `contains` accepts any check-run name that EXTENDS this one,
  // and this repo already builds a second Worker.
  it('waits on the Workers build of the Worker wrangler.jsonc names', () => {
    expect(match(lane, /check_run\.name == '(.+?)'/)).toBe(`Workers Builds: ${appWorkerName()}`)
  })

  // A red production read reaches a human only as an issue filed by the bot
  // login: the dispatcher's worklist labels key on the author, so an alert
  // from `github-actions[bot]` sits in the issue list and in nobody's queue.
  // That failure is silent from here — the issue exists, and the lane looks
  // like it worked.
  it('files the alert as the bot, not as the workflow', () => {
    expect(lane).toContain('GH_TOKEN: ${{ secrets.SYDEVS_BOT_PAT }}')
    expect(lane).not.toContain('secrets.GITHUB_TOKEN')
  })

  // The alert claims a production read failed, so it must fire only when one
  // did. Gating on the job instead would file a ticket for a checkout or an
  // install failure, and gating on nothing would file one per green deploy.
  it('alerts only when the smoke step itself failed', () => {
    expect(match(lane, /^\s*if: (failure\(\) && steps\.\S+\.conclusion == 'failure')$/m)).toContain(
      `steps.${match(lane, /^\s*id: (\S+)$/m)}.conclusion`,
    )
  })

  // The alert is all a responder is handed, and it names a section of another file. A renamed
  // heading would leave it pointing at nothing.
  it('points the alert at the rollback runbook, by a heading that exists', () => {
    const [, file, heading] =
      /To roll production back: \\`([^\\]+)\\`, section '([^']+)'/.exec(lane) ?? []

    expect(file).toBe('docs/rules/deployment.md')
    expect(readRepoSource(file)).toContain(`\n## ${heading}\n`)
  })
})

// The smoke job publishes the preview it reads (#282), so what used to be a discovery
// question — whose build is this? — is now four couplings between the workflow and things
// outside it. Each fails silently: a drifted wrangler, an unpinned action, a stale address, or
// the one input that would write the PRODUCTION Worker's secrets.
describe('ci.yml', () => {
  const ci = readRepoSource('.github/workflows/ci.yml')

  // ⚠ Sliced, not searched per assertion — and the marker is asserted first. `indexOf` returns
  // -1 for a renamed job, and `slice(-1)` would leave one character, against which every
  // negative assertion below passes by vacuum. Same rule as `match()` above.
  const at = ci.indexOf('\n  smoke:')

  if (at < 0) throw new Error('ci.yml has no `smoke:` job — every assertion below would vacuum')

  const smoke = ci.slice(at)

  // ⚠ This is the one job holding the Cloudflare token, so `versions upload` is the only
  // wrangler command it may ever run: `deploy`, `versions deploy`, `rollback` or `secret put`
  // here would move production traffic, or rewrite the production Worker's secrets, from a pull
  // request. `pnpm exec` is also the whole version pin — it resolves the devDependency, so no
  // second version in this workflow can drift from `package.json`.
  it('runs the pinned wrangler, and no command but the upload', () => {
    const commands = [...smoke.matchAll(/pnpm exec wrangler (\S+(?: \S+)?)/g)].map((m) => m[1])

    expect(commands).toEqual(['versions upload'])
    expect(readPackage().devDependencies.wrangler).toContain(pinnedWrangler)
  })

  // ⚠ `wrangler preview` gives an assets-only Worker a placeholder script, and the platform then
  // serves the SPA fallback to browser navigations only, so `fetch('/search')` 404s on the
  // preview while production serves the shell (#282, measured on PR #299). `versions upload`
  // routes like `wrangler deploy`. It must also never become a deploy: that moves production.
  // ⚠ The default shell here is `bash -e` with no `pipefail`, so `tee` would swallow a failed
  // upload's status: the step would go green, the seds would write empty addresses, and the
  // report step would blame a refused address instead of classifying the outage.
  it('fails the publish when the upload fails, not when the capture does', () => {
    expect(smoke).toContain('set -o pipefail')
  })

  it('uploads a version of the app Worker under the pull request alias, and deploys nothing', () => {
    expect(match(smoke, /pnpm exec wrangler versions upload --config (\S+)/)).toBe(APP_CONFIG)
    expect(smoke).toContain('--preview-alias "pr-$PR_NUMBER"')
    expect(match(smoke, /^\s*PR_NUMBER: (.+)$/m)).toBe('${{ github.event.pull_request.number }}')
  })

  // ⚠ The alias follows the pull request across pushes, so a later push's build would answer for
  // this commit's — #138's defect, one platform along. The specs read the version's own address,
  // which is fixed to the version just uploaded.
  it('reads the immutable preview address, not the one that follows the branch', () => {
    expect(match(smoke, /^\s*PREVIEW_URL: \$\{\{ steps\.\S+\.outputs\.(\S+) \}\}$/m)).toBe(
      'version-url',
    )
  })

  // ⚠ The reverse coupling, and the one `finalize-pr/SKILL.md` names: a per-commit alias under
  // the `Branch Preview URL` label freezes, so the reviewer opens a dead build two pushes
  // later. `branch-preview-url.mjs` matches the anchor's own text, so the label has to sit on
  // the address that follows the preview. Swapping the two was watched change its output.
  //
  // Each address is read off the line wrangler prints it on, and the guard checks both and
  // hands on only what it checked.
  it('labels the branch-following address in the check run, and only that one', () => {
    expect(match(smoke, /<a href=\\"\$(\w+)\\">Branch Preview URL<\/a>/)).toBe('STABLE_URL')
    expect(match(smoke, /^\s*STABLE_URL: \$\{\{ steps\.(\S+) \}\}$/m)).toBe(
      'guard.outputs.stable-url',
    )
    expect(smoke).toContain("sed -n 's/^Version Preview Alias URL: */alias-url=/p'")
    expect(smoke).toContain('node scripts/assert-preview-host.mjs "$PINNED_URL" "$ALIAS_URL"')
  })

  // ⚠ The upload must run the Worker's own build script, not the plain one. A `dist/_redirects`
  // splat is rejected by the Workers API as an infinite loop (100324) and fails the whole upload
  // (#280, #295); #283 deleted the file, so the guard is dormant rather than gone. The pairing of
  // the config with the script that fills it is pinned in `wrangler-config.test.ts`; this is the
  // pairing of that script with the job that uploads from it.
  it("builds the upload with the app Worker's own build script", () => {
    expect(smoke).toContain('run: pnpm build:worker')
    expect(smoke).not.toMatch(/^\s*(- )?run: pnpm build$/m)
  })

  // ⚠ The plan step decides whether to publish; the build step consumes what it decided on.
  // Gating on fewer secrets than the build reads lets a half-entered set upload a build with a
  // `VITE_*` value inlined as empty, which arrives as a red `boot-origins` spec blaming the
  // deploy rather than as the missing secret it is (PR #299). Neither list can move alone.
  it('gates the publish on every secret the preview build reads', () => {
    const gated = [...match(smoke, /^\s*HAS_SECRETS: (.+)$/m).matchAll(/secrets\.(\w+)/g)]
    const read = [...smoke.matchAll(/\$\{\{ secrets\.((?:VITE|CLOUDFLARE)_\w+) \}\}/g)]

    expect(read.length).toBeGreaterThan(0)
    expect([...new Set(gated.map((m) => m[1]))].sort()).toEqual(
      [...new Set(read.map((m) => m[1]))].sort(),
    )
  })

  // The plan step names the states, and the report step decides which are loud. Two copies of
  // one vocabulary, in one file, with nothing between them: a reason the report does not know
  // reddens a fork's pull request, and a reason nothing emits is dead advice. Only `dependabot`,
  // `fork` and `queue` may exit 0 — every other route to no preview fails the job, which is this
  // lane's first invariant (`docs/testing.md`).
  it('reports every state the plan step can emit, and makes only three of them quiet', () => {
    const emitted = [...smoke.matchAll(/^\s*reason=(\S+)$/gm)].map((m) => m[1])
    const handled = [...smoke.matchAll(/^\s{12}([a-z|-]+)\)$/gm)].map((m) => m[1])
    const quiet = [...smoke.matchAll(/^\s{12}(\S+)\)\n\s*FATAL=false$/gm)].map((m) => m[1])

    expect(emitted.length).toBeGreaterThan(1)
    expect([...emitted].sort()).toEqual([...handled].sort())
    expect(quiet.sort()).toEqual(['dependabot', 'fork', 'queue'])

    // Without the fallback, a state added to the plan step and not here would inherit the
    // previous case's advice instead of going loud.
    expect(smoke).toMatch(/^\s{12}\*\)$/m)
  })

  // A Dependabot branch is same-repo, and a run Dependabot triggers reads the Dependabot secrets,
  // never the Actions ones. Left to `no-credentials` it would go red, telling the reader to add
  // Actions secrets that are already entered. The test sits INSIDE the same-repo branch, so a
  // fork stays a fork.
  it('gives a run Dependabot triggered its own reason, inside the same-repo branch', () => {
    expect(match(smoke, /^\s*ACTOR: (.+)$/m)).toBe('${{ github.actor }}')
    expect(smoke).toMatch(
      /\[ "\$SAME_REPO" = "true" \]; then\n\s*if \[ "\$ACTOR" = "dependabot\[bot\]" \]; then\n\s*reason=dependabot\n\s*else\n\s*reason=no-credentials\n\s*fi\n\s*else\n\s*reason=fork\n/,
    )

    // The advice names a section of another file, and a renamed heading is dead advice.
    const advice = match(smoke, /^\s{12}dependabot\)\n([\s\S]*?)^\s{14};;$/m)

    expect(advice).toContain('docs/rules/deployment.md')
    expect(readRepoSource('docs/rules/deployment.md')).toContain(
      `\n## ${match(advice, /'([^']+)'/)}\n`,
    )
  })

  // The quiet skip above costs a Dependabot pull request its preview read, and what makes that
  // safe is `.github/dependabot.yml` updating actions alone: such a pull request cannot change
  // the deployed bundle. An npm entry there would make every dependency bump — the pull requests
  // that DO change it — collect a green Smoke check that read nothing, with no red anywhere. So
  // the premise is pinned here rather than left to the prose beside each copy of the reason.
  it('keeps the quiet skip safe by updating actions alone', () => {
    // Matched loosely on purpose: a second entry written with another spacing, quoted, or in a
    // flow-style list must fail here rather than leave the first match passing for the file.
    const ecosystems = [
      ...readRepoSource('.github/dependabot.yml').matchAll(/package-ecosystem:\s*['"]?([\w-]+)/g),
    ].map((m) => m[1])

    expect(ecosystems).toEqual(['github-actions'])
  })

  // ⚠ A wrong `on:` block here fails silently, in both directions. `docs/testing.md` § "The merge
  // queue is the only gate that reads the tree a merge will produce" says how (#375).
  it('triggers on the pull request and the merge queue, and on no push', () => {
    expect(workflowEvents(ci)).toEqual(['merge_group', 'pull_request'])
  })

  // The guard is what refuses the `-design` playground's host. A publish step whose address
  // nothing checks is the silent green this whole lane exists to prevent.
  it('checks the published address against the app Worker', () => {
    expect(smoke).toContain('node scripts/assert-preview-host.mjs')

    const guard = readRepoSource('scripts/assert-preview-host.mjs')

    // The name comes off the config, never typed in: a rename has to break the guard rather
    // than leave it anchored on a Worker that no longer exists.
    expect(guard).toContain('appWorkerName()')
  })
})

// The browser lane is meant to be a REQUIRED check, and a required check fails silently in both
// directions: renamed, the ruleset waits on a check nothing posts any more; skipped or softened,
// it reports a green that refuses no merge. `docs/testing.md` § "The browser lane" says why it
// blocks.
describe('ci.yml browser lane', () => {
  const ci = readRepoSource('.github/workflows/ci.yml')
  const job = jobIn(ci, 'browser')
  const lane = steps(job).filter((step) => /^\s*run: pnpm test:browser$/m.test(step))

  it('posts the check name the ruleset records', () => {
    const name = match(job, /^ {4}name: (.+)$/m)

    expect(name).toBe('Browser lane')
    expect(
      match(readRepoSource('docs/testing.md'), /^\| Required status checks \|(.+)\|/m),
    ).toContain(`\`${name}\``)
  })

  it('runs on the pull request and in the merge queue alike, with nothing to skip it', () => {
    expect(workflowEvents(ci)).toEqual(['merge_group', 'pull_request'])
    expect(job).not.toMatch(/^ {4}if:/m)
    expect(lane).toHaveLength(1)
    expect(lane[0].replace(SCOPE_IF, '')).not.toMatch(/^\s*if:/m)
  })

  it('fails the workflow on the first failure, with no retry to hide a flake', () => {
    // The lane step runs a package script, so a flag there reaches CI as surely as one here.
    const runners = Object.values(readPackage().scripts).filter((script) =>
      /\bplaywright test\b/.test(script),
    )

    expect(job).not.toMatch(/continue-on-error/)
    expect(job).not.toMatch(/--retries/)
    expect(runners.length).toBeGreaterThan(0)
    for (const script of runners) expect(script).not.toMatch(/--retries/)
    expect(match(readRepoSource('playwright.config.ts'), /^\s*retries: (\S+),$/m)).toBe('0')
  })

  it('pins every action it uses by commit SHA', () => {
    // `sydevs/` is this organisation's own, followed at `@main` on purpose (the `every workflow`
    // block below says why).
    const refs = [...job.matchAll(/^\s*(?:- )?uses: (?!sydevs\/)\S+@(\S+)/gm)].map((m) => m[1])

    expect(refs.length).toBeGreaterThan(0)
    for (const ref of refs) expect(ref).toMatch(/^[0-9a-f]{40}$/)
  })
})

/**
 * Both `ci.yml` consumers read the one entry `browser-cache.yml` writes on `main`, and each half
 * fails silently: a key or path a character apart never hits, and a save in `ci.yml` writes an
 * entry no later ref can read (#459).
 */
const expectRestoresWarmedCache = (job: string) => {
  const cache = browserCache(job)

  expect(cacheActions(job)).toEqual(['actions/cache/restore'])
  expect(cache.keys).toHaveLength(1)
  expect(cache.paths).toHaveLength(1)
  expect(cache).toEqual(browserCache(warmWorkflow))
}

/** How a workflow names the browser cache: its keys, its paths. */
const browserCache = (workflow: string) => ({
  keys: [...new Set([...workflow.matchAll(/^\s*key: (.+)$/gm)].map((m) => m[1]))],
  paths: [...new Set([...workflow.matchAll(/^\s*path: (~\/.+)$/gm)].map((m) => m[1]))],
})

describe('browser-cache.yml', () => {
  // The default branch is the one cache scope a pull request and a merge-queue run share.
  it('saves on main, the scope every consumer can restore from', () => {
    expect(workflowEvents(warmWorkflow)).toEqual(['push', 'workflow_dispatch'])
    expect(match(warmWorkflow, /^ {4}branches: (.+)$/m)).toBe('[main]')
    expect(cacheActions(warmWorkflow)).toEqual(['actions/cache/restore', 'actions/cache/save'])
  })

  // What makes one entry serve both consumers: the warm job saves the full Chromium alone, and
  // the accessibility gate asks for that build by channel. Drop the channel and the gate
  // launches the headless shell, which this entry does not hold, on a required check.
  it('saves the one build both consumers launch', () => {
    const install = steps(warmWorkflow).filter((step) => /playwright install\b/.test(step))

    expect(install).toHaveLength(1)
    expect(match(install[0], /^\s*run: (.+playwright install.+)$/m)).toContain('--no-shell')
    expect(a11yGate).toMatch(/chromium\.launch\(\{\s*channel: 'chromium'/)
  })

  it('pins every action it uses by commit SHA', () => {
    const refs = [...warmWorkflow.matchAll(/^\s*(?:- )?uses: \S+@(\S+)/gm)].map((m) => m[1])

    expect(refs.length).toBeGreaterThan(0)
    for (const ref of refs) expect(ref).toMatch(/^[0-9a-f]{40}$/)
  })
})

// A lane that stopped reading the resolver would be green everywhere a browser is installed, and
// fail only on the machines #557 is about.
describe('the Chromium both lanes launch', () => {
  it('resolves the executable through one reader, so one answer serves both', () => {
    const wiring = 'executablePath: chromiumExecutablePath()'

    expect(readRepoSource('playwright.config.ts')).toContain(wiring)
    expect(a11yGate).toContain(wiring)
  })
})

const ciWorkflow = readRepoSource('.github/workflows/ci.yml')
const gateJob = jobIn(ciWorkflow, 'gate')
const browserJob = jobIn(ciWorkflow, 'browser')

// One key, built by one reader, for the warm job that writes the entry and the two jobs that
// restore it. Every way of breaking that is silent: a key a character apart never hits, and a
// second read of the version decides half a key nothing wrote (#462).
describe('the Chromium cache key', () => {
  const SCOPES: [string, string][] = [
    ["ci.yml's gate job", gateJob],
    ["ci.yml's browser lane", browserJob],
    ['browser-cache.yml', warmWorkflow],
  ]

  it.each(SCOPES)('%s builds it from the one reader, and nothing else', (_where, scope) => {
    const reader = steps(scope).filter((step) => /^\s*id: playwright$/m.test(step))

    expect(reader).toHaveLength(1)
    expect(match(reader[0], /^\s*run: (.+)$/m)).toBe(
      'node scripts/playwright-version.mjs >> "$GITHUB_OUTPUT"',
    )
    expect(browserCache(scope).keys).toEqual([
      'playwright-chromium-${{ runner.os }}-${{ steps.playwright.outputs.version }}',
    ])
  })

  // ⚠ The two consumers, never the warm job, for this row and the next: it is the one that
  // saves. The accessibility step is on the critical path of the one required check and the merge
  // queue pays it again per merge, so where its browser comes from is a cost the gate carries
  // (#459).
  it.each(SCOPES.slice(0, 2))('%s restores the warmed entry, saving none', (_where, job) => {
    expectRestoresWarmedCache(job)
  })

  it.each(SCOPES.slice(0, 2))('%s installs whatever the restore left behind', (_where, job) => {
    const install = steps(job).filter((step) => /playwright install\b/.test(step))

    expect(install).toHaveLength(1)
    // ⚠ The run line, never the step: a step's own comment names both flags, so a step-wide
    // `toContain` passes on the prose after the command has lost the flag.
    const run = match(install[0], /^\s*run: (.+playwright install.+)$/m)

    // An `if:` hands a partially restored entry on as a browser; `--with-deps` installs system
    // libraries no cache holds; `--no-shell` keeps what a miss downloads to what the key promises.
    expect(run).toContain('--with-deps')
    expect(run).toContain('--no-shell')
    expect(install[0].replace(SCOPE_IF, '')).not.toMatch(/^\s*if:/m)
  })

  // The key names the `playwright` pin, which is what `pnpm exec playwright install` downloads,
  // while both consumers launch through `@playwright/test`. Bump one alone and pnpm installs a
  // second, nested `playwright`: the lane then hunts a Chromium revision nothing downloaded and
  // tells the reader to run the install that just ran. ⚠ #461 held these equal for a reason that
  // is gone — two readers decided one key, and one reader does now.
  it('names a version the package both consumers launch through agrees with', () => {
    const { devDependencies } = readPackage()

    expect(devDependencies.playwright).toBe(devDependencies['@playwright/test'])
  })
})

// The gate job runs the unit lane through the coverage script, so one step is both the lane and
// its measurement. Each way of getting that wrong is silent: a second step paying for the lane
// twice, a tolerance that lets a red spec through, or a summary reading a file nothing writes.
describe("ci.yml's gate job, on the unit lane", () => {
  it('runs the lane once, as the same vitest run the lean gate makes', () => {
    const { scripts } = readPackage()
    // ⚠ Which `pnpm test:*` steps are vitest is read off package.json, never listed here: the
    // accessibility gate is a step of this same job and drives a browser, not the lane. A
    // second vitest step still fails this, which is the whole point.
    const lanes = [...gateJob.matchAll(/^\s*(?:- )?run: (pnpm test\S*)/gm)]
      .map((m) => m[1])
      .filter((command) => scripts[command.replace(/^pnpm /, '')]?.includes('vitest'))

    expect(lanes).toEqual(['pnpm test:coverage'])
    expect(scripts['test:coverage']).toBe(`${scripts['test:run']} --coverage`)
  })

  // The step is the bare command: no `|| true` after it, and no key under it such as
  // `continue-on-error`, either of which would report a red spec as a green gate.
  it('lets a failing spec fail the job', () => {
    expect(gateJob.replace(SCOPE_IF, '')).toMatch(/^ {6}- run: pnpm test:coverage\n(?! {8}\S)/m)
  })

  // The path is the `json-summary` reporter's own, under vitest's default reports directory.
  // Nothing else couples the two, and a summary step that finds no file only annotates.
  it('summarises the report the coverage config writes, into a directory git ignores', () => {
    const config = readRepoSource('vitest.config.ts')
    const [directory, file] = match(gateJob, /^\s*SUMMARY=(\S+)$/m).split('/')

    expect(file).toBe('coverage-summary.json')
    expect(config).toContain("'json-summary'")
    expect(config).not.toContain('reportsDirectory')
    expect(readRepoSource('.gitignore').split('\n')).toContain(directory)
  })

  // The floor fails that same step. `autoUpdate` would rewrite the config from whichever run
  // made it, CI's included, so a floor could fall without a reviewer seeing it move.
  it('gates every figure on a floor that only a commit moves', () => {
    const config = readRepoSource('vitest.config.ts')
    const floor = match(config, /thresholds: \{([^}]*)\}/)

    for (const metric of ['statements', 'branches', 'functions', 'lines']) {
      expect(floor).toMatch(new RegExp(`\\b${metric}: \\d+\\b`))
    }
    expect(config).not.toContain('autoUpdate')
  })
})

// The formatting gate (#468; the root `AGENTS.md` carries why it exists). Each half of it fails
// silently: gated on the full lane it would skip the docs-only change it exists for, and an
// ignore entry that goes missing reds a file whose producer writes the bytes.
describe("ci.yml's gate job, on formatting", () => {
  // ⚠ The inverse of every other pin here: this step may carry NO `if:`, the light lane's
  // included. A guide is what the light lane is for, and what this gate measures.
  it('carries no if:, nor does the install it needs', () => {
    // ⚠ Match the YAML, never the step, as the Chromium pins above do: a chunk ends at the next
    // `- `, so it carries the following step's leading comments, and a comment writing an `if:`
    // or a command as an example would red this for nothing.
    const gateSteps = steps(gateJob).map((step) => step.replace(/^\s*#.*$/gm, ''))
    const checks = gateSteps.filter((step) => /^\s*run: pnpm format:check$/m.test(step))
    const setup = gateSteps.filter((step) =>
      /pnpm\/action-setup|actions\/setup-node|run: pnpm install/.test(step),
    )

    expect(checks).toHaveLength(1)
    expect(setup).toHaveLength(3)
    for (const step of [...checks, ...setup]) expect(step).not.toMatch(/^\s*if:/m)
  })

  // Coupled by construction, not by two literals: a `format` that reaches less than the check
  // leaves the gate red after `pnpm format`, and the next author formats by hand — which is the
  // drift this closes, one file at a time. The literal is the scope, which must stay the repo.
  it('fixes exactly what it checks', () => {
    const { scripts } = readPackage()

    expect(scripts['format:check']).toBe('prettier --check .')
    expect(scripts.format).toBe(scripts['format:check'].replace('--check', '--write'))
  })

  // One authority over a file's formatting. While eslint carried `prettier/prettier`, the gate
  // checked `{js,jsx,ts,tsx}` twice — and the second reading was the slow one, at 16.9s against
  // 8.1s for `pnpm lint` on 4 cores. A re-added rule is invisible: it reports the same bytes.
  it('leaves every file prettier parses to prettier', () => {
    const { devDependencies } = readPackage()

    expect(readRepoSource('eslint.config.js')).not.toMatch(/'prettier\/prettier'/)
    expect(devDependencies).not.toHaveProperty('eslint-plugin-prettier')
    expect(devDependencies).toHaveProperty('eslint-config-prettier')
  })

  // why: .prettierignore, beside each entry.
  it('excludes what prettier may not rewrite, and what no unattended run could', () => {
    const ignored = readRepoSource('.prettierignore').split('\n')

    for (const path of [
      'src/types/payload/',
      'src/lib/shape/atlas-url-contract.json',
      'pnpm-lock.yaml',
      '.claude/',
      '.mcp.json',
      '.vscode/',
      'docs/rules/code-comments.md',
    ])
      expect(ignored, path).toContain(path)
  })
})

// `pnpm size` sends whoever re-measures the Sentry gap to the one credentialed build CI runs,
// and names it in an operator instruction. Nothing else couples that spelling to the step, and
// the rename is silent both ways: the instruction would name a step `ci.yml` no longer has,
// while the gate kept failing until someone re-measured. The step is found by the token it
// sets, so this cannot pass by matching the name against itself.
describe("ci.yml's gate job, on the credentialed build", () => {
  const credentialed = steps(gateJob).filter((step) => /^\s*SENTRY_AUTH_TOKEN:/m.test(step))

  it('is one step, identified by the token rather than by its name', () => {
    expect(credentialed).toHaveLength(1)
  })

  // Scoped to `REMEASURE` itself, never to the whole file: the comment beside the constant
  // quotes the same name, so a file-wide match stays green against the very paraphrase this
  // pins — measured.
  it('is named verbatim by the re-measure instruction', () => {
    const instruction = match(
      readRepoSource('scripts/check-bundle-size.mjs'),
      /\nconst REMEASURE =\n([\s\S]*?)\n\n/,
    )

    expect(instruction).toContain(`"${match(credentialed[0], /^name: (.+)$/m)}"`)
  })
})

// Nothing couples `.node-version` to the floor `package.json` declares, so CI installed an engine
// this repo itself called unsupported for months — visible only as a `WARN Unsupported engine`
// line in a green job nobody opens (#593). The Workers build image reads the same file
// (`docs/rules/deployment.md`), so the pin is the whole lever and nothing else names a version.
describe('the Node release every lane installs', () => {
  const pinned = match(readRepoSource('.node-version'), /^(\d+\.\d+\.\d+)\s*$/)

  // ⚠ This holds the pin against THIS repo's own declaration, whatever form it takes. Every other
  // `engines.node` in the tree is the install's to hold: `.npmrc`'s `engine-strict` fails it on a
  // release any of them refuses, naming the package, where pnpm otherwise only warns (#598). A pin
  // the declaration admits and a dependency refuses therefore reds every lane's install, not this.
  // ⚠ One coupling is held elsewhere, because no install can see it: a declaration that merely
  // ADMITS a release the tree refuses installs green until a pin names one, so
  // `src/config/api/payload-pins.test.ts` holds this one inside `payload`'s own range (#624) and
  // the describe below holds it inside every installed package's (#627).
  it('names a release that satisfies the engines.node package.json declares', () => {
    const declared: string = readPackage().engines.node

    // An absent declaration is an empty range, which every version satisfies.
    expect(declared, 'package.json declares no engines.node').toBeTruthy()

    expect(satisfies(pinned, declared), `${pinned} does not satisfy ${declared}`).toBe(true)
  })

  // A step naming a version inline would take that one and leave the file behind, so the
  // assertion above would hold while the lane ran something else. Counted, not read per step:
  // keys come in any order, and a per-step filter drops what it cannot parse.
  it('is the only place a workflow here names a Node version', () => {
    const yaml = WORKFLOWS.map(readRepoSource).join('\n')
    const setups = uses.filter(({ ref }) => ref.startsWith('actions/setup-node@')).length

    // Zero would pass the equality below on nothing.
    expect(setups).toBeGreaterThan(0)

    expect([...yaml.matchAll(/^\s*node-version-file: \.node-version$/gm)]).toHaveLength(setups)
    expect([...yaml.matchAll(/^\s*node-version:/gm)]).toHaveLength(0)
  })
})

/** One package the lockfile records an `engines.node` for, with the fields pnpm installs by. */
type LockedEngine = { id: string; node: string; os?: string[]; cpu?: string[] }

/**
 * ⚠ The `engines` member is a YAML flow mapping, and `node` is not always alone or first in it
 * — `destroy@1.2.0` records `{node: '>= 0.8', npm: 1.2.8000 || >= 1.4.16}`. A read to the
 * closing brace hands `semver` the `npm` range as well and throws on every such package.
 */
const NODE_ENGINE = /(?:^|[{,] ?)node: (?:'([^']*)'|"([^"]*)"|([^,}]+))/

const unquoted = (value: string) => value.replace(/^'(.*)'$/, '$1')

/** The `packages:` section's entries. `snapshots:` repeats every key and records no `engines`. */
function lockedEngines(lockfile: string): LockedEngine[] {
  const section = lockfile.split(/^packages:$/m)[1]?.split(/^snapshots:$/m)[0]

  if (!section) throw new Error('pnpm-lock.yaml has no `packages:` section')

  const locked: LockedEngine[] = []
  let id = ''
  let current: LockedEngine | undefined

  for (const line of section.split('\n')) {
    if (/^ {2}\S/.test(line)) {
      id = unquoted(line.trim().replace(/:$/, ''))
      current = undefined
      continue
    }

    const engines = /^ {4}engines: \{(.*)\}$/.exec(line)
    const node = engines && NODE_ENGINE.exec(engines[1])

    if (node) {
      current = { id, node: (node[1] ?? node[2] ?? node[3]).trim() }
      locked.push(current)
    }

    // An entry's `os` and `cpu` follow its `engines`, so a platform field with no entry open
    // belongs to one of the 57 packages here declaring no `engines.node`.
    const platform = /^ {4}(os|cpu): \[(.+)\]$/.exec(line)

    if (platform && current)
      current[platform[1] as 'os' | 'cpu'] = platform[2].split(', ').map(unquoted)
  }

  return locked
}

// The assertion above is satisfiability: one release against this repo's declaration. It cannot
// see a declaration WIDER than the tree, and `.npmrc`'s `engine-strict` cannot either — it fails
// an install only once a pin NAMES a refused release, never while the declaration merely admits
// one. So the open-ended upper bound this repo carried before #626 admitted Node 25 against seven
// installed packages, with every gate green (#627).
// Measured 2026-12-10: 634 records, 107 distinct ranges, 507 installed here, 3.6 ms.
describe('the engines.node this repo declares', () => {
  const lockfile = readRepoSource('pnpm-lock.yaml')
  const locked = lockedEngines(lockfile)

  // ⚠ Skipped by platform, never by name: a package pnpm does not install here bounds nothing
  // this repo may run. `@img/sharp-win32-ia32` declares `^20.9.0`, so an unfiltered assertion is
  // red on a declaration no Node 22 release could satisfy.
  const installed = locked.filter(
    ({ os, cpu }) => (!os || os.includes(process.platform)) && (!cpu || cpu.includes(process.arch)),
  )

  // A parse that silently dropped entries, or a filter that kept none, would pass the assertion
  // below on nothing. The count comes from a dumber expression than the parser's, so the two
  // cannot agree by sharing a defect.
  it('reads every engines.node the lockfile records, and skips only platform packages', () => {
    const declaring = [...lockfile.matchAll(/^ {4}engines: \{.*\bnode:/gm)].length

    expect(declaring).toBeGreaterThan(0)
    expect(locked).toHaveLength(declaring)
    expect(installed.length).toBeGreaterThan(locked.length / 2)
    expect(locked.length).toBeGreaterThan(installed.length)
  })

  // Non-widening, never equality: equality would force this declaration to track whichever
  // dependency is tightest today, forever.
  it('admits no Node release an installed package refuses', () => {
    const declared = readPackage().engines.node

    expect(declared, 'package.json declares no engines.node').toBeTruthy()

    expect(
      installed
        .filter(({ node }) => !subset(declared, node))
        .map(({ id, node }) => `${id} ${node}`),
    ).toEqual([])
  })
})

// A tag is a name its owner can move, and a workflow that names one runs whatever the tag points
// at on the day — with this repository's secrets in reach. A commit SHA cannot move, so a new
// release arrives only as a pull request somebody reads (`.github/dependabot.yml` opens it).
describe('every workflow', () => {
  // `sydevs/` is this organisation's own shared workflow, followed at `@main` on purpose, and a
  // `./` path is this repository at the commit under test. Everything else is somebody else's.
  const thirdParty = uses.filter(({ ref }) => !/^(sydevs\/|\.\/)/.test(ref))

  it('pins each third-party action by commit SHA, with its version beside it', () => {
    // A count of zero means the pattern above stopped matching, and every expectation below
    // would pass on nothing.
    expect(thirdParty.length).toBeGreaterThan(0)

    expect(thirdParty.filter(({ ref }) => !/@[0-9a-f]{40}$/.test(ref))).toEqual([])

    // The comment is the only readable half of a pin, and it is what Dependabot rewrites when it
    // moves the SHA — on the same line, or it is left behind.
    expect(thirdParty.filter(({ comment }) => !/^#\s*v\d/.test(comment))).toEqual([])
  })
})

// The light lane skips steps on a docs-only change, so a file the specs READ must never count as
// light: a change to it would then merge without the lane that parses it. Everything is decided
// by one regex in `ci.yml`, held as a workflow-level `env` key so the three `change-scope` calls
// cannot drift apart.
describe('ci.yml light lane', () => {
  const light = new RegExp(match(ciWorkflow, /^\s*LIGHT_PATHS: '(.+)'$/m))

  it('passes that one list to every job that classifies the change', () => {
    const passed = [...ciWorkflow.matchAll(/^\s*light: (.+)$/gm)].map((m) => m[1])

    expect(passed).toEqual(Array<string>(3).fill('${{ env.LIGHT_PATHS }}'))
  })

  it('counts a guide as light, and never a file a spec or the build reads', () => {
    for (const path of [
      'CLAUDE.md',
      'src/views/AGENTS.md',
      'docs/stacked-prs.md',
      'docs/rules/code-comments.md',
      'docs/rules/mapbox.md',
      '.claude/skills/pr-prep/check.sh',
    ])
      expect(light.test(path), path).toBe(true)

    for (const path of [
      'docs/embedding.md',
      'docs/testing.md',
      'docs/rules/deployment.md',
      'src/App.tsx',
      'package.json',
      '.node-version',
      '.github/workflows/ci.yml',
      'scripts/ci-workflows.test.ts',
      'public/_headers',
    ])
      expect(light.test(path), path).toBe(false)
  })

  it('skips Smoke through the scope job, not the workflow', () => {
    const smoke = ciWorkflow.slice(ciWorkflow.indexOf('\n  smoke:'))

    expect(smoke).toMatch(/^ {4}needs: scope$/m)
    expect(smoke).toMatch(/^ {4}if: \$\{\{ needs\.scope\.outputs\.full == 'true' \}\}$/m)
    expect(ciWorkflow).not.toMatch(/^\s+paths(-ignore)?:/m)
  })
})

// The report step decides which KIND of red a skipped smoke run is, and a live Cloudflare
// outage is the only other thing that exercises its branches — so these run the step's own
// shell. Branch ORDER and the assembled annotation are the properties at stake, and no
// assertion over the YAML text reaches either. `docs/testing.md` § "Why a red Smoke check says
// which kind of red" holds the table they pin.
describe("ci.yml's smoke report step", () => {
  const step = steps(jobIn(ciWorkflow, 'smoke')).find((it) =>
    it.startsWith('name: Report a smoke run that read nothing'),
  )

  if (!step) throw new Error('no report step — every assertion below would vacuum')

  const marker = 'run: |\n'

  if (!step.includes(marker)) throw new Error('the report step carries no `run: |` block')

  const script = step.slice(step.indexOf(marker) + marker.length)
  const roots: string[] = []

  afterAll(() => roots.forEach((root) => rmSync(root, { force: true, recursive: true })))

  /**
   * What the wrangler the pin below holds wrote to stderr when Cloudflare's edge answered a
   * non-JSON body — recorded from a run against a 503 stub, so the message, its escape codes
   * and its notes are the real ones rather than a shape assumed of them.
   */
  const OUTAGE = [
    '\u001b[31m\u2718 \u001b[41;31m[\u001b[41;97mERROR\u001b[41;31m]\u001b[0m \u001b[1mReceived a malformed response from the API\u001b[0m',
    '',
    '  <!DOCTYPE html><html><head><title>503 Service Temporarily Unavailable</title></head><body><h1>Servic... (length = 132)',
    '  GET /accounts/x/workers/services/sahajatlas-web -> 503 Service Unavailable',
    '  Cloudflare Ray ID: 9a1b2c3d4e5f6789-YYZ',
  ].join('\n')

  /**
   * Cloudflare reporting the fault as its own, through the same well-formed JSON wrapper the
   * refusal below arrives in — copied out of PR #628's Smoke job, run `47540596705`, which spent
   * one of that head's `fix-ci` passes on it.
   */
  const INTERNAL = [
    '\u001b[31m\u2718 \u001b[41;31m[\u001b[41;97mERROR\u001b[41;31m]\u001b[0m \u001b[1mA request to the Cloudflare API (/accounts/***/workers/scripts/sahajatlas-web/assets-upload-session) failed.\u001b[0m',
    '',
    '  An unknown error has occurred. If this error persists, please file a report in workers-sdk (\u001b[4mhttps://github.com/cloudflare/workers-sdk/issues\u001b[0m) or reach out to your account team. [code: 10013]',
  ].join('\n')

  /**
   * A publish failure this repo caused: the API answered, in well-formed JSON, that it refused.
   * Recorded the same way, against a stub answering 403 with an `errors` array.
   */
  const REFUSED = [
    '\u001b[31m\u2718 \u001b[41;31m[\u001b[41;97mERROR\u001b[41;31m]\u001b[0m \u001b[1mA request to the Cloudflare API (/accounts/x/workers/services/sahajatlas-web) failed.\u001b[0m',
    '',
    '  Authentication error [code: 10000]',
  ].join('\n')

  /** Every signature the step titles, one per shape a real failure has been seen in. */
  const INFRASTRUCTURE: [string, string][] = [
    ['a body that was no API response', OUTAGE],
    ["Cloudflare's own internal error", INTERNAL],
  ]

  /**
   * Runs the step as the default shell runs it, over the publish log the step greps. A `null`
   * log is the publish that wrote none — a failure before wrangler ran at all.
   */
  const report = (log: string | null, guard = 'skipped') => {
    const tmp = mkdtempSync(join(tmpdir(), 'smoke-report-'))

    roots.push(tmp)

    if (log !== null) writeFileSync(join(tmp, 'publish.log'), `${log}\n`)

    const run = spawnSync('bash', ['-e', '-c', script], {
      encoding: 'utf8',
      env: {
        ...process.env,
        REASON: 'publish',
        PUBLISH_OUTCOME: 'failure',
        GUARD_OUTCOME: guard,
        GITHUB_STEP_SUMMARY: join(tmp, 'summary.md'),
        RUNNER_TEMP: tmp,
      },
    })

    return { annotation: run.stdout.trim(), status: run.status }
  }

  // ⚠ The title is the loop's own value, `ci.infraLabel` in sydevs/claude-workflow's
  // `loop-config.json`, which nothing here can read. A one-sided rename leaves this repo
  // emitting a title the dispatcher no longer classifies on, and the red looks ordinary.
  it.each(INFRASTRUCTURE)(
    'titles a Cloudflare-side failure as infrastructure, and still fails the job (%s)',
    (_what, log) => {
      const { annotation, status } = report(log)

      expect(annotation).toMatch(/^::error title=infrastructure-failure::/)
      expect(status).toBe(1)
    },
  )

  // The publish step writes the log and the report step greps it, and the two name one path in
  // two places. A drift between them is silent: the grep would find nothing, and every outage
  // would go back to the untitled branch.
  it('greps the log the publish step writes', () => {
    const publish = steps(jobIn(ciWorkflow, 'smoke')).find((it) =>
      it.startsWith('name: Publish the preview'),
    )

    if (!publish) throw new Error('no publish step — the assertion below would vacuum')

    expect(script).toContain(`"${match(publish, /^\s*LOG="(\S+)"$/m)}"`)
  })

  it.each(INFRASTRUCTURE)(
    'tells the reader a re-run repairs it, never that it fails identically (%s)',
    (_what, log) => {
      const { annotation } = report(log)

      expect(annotation).not.toContain('fails identically')
      expect(annotation).toContain('re-run IS the repair')
    },
  )

  // An unreadable cause is this repo's until something proves otherwise, which is why the
  // no-log case belongs beside the one the API refused in JSON.
  it.each([
    ['a refusal the API answered in JSON', REFUSED],
    ['no log to read at all', null],
  ])('leaves a publish failure from this repo untitled (%s)', (_what, log) => {
    const { annotation, status } = report(log)

    expect(annotation).toMatch(/^::error::The preview publish produced no address/)
    expect(annotation).toContain('fails identically')
    expect(status).toBe(1)
  })

  // Read off the guard's outcome rather than the log, so it must stay untitled even while an
  // infrastructure signature is on disk — the `grep` is never reached. This is the branch order
  // the text cannot pin.
  it('leaves a refused address untitled, whatever the artifacts say', () => {
    const { annotation, status } = report(OUTAGE, 'failure')

    expect(annotation).toMatch(/^::error::The published address was refused/)
    expect(status).toBe(1)
  })

  // A bump moves what the grep reads, and that degradation is silent — an infrastructure red
  // would go back to firing `fix-ci`. It reaches both signatures because wrangler renders both:
  // its own malformed-response text, and the `[code: …]` token it wraps Cloudflare's error in.
  it('reds a wrangler bump, so the recorded logs are re-recorded against it', () => {
    expect(
      pinnedWrangler,
      'wrangler moved: re-record the logs above against it, then move this pin',
    ).toBe('4.150.0')
  })
})
