import { defineConfig } from 'vitest/config'
import tsconfigPaths from 'vite-tsconfig-paths'

// The fast local unit lane; the lanes and their conventions are in `docs/testing.md`.
// `tsconfigPaths` resolves the `@/…` alias the way Vite does, so specs and the modules they import
// can use it; the smoke lane keeps its own config and this one excludes it, so `pnpm test:run`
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
    // Vitest's 5-second default flaked for specs that walk the whole tree (`href.test.ts` parses
    // the AST of every `src/**/*.tsx`) and for jsdom specs mounting a Radix dialog: 5 to 7 seconds
    // under parallel load, so a slower CI runner needs more room. No spec here waits on a network
    // call or a timer it did not queue, so this catches no hang — only slowness (`docs/testing.md`).
    testTimeout: 20_000,
    // Collected only by `pnpm test:coverage`, which CI's gate job runs as the unit lane itself.
    coverage: {
      provider: 'v8',
      // Named outright, so a source file no spec loads still counts as uncovered. Left to its
      // default, the report holds only the files a spec happened to import, which flatters it.
      include: ['src/**/*.{ts,tsx}'],
      // What never ships: generated types, stories and their harness, mocks, and test support.
      // Vitest drops the spec files itself; they are named so the list reads whole.
      // ⚠ A synced copy that ships still counts — Prettier and ESLint exclude
      // `src/config/live-preview/translation-preview.ts`, but measuring writes nothing.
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
