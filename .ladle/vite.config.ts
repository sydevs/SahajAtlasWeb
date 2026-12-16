import type { Plugin } from 'vite'

import { fileURLToPath } from 'url'

import { defineConfig } from 'vite'

import circleFlags from '../scripts/circle-flags.mjs'
import { CHALLENGE_PAGE, CHALLENGE_PATH } from '../src/mocks/challenge-page'

// Ladle sets Vite's `root` to its own app directory, so vite-tsconfig-paths cannot find our
// tsconfig.json and the app's usual `@/*` alias does not work here — this file resolves `@/` to
// the repo's `src/` directly. Ladle merges this alias array with its own msw and axe-core aliases,
// so both sets survive. Tailwind still loads by itself from the root `postcss.config.js`.
const srcDir = fileURLToPath(new URL('../src', import.meta.url))

// `react-map-gl/mapbox` is Ladle's own wrapper, which never reuses a map (its docblock says why),
// and `ladle:react-map-gl` is the package's own ESM entry, for the wrapper alone to import.
const reactMapGl = fileURLToPath(new URL('./react-map-gl.tsx', import.meta.url))
const reactMapGlEntry = fileURLToPath(
  new URL('../node_modules/react-map-gl/dist/mapbox.js', import.meta.url),
)

/**
 * The Turnstile challenge, served at the path the app frames it on. A frame is a navigation, which
 * `backend.ts`'s `fetch` cannot answer, and without a challenge the interface's probe fails the
 * widget. Answered by the dev server, and emitted as `.html` for the static build, which Workers
 * serve at the bare path.
 */
function challengePage(): Plugin {
  return {
    name: 'sy-ladle-challenge',
    configureServer(server) {
      server.middlewares.use(CHALLENGE_PATH, (_req, res) => {
        res.statusCode = 200
        res.setHeader('Content-Type', 'text/html')
        res.end(CHALLENGE_PAGE)
      })
    },
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: `${CHALLENGE_PATH.slice(1)}.html`,
        source: CHALLENGE_PAGE,
      })
    },
  }
}

export default defineConfig({
  plugins: [circleFlags(), challengePage()],
  // Ladle's own origin stands in for SahajCloud's: `backend.ts` answers every read sent there,
  // and the plugin above serves the challenge frame. Read at runtime, so the static build works
  // wherever it is deployed.
  define: { 'import.meta.env.VITE_SAHAJCLOUD_URL': 'globalThis.location.origin' },
  // Ladle force-includes react, react-dom and its own dependencies in optimizeDeps, so its
  // `configHash` differs from `pnpm dev`'s. Under rolldown-vite whichever server boots second
  // re-optimizes and rewrites the shared `node_modules/.vite` cache, and the browser then mixes
  // react chunks from two passes ("require_react is not a function"). This keeps them apart.
  cacheDir: 'node_modules/.vite-ladle',
  // Vite serves optimized dependencies as `immutable, max-age=1yr` under a `?v=` hash taken from
  // the config and the lockfile, not from the file content, so the same URL can serve different
  // bytes after a re-optimization. A browser that cached a bad chunk pins it forever, and no
  // server-side fix evicts it. `no-cache` still allows a 304, so the cost is one conditional GET.
  server: { headers: { 'Cache-Control': 'no-cache' } },
  resolve: {
    alias: [
      { find: /^@\//, replacement: `${srcDir}/` },
      { find: /^react-map-gl\/mapbox$/, replacement: reactMapGl },
      { find: /^ladle:react-map-gl$/, replacement: reactMapGlEntry },
    ],
  },
})
