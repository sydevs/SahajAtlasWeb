import { describe, expect, test } from 'vitest'

import { fetchPreviewSettled, skipWithoutPreview } from './_helpers/preview'

// Smoke test: does Cloudflare actually apply the caching rules on the unhashed entry
// files? (#148)
//
// This is a deploy-time fact, and the unit lane cannot reach it in two ways.
// `public/_headers` is an inert text file in the repo until the platform reads it out
// of the build output — Workers static assets on the preview and, since #283, on
// `sahajatlas.com` too. The thing under test is platform behavior, not code this repo
// wrote.
//
// This is also a regression test. The defect it guards against shipped invisibly.
// `_headers` carried a comment saying `embed.js` "must stay revalidated", but nothing
// enforced it, so the platform default applied. That default differed by host while Pages
// served both: `sahajatlas.com` served `max-age=14400`, `*.pages.dev` served `max-age=0`.
// Every check anyone ran used the second host, so a four-hour staleness window on the
// production domain went unnoticed. A comment stating an intention is not a mechanism.
// This test is the mechanism.
//
// Four hours matters because these files are unhashed and mutable, and they import
// content-hashed chunks by name. A browser holding a stale copy requests chunk names
// the deploy no longer serves. `docs/embedding.md` states the result plainly: those
// 404 errors kill the widget with no fallback.

/**
 * The unhashed files at the dist root, each with the type it must serve as. Hosts hardcode the
 * first script, and each names the next.
 *
 * `/release-assets.json` is here because it is the same rule for a second reason: it names the
 * `/assets/*` files this version serves, and the NEXT build reads it off the deploy to decide
 * what to carry forward (`scripts/carry-release-assets.mjs`), so a stale copy would make a
 * release carry the wrong set. Its own `public/_headers` pairing is pinned before a deploy in
 * `scripts/carry-release-assets.test.ts`.
 */
const ENTRY_FILES: [string, RegExp][] = [
  ['/auto.js', /javascript|ecmascript/i],
  ['/loader.js', /javascript|ecmascript/i],
  ['/embed.js', /javascript|ecmascript/i],
  ['/release-assets.json', /application\/json/i],
]

/** Seconds a cached copy may be reused without asking. Anything above this is the #148 defect. */
const MAX_FRESHNESS_SECONDS = 60

describe('entry-file caching', () => {
  test.skipIf(skipWithoutPreview).each(ENTRY_FILES)(
    '%s revalidates rather than going stale',
    async (path, type) => {
      const res = await fetchPreviewSettled(path)

      // Checks content type, not status. The SPA fallback answers `/* /index.html 200`, so
      // a file missing from the build also answers 200 as the SPA shell. Every header
      // assertion below would then describe an HTML page instead. This is the lane's
      // second invariant.
      expect(res.headers.get('content-type')).toMatch(type)

      const cacheControl = res.headers.get('cache-control') ?? ''

      expect(cacheControl).toBeTruthy()

      // This checks the number, not the exact header string. What matters is that a
      // browser cannot reuse a copy for long without asking. A future rule might
      // reasonably add `no-cache` or `s-maxage`. Parsing the value keeps this test
      // honest about the property, instead of the exact spelling.
      const maxAge = /max-age=(\d+)/i.exec(cacheControl)

      expect(maxAge, `no max-age in "${cacheControl}"`).not.toBeNull()
      expect(Number(maxAge?.[1])).toBeLessThanOrEqual(MAX_FRESHNESS_SECONDS)

      // These files must never carry this rule. If one ever inherited the
      // `/assets/*` immutable cache, a host's browser would hold it for a year.
      expect(cacheControl).not.toMatch(/immutable/i)
    },
  )

  test.skipIf(skipWithoutPreview).each(ENTRY_FILES)(
    '%s is readable cross-origin',
    async (path, type) => {
      const res = await fetchPreviewSettled(path)

      // The lane's second invariant, as the sibling case above states it: the site-wide rule
      // carries this header on an error page and on the SPA shell too, so without the type
      // this case passes for a file the deploy cannot serve at all.
      expect(res.headers.get('content-type')).toMatch(type)

      // A `type="module"` script fetches in CORS mode, so this header is a rendering
      // requirement, not a nicety. The font makes the same argument (#91).
      //
      // This observes the symptom on one URL. What forbids the `*, *` collision across the
      // whole file is `scripts/deploy-headers.test.ts`, before a deploy.
      expect(res.headers.get('access-control-allow-origin')).toBe('*')
    },
  )

  // The platform applies every matching rule, and joins repeated header values with a comma, so a
  // new rule can silently collide with an existing one. This asserts the live result, the
  // way `robots.smoke.test.ts` asserts the CORS half; `scripts/deploy-headers.test.ts` is
  // what rules the collision out in the first place.
  test.skipIf(skipWithoutPreview).each(ENTRY_FILES)(
    '%s still carries the site-wide noindex header',
    async (path, type) => {
      const res = await fetchPreviewSettled(path)

      // The lane's second invariant, as both cases above state it: `x-robots-tag` comes from
      // the site-wide rule and the collision check is a negative, so without the type this
      // case passes for an entry file the deploy cannot serve at all.
      expect(res.headers.get('content-type')).toMatch(type)

      expect(res.headers.get('x-robots-tag')).toMatch(/noindex/i)
      expect(res.headers.get('cache-control')).not.toMatch(/,\s*public.*,\s*public/i)
    },
  )

  // #91's actual subject is the self-hosted Raleway woff2, which ships under `/assets/`.
  // That rule carried CORS explicitly until #279 lifted the header to `/*`, and until this
  // spec no check ever read CORS on a hashed asset — the specs above read the two entry
  // files only. A font is served by this same rule, so one asset here covers it.
  //
  // The path is discovered from the deploy rather than written down: an asset name is
  // content-hashed, so a literal would be stale on the next build.
  test.skipIf(skipWithoutPreview)('hashed assets are readable cross-origin', async () => {
    const html = await (await fetchPreviewSettled('/')).text()
    const asset = /["'(](\/assets\/[^"')]+)/.exec(html)?.[1]

    // No match would make the assertion below pass against nothing.
    expect(asset, 'no /assets/ reference in the deployed index.html').toBeTruthy()

    const res = await fetchPreviewSettled(asset as string)

    expect(res.status, `${asset} did not serve`).toBe(200)
    expect(res.headers.get('access-control-allow-origin')).toBe('*')
  })
})
