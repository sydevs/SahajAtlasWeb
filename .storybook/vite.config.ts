import type { Plugin } from 'vite'

import { fileURLToPath } from 'url'

import { defineConfig } from 'vite'

import circleFlags from '../scripts/circle-flags.mjs'
import { CHALLENGE_PAGE, CHALLENGE_PATH } from '../src/mocks/challenge-page'

// Storybook's own Vite config, named in `main.ts`. Without it Storybook would load the root
// `vite.config.ts`, whose multi-entry `rollupOptions.input` and css-injected-by-js plugin would
// break the library build. Tailwind still loads by itself from the root `postcss.config.js`.
const srcDir = fileURLToPath(new URL('../src', import.meta.url))

/**
 * The Turnstile challenge, served at the path the app frames it on. A frame is a navigation, which
 * `backend.ts`'s `fetch` cannot answer, and without a challenge the interface's probe fails the
 * widget. Answered by the dev server, and emitted as `.html` for the static build, which Workers
 * serve at the bare path.
 */
function challengePage(): Plugin {
  return {
    name: 'sy-storybook-challenge',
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
  // Storybook's own origin stands in for SahajCloud's: `backend.ts` answers every read sent
  // there, and the plugin above serves the challenge frame. Read at runtime, so the static build
  // works wherever it is deployed.
  define: { 'import.meta.env.VITE_SAHAJCLOUD_URL': 'globalThis.location.origin' },
  // Kept apart from `pnpm dev`'s optimizer cache: two servers with different `configHash`es
  // rewriting one `node_modules/.vite` mix react chunks from two passes in the browser.
  cacheDir: 'node_modules/.vite-storybook',
  // The app's deploy directory, with its `_headers` and `robots.txt`, stays out of the library's
  // build: `staticDirs` in `main.ts` names what this site serves.
  publicDir: false,
  resolve: {
    alias: [{ find: /^@\//, replacement: `${srcDir}/` }],
  },
})
