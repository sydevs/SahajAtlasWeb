import { defineConfig } from 'vitest/config'
import tsconfigPaths from 'vite-tsconfig-paths'

// This is the fast local unit lane. Specs sit next to the code they test
// (`src/**/*.test.ts(x)`), and use no heavy dependencies. This lane runs
// in node only. Component specs check SSR markup with
// `renderToStaticMarkup` instead of booting jsdom. WeMeditateWeb uses the
// same pattern. See `docs/testing.md`.
//
// `tsconfigPaths` resolves the `@/…` alias the same way Vite does, so
// specs and the modules they import can use it. Smoke specs hit a
// deployed preview over the network, and live in their own config
// (vitest.smoke.config.ts). This config excludes them, so `pnpm test:run`
// never touches the network.
export default defineConfig({
  plugins: [tsconfigPaths()],
  test: {
    globals: true,
    environment: 'node',
    include: ['**/*.{test,spec}.{ts,tsx}'],
    // Co-located specs live under src/. Smoke specs hit the network and
    // run through their own config, and the browser lane's are Playwright's
    // (`playwright.config.ts`). This lane excludes both, and build output.
    // `.claude/worktrees` holds gitignored git worktrees,
    // each a full checkout with its own node_modules. Never scan that
    // folder — it would run duplicate or foreign specs.
    // One line: `scripts/select-unit-specs.test.ts` reads this array back as JSON.
    // prettier-ignore
    exclude: ['node_modules', 'dist', 'build', '.ladle', 'tests/smoke/**', 'tests/browser/**', '.claude/worktrees/**'],
    // This raises the timeout from vitest's 5-second default. Specs that
    // walk the whole tree, such as `href.test.ts` (the TypeScript AST of
    // every `src/**/*.tsx` file), and jsdom specs that mount a Radix
    // dialog flaked in the full run but passed alone, finishing in 5 to 7
    // seconds under parallel load on a fast laptop, so a slower CI runner
    // needs more room.
    //
    // No spec here waits on a network call, or on a timer it did not
    // queue itself, so this timeout never catches a hang. It only caps how slow a genuinely slow spec
    // may run while the pool is busy. Keep the lane fast by not adding
    // slow specs — `docs/testing.md` budgets what one edit pays, and a
    // spec the whole tree is related to is paid on every one of them.
    // This ceiling exists so a slow spec fails for a real reason.
    testTimeout: 20_000,
    // Collected only by `pnpm test:coverage`, which CI's gate job runs as the unit lane itself.
    coverage: {
      provider: 'v8',
      // Named outright, so a source file no spec loads still counts as uncovered. Left to its
      // default, the report holds only the files a spec happened to import, which flatters it.
      include: ['src/**/*.{ts,tsx}'],
      // What never ships: generated types, stories and their harness, mocks, and test support.
      // Vitest drops the spec files itself, and they are named so the list reads whole.
      // ⚠ A synced copy that ships still counts. Prettier and ESLint exclude
      // `src/config/live-preview/translation-preview.ts` to stay off a producer's exact bytes;
      // measuring writes nothing, and the floor guards shipped code.
      exclude: [
        'src/types/payload/**',
        'src/**/*.d.ts',
        'src/**/*.{test,spec}.{ts,tsx}',
        'src/**/*.stories.tsx',
        'src/components/ladle/**',
        'src/views/story-harness.tsx',
        'src/mocks/**',
        'src/test-support/**',
      ],
      // The terminal headline, and the file `ci.yml` turns into the job summary.
      reporter: ['text-summary', 'json-summary'],
      // A floor that only rises: each sits a point under the whole figure below a measured run
      // (82.98 / 77.30 / 77.96 / 84.45, 2026-12-04). The point of headroom is for the specs that
      // read the real clock: the floor catches a slide, not a figure that moves with the date.
      // Raise it in the pull request that lifts a figure; never lower it to pass one.
      thresholds: { statements: 81, branches: 76, functions: 76, lines: 83 },
    },
  },
})
