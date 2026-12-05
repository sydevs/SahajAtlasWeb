import { describe, expect, it } from 'vitest'

import { readRepoSource } from '@/test-support/repo-source'

/**
 * These three take their semantics from SahajCloud rather than from a standard: live-preview
 * merges a message the CMS mints, and the SDK types every fetcher against it. Each is therefore
 * pinned exact to SahajCloud's own `payload` version (`docs/rules/data-layer.md`), and a range on
 * any of them is precisely what lets a fresh resolve carry it past the producer — how
 * `@payloadcms/sdk` reached a minor ahead of the CMS here (#624), and in sydevs/WeMeditateWeb#223
 * before that.
 *
 * ⚠ The version itself is not asserted. It tracks another repository's `main`, which no offline
 * spec can read, and the contract sync owns that side. This holds the shape, which is what rotted
 * both times.
 */
const PINNED_TO_SAHAJCLOUD = [
  '@payloadcms/live-preview',
  '@payloadcms/live-preview-react',
  '@payloadcms/sdk',
]

describe('the @payloadcms packages pinned to SahajCloud', () => {
  const { dependencies } = JSON.parse(readRepoSource('package.json')) as {
    dependencies: Record<string, string>
  }

  it.each(PINNED_TO_SAHAJCLOUD)('pins %s to one exact version', (name) => {
    expect(dependencies[name], `${name} is not a dependency`).toBeTruthy()

    expect(dependencies[name]).toMatch(/^\d+\.\d+\.\d+$/)
  })

  // `live-preview-react` depends on exactly `live-preview` at its own version, so a split pins
  // two copies of the merge logic into the lockfile and the bundle loads whichever it resolves.
  it('holds every one of them at the same version', () => {
    const versions = new Set(PINNED_TO_SAHAJCLOUD.map((name) => dependencies[name]))

    expect([...versions]).toHaveLength(1)
  })
})
