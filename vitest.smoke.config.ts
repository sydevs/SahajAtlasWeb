import { defineConfig } from 'vitest/config'

import { SETTLE_ROUNDS, SETTLE_WAIT_MS } from './tests/smoke/_helpers/preview'

// Smoke specs run against a deployed preview
// (PREVIEW_URL). They do not run against the local build. They use fetch
// calls, not a browser. This config is separate, so the fast local unit
// lane never runs these specs.
export default defineConfig({
  test: {
    include: ['tests/smoke/**/*.smoke.test.ts'],
    environment: 'node',
    // Derived, not a figure beside the budget: under the product a path 5xx-ing past the
    // budget times the spec out rather than naming the status it got. The 30s is what the
    // reads themselves had before any settling. A spec can spend the budget at most once,
    // because `settling()` is wall clock for the whole file.
    testTimeout: SETTLE_ROUNDS * SETTLE_WAIT_MS + 30_000,
    hookTimeout: 30_000,
    // These specs send network requests to a real edge deployment. Give
    // them extra time. Retry a failed request instead of failing the
    // job. The retry is the outer net for a failure the settle budget does
    // not model; it buys no settling time of its own.
    retry: 2,
    bail: 0,
  },
})
