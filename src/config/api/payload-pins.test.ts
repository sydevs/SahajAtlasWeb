import { subset } from 'semver'
import { describe, expect, it } from 'vitest'

import { readRepoSource } from '@/test-support/repo-source'

/**
 * Pinned exact to SahajCloud's own `payload` version, and why: `docs/rules/data-layer.md`. A
 * range is what let `@payloadcms/sdk` resolve a minor ahead of SahajCloud here (#624), and in
 * sydevs/WeMeditateWeb#223 before that.
 *
 * The version is carried by `pnpm types:cms`, which reads SahajCloud's `package.json` at the
 * commit it fetched the types from and records `dependencies.payload` in `provenance.json`
 * (#627). So this file still runs offline, on two file reads.
 *
 * Reading the names off the manifest keeps the list closed: a fourth `@payloadcms/*` package
 * added with a range fails here, where a named triple would have admitted it. Both dependency
 * sections are read, since the plausible fourth is dev-only — SahajCloud carries
 * `@payloadcms/typescript-plugin` in that section, and it generates against the same producer.
 */
const manifest = JSON.parse(readRepoSource('package.json')) as {
  dependencies: Record<string, string>
  devDependencies: Record<string, string>
  engines: { node: string }
}

const pinned = Object.entries({ ...manifest.dependencies, ...manifest.devDependencies }).filter(
  ([name]) => name.startsWith('@payloadcms/'),
)

const provenance = JSON.parse(readRepoSource('src/types/payload/provenance.json')) as {
  commit: string
  payload?: string
}

describe('the @payloadcms packages pinned to SahajCloud', () => {
  // Zero would pass every case below on nothing.
  it('finds the packages it holds', () => {
    expect(pinned.length).toBeGreaterThan(0)
  })

  it.each(pinned)('pins %s to one exact version', (_name, range) => {
    expect(range).toMatch(/^\d+\.\d+\.\d+$/)
  })

  it('holds every one of them at the same version', () => {
    expect([...new Set(pinned.map(([, range]) => range))]).toHaveLength(1)
  })

  // The half #624 left unguarded: three pins can be exact, equal, and several minors behind the
  // producer with nothing red. `provenance.json` carries the producer's own version, so the
  // comparison needs no network.
  it("holds them at SahajCloud's own payload version", () => {
    expect(
      provenance.payload,
      'provenance.json records no payload version. `pnpm types:cms` writes one.',
    ).toBeTruthy()

    for (const [name, range] of pinned) {
      expect(
        range,
        `${name} is pinned to ${range}, and SahajCloud ran payload@${provenance.payload} at ${provenance.commit}`,
      ).toBe(provenance.payload)
    }
  })

  // `.npmrc` sets `engine-strict`, so the install refuses a release this declaration ADMITS and
  // the tree refuses — but only once the pin names one. A declaration that merely admits such a
  // release installs green, which is the state #624 found by hand and `scripts/ci-workflows.test.ts`
  // leaves to the install. `payload` is the one package in the family declaring `engines`, and the
  // lockfile records it verbatim, so the copy is held here with no network.
  it("declares an engines.node inside payload's own range", () => {
    const [version] = pinned.map(([, range]) => range)

    const block = readRepoSource('pnpm-lock.yaml').split(
      new RegExp(`^  payload@${version.replace(/\./g, '\\.')}:$`, 'm'),
    )[1]

    expect(block, `pnpm-lock.yaml records no payload@${version}`).toBeTruthy()

    // A later package's `engines` would answer for payload's, so the read stops at the next key.
    const [, producer] = /^ {4}engines: \{node: ([^}]+)\}$/m.exec(block.split(/^ {2}\S/m)[0]) ?? []

    expect(producer, `payload@${version} records no engines.node`).toBeTruthy()

    expect(
      subset(manifest.engines.node, producer),
      `engines.node ${manifest.engines.node} admits a release payload@${version} (${producer}) refuses`,
    ).toBe(true)
  })

  // Equal declarations are the cause; one resolved copy is the property worth having, since
  // `live-preview-react` depends on `live-preview` at exactly its own version.
  it('resolves one @payloadcms/live-preview in the lockfile', () => {
    const resolved = [
      ...readRepoSource('pnpm-lock.yaml').matchAll(/'@payloadcms\/live-preview@([^'(]+)/g),
    ].map(([, version]) => version)

    expect(resolved.length).toBeGreaterThan(0)

    expect([...new Set(resolved)]).toHaveLength(1)
  })
})
