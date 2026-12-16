import { describe, expect, test } from 'vitest'

import { fetchPreviewSettled, skipWithoutPreview } from './_helpers/preview'

// Does the published preview serve the SPA shell for a deep link that is not the root? This spec
// guards the fix from PR #3: the standalone build uses BrowserRouter, so a direct GET /search
// only returns the app if the deploy has a fallback — `assets.not_found_handling` on the Worker,
// where `public/_redirects`'s `/* /index.html 200` was it on Pages until #283 deleted both.

describe('SPA deep-link fallback', () => {
  test.skipIf(skipWithoutPreview)('serves the SPA shell at a deep link (/search)', async () => {
    const res = await fetchPreviewSettled('/search')

    expect(res.status).toBe(200)

    const html = await res.text()

    // Same shell as the root page. The fallback rewrote /search to index.html.
    expect(html).toContain('id="syatlas"')
  })
})
