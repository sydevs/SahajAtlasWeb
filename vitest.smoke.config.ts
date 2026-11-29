import { defineConfig } from 'vitest/config'

// Smoke specs run against a deployed preview
// (PREVIEW_URL). They do not run against the local build. They use fetch
// calls, not a browser. This config is separate, so the fast local unit
// lane never runs these specs.
export default defineConfig({
  test: {
    include: ['tests/smoke/**/*.smoke.test.ts'],
    environment: 'node',
    // Must clear `SETTLE_ROUNDS` x `SETTLE_WAIT_MS` (`tests/smoke/_helpers/preview.ts`).
    // Under that product, a path 5xx-ing past the budget times the spec out rather than
    // naming the status it got. It costs no failure speed either way, because a non-5xx
    // answer still fails on the first read.
    testTimeout: 90_000,
    hookTimeout: 30_000,
    // These specs send network requests to a real edge deployment. Give
    // them extra time. Retry a failed request instead of failing the
    // job. The retry is the outer net for a failure the settle budget does
    // not model. It cannot buy the settling time itself, because each retry
    // reads from scratch and races the same window again.
    retry: 2,
    bail: 0,
  },
})
