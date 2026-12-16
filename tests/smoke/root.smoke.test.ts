import { describe, expect, test } from 'vitest'

import { fetchPreviewSettled, skipWithoutPreview } from './_helpers/preview'

// Does the published preview actually serve the app? The minimal "is the deploy alive" check: it
// fetches the root page and asserts the SPA shell comes back, catching a broken build, a missing
// SPA fallback, or a dead deploy.

describe('root page', () => {
  test.skipIf(skipWithoutPreview)('serves the SPA shell at /', async () => {
    const res = await fetchPreviewSettled('/')

    expect(res.status).toBe(200)

    const html = await res.text()

    // The standalone build mounts into `<div id="syatlas">` and puts the scope class on `<html>`
    // (see index.html): two structural markers, deliberately not the page title. This spec pinned
    // the brand name in `<title>` until a de-branding change (#156) failed a check meant only to
    // prove "this is our shell, not an error page" — an anchor that breaks on success.
    expect(html).toContain('id="syatlas"')
    expect(html).toContain('sy-atlas')
    expect(html).toMatch(/<title>[^<]+<\/title>/i)
  })
})
