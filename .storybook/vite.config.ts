import type { Plugin } from 'vite'

import { existsSync, readdirSync, readFileSync } from 'fs'
import { basename, dirname, join } from 'path'
import { fileURLToPath } from 'url'

import { defineConfig } from 'vite'

import circleFlags from '../scripts/circle-flags.mjs'
import { CHALLENGE_PAGE, CHALLENGE_PATH } from '../src/mocks/challenge-page'

import { type DeclaredProps, declaredProps, parseSource } from './prop-table'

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

const PROP_CONTROLS = 'virtual:sy-prop-controls'

/**
 * What `prop-controls.ts` needs to know about each component, since Storybook reads prop types on
 * the server and the browser cannot ask: its starting values, and whether it declares `icon` and
 * an optional `onClose`. Read from every `<Name>.tsx` in a folder that holds stories, and keyed
 * by that path, which `prop-controls.ts` builds from a story's `parameters.fileName` and its
 * component's name.
 */
function propControls(): Plugin {
  const shared = join(srcDir, 'components/atoms/props.ts')
  const parse = (file: string) => parseSource(file, readFileSync(file, 'utf8'))

  return {
    name: 'sy-storybook-prop-controls',
    resolveId: (id) => (id === PROP_CONTROLS ? `\0${PROP_CONTROLS}` : undefined),
    load(id) {
      if (id !== `\0${PROP_CONTROLS}`) return

      const table: Record<string, DeclaredProps> = {}

      this.addWatchFile(shared)

      const paths = readdirSync(srcDir, { recursive: true, encoding: 'utf8' })
      const storied = new Set(
        paths.filter((path) => path.endsWith('.stories.tsx')).map((path) => dirname(path)),
      )

      for (const path of paths) {
        if (!storied.has(dirname(path)) || !/^[A-Z]\w*\.tsx$/.test(basename(path))) continue

        const file = join(srcDir, path)
        const text = readFileSync(file, 'utf8')
        // A props type may be built from one declared in a file beside the component.
        const beside = [...text.matchAll(/from '\.\/([\w.-]+)'/g)]
          .flatMap(([, name]) => [`${name}.ts`, `${name}.tsx`])
          .map((name) => join(dirname(file), name))
          .filter((sibling) => existsSync(sibling))

        for (const watched of [file, ...beside]) this.addWatchFile(watched)
        table[`./src/${path.replace(/\.tsx$/, '')}`] = declaredProps(
          basename(path, '.tsx'),
          parseSource(file, text),
          parse(shared),
          beside.map(parse),
        )
      }

      return `export default ${JSON.stringify(table)}`
    },
  }
}

export default defineConfig({
  plugins: [circleFlags(), challengePage(), propControls()],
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
