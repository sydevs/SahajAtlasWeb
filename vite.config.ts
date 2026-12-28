import type { Connect, Plugin, PluginOption } from 'vite'

import { readdir, rm } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import process from 'node:process'
import { resolve } from 'path'

import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tsconfigPaths from 'vite-tsconfig-paths'
import cssInjectedByJsPlugin from 'vite-plugin-css-injected-by-js'
import { sentryVitePlugin } from '@sentry/vite-plugin'

import circleFlags from './scripts/circle-flags.mjs'
import flattenEntryImports from './scripts/flatten-entry-imports.mjs'
import bundleTranslationDefaults from './scripts/bundle-translation-defaults.mjs'
import { GEO_PATH, approxLocation, geoModule } from './worker/geo.mjs'

/**
 * Where the emitted CSS goes instead of `document.head` (#236): a document stylesheet cannot
 * reach into the widget's shadow root, so `src/styles/sheet.ts` adopts each chunk off `globalThis`.
 * ⚠ **This body is STRINGIFIED into the bundle**, so it imports nothing and stays ES5-plain; the
 * key and sink shape are duplicated from that file, and `src/styles/sheet.test.ts` pins both.
 */
const styleSink = (
  cssCode: string,
  options: { attributes?: Record<string, string | (() => string)> },
) => {
  const scope = globalThis as unknown as Record<string, unknown>
  const sink = (scope.__syAtlasCss ||= { chunks: [], listeners: [] }) as {
    chunks: { id: string | null; css: string }[]
    listeners: (() => void)[]
  }

  const attributes = options && options.attributes
  // Vite sets `data-vite-dev-id` only under `pnpm dev`. Keying on it makes an HMR edit replace
  // a chunk instead of stacking a second copy behind it.
  const id = (attributes && (attributes['data-vite-dev-id'] as string)) || null
  const existing = id ? sink.chunks.find((chunk) => chunk.id === id) : undefined

  if (existing) {
    existing.css = cssCode
  } else {
    sink.chunks.push({ id: id, css: cssCode })
  }

  for (const listener of sink.listeners) listener()
}

/**
 * Does this command upload source maps to Sentry? (#130) The token gates `build.sourcemap` as
 * well as the plugin, so only the build about to upload and then delete them ever writes them.
 * `command === 'build'` keeps the half-config throw below off `vite dev` and `vite preview`,
 * which Vite evaluates this module for too — an ambient token once blocked the dev server.
 */
const uploadsSourcemaps = (command: 'build' | 'serve') =>
  command === 'build' && Boolean(process.env.SENTRY_AUTH_TOKEN)

/** Uploads the maps to Sentry, then deletes them. They must never reach `dist/`. */
function sentrySourcemapUpload(command: 'build' | 'serve'): PluginOption {
  if (!uploadsSourcemaps(command)) return []

  const org = process.env.SENTRY_ORG
  const project = process.env.SENTRY_PROJECT

  // This fails on a half-configured build — token set, org missing, plugin skipped — rather than
  // uploading nowhere. That silent version is the exact failure issue #130 exists to end: the
  // deploy goes green, and every frame stays minified.
  if (!org || !project) {
    throw new Error(
      'SENTRY_AUTH_TOKEN is set but SENTRY_ORG and/or SENTRY_PROJECT are not. ' +
        'Set all three to upload source maps, or none to build without them.',
    )
  }

  // `telemetry: false` reaches only the plugin's own client. The `sentry`
  // CLI it runs in-process reports every command to Sentry's telemetry
  // project — upload directory and git SHA included — unless this is set.
  // No plugin option reaches it, and the CLI reads `process.env` per call.
  process.env.SENTRY_CLI_NO_TELEMETRY = '1'

  // Debug-ID upload also injects `window._sentryDebugIds` and `window._sentryDebugIdIdentifier`
  // onto the host page, at module evaluation; no option keeps the upload and drops the injection.
  // Accepted: the first only adds entries keyed by stack string, and nothing reads the second at
  // runtime — unlike `SENTRY_RELEASE`, which a host's own Sentry reads by default.
  return sentryVitePlugin({
    org,
    project,
    authToken: process.env.SENTRY_AUTH_TOKEN,
    // The plugin's own `telemetry` defaults to true, posting build data to Sentry from inside
    // the deploy's critical path.
    telemetry: false,
    // All four stay false, not only `create`: `createRelease()` runs four actions with their own
    // defaults, and setting two still ran `sentry-cli releases finalize <sha>`, needing a scope
    // this upload-only token lacks. `inject` would write `window.SENTRY_RELEASE` onto the host
    // page — the mirror hazard #108 refused (`src/lib/report.ts`); maps match by debug ID.
    release: { inject: false, create: false, finalize: false, setCommits: false },
    sourcemaps: {
      // Resolved against this file, not the current directory, so deletion never depends on where
      // the build ran; `**` matches zero segments, covering the root `embed.js.map` too. The
      // plugin globs this absolute path with no `cwd`, so a checkout path holding `(`, `[`, `{`,
      // `!`, `+` or `@` matches nothing — left unescaped, since `pnpm assert:maps` reds that build.
      filesToDeleteAfterUpload: [`${resolve(import.meta.dirname, 'dist')}/**/*.map`],
    },
    // Left at its default the plugin throws on a failed upload, which would put every deploy
    // behind Sentry's ingest. Supplying a handler also downgrades a failed `deleteArtifacts()`
    // from "fail the build" to "log and exit 0, maps still on disk" — the one path by which a map
    // could reach `dist/`, and the real reason `pnpm assert:maps` exists.
    errorHandler: (error) => {
      console.error(
        `\n✗ sentry: source-map upload failed — this build ships WITHOUT maps, so its stack\n` +
          `  frames will not symbolicate. The deploy proceeds unless the maps were also left\n` +
          `  behind, which \`pnpm assert:maps\` catches.\n  ${error.message}\n`,
      )
    },
  }) as PluginOption
}

/**
 * Keeps Finder's `.DS_Store` file out of `dist/`. Vite copies `publicDir` wholesale, with no
 * ignore option, so a file a macOS developer created in `public/` lands in the output. The
 * Cloudflare deploy builds from a git clone, where a gitignored file cannot exist; this covers
 * the local build and any manual-upload path instead.
 */
function stripDsStore(): Plugin {
  let outDir = ''

  return {
    name: 'sy-strip-ds-store',
    apply: 'build',
    configResolved(config) {
      // This path resolves against the config root, not the current
      // directory. Vite keeps `build.outDir` relative to `root`, so
      // resolving it here makes this step independent of where the
      // build was invoked from.
      outDir = resolve(config.root, config.build.outDir)
    },
    async closeBundle() {
      // A sub-build with `write: false` emits nothing. An unguarded
      // `readdir` call would then reject, and fail a build this plugin
      // has no business failing.
      if (!existsSync(outDir)) return

      const entries = await readdir(outDir, { recursive: true, withFileTypes: true })

      await Promise.all(
        entries
          // `isFile()` matters: without `recursive`, `rm` throws `EISDIR` on a directory sharing
          // the name, and `force` only swallows `ENOENT`, so the rejection would escape
          // `Promise.all` and fail a build this plugin has no business failing.
          .filter((entry) => entry.isFile() && entry.name === '.DS_Store')
          .map((entry) => rm(resolve(entry.parentPath, entry.name), { force: true })),
      )
    },
  }
}

/**
 * The dev and preview servers' stand-in for the app Worker's one route: `/geo.js` answers Prague,
 * so `pnpm dev` shows the nearby suggestion as production would. `ATLAS_DEV_GEO=off` answers no
 * location instead.
 */
function devApproxLocation(): Plugin {
  const prague = { country: 'CZ', city: 'Prague', latitude: '50.0880', longitude: '14.4208' }
  const serve = (server: { middlewares: Connect.Server }) => {
    server.middlewares.use(GEO_PATH, (_req, res) => {
      res.setHeader('content-type', 'text/javascript')
      res.setHeader('cache-control', 'no-store')
      res.end(geoModule(process.env.ATLAS_DEV_GEO === 'off' ? null : approxLocation(prague)))
    })
  }

  return { name: 'sy-dev-approx-location', configureServer: serve, configurePreviewServer: serve }
}

/** The build entries emitted under a fixed name, by `rolldownOptions.input` key. */
const STABLE_ENTRY_FILES = new Map([
  ['bridge', 'auto.js'],
  ['loader', 'loader.js'],
  ['widget', 'embed.js'],
])

// https://vitejs.dev/config/
export default defineConfig(({ command }) => ({
  // Port 5174, not Vite's default 5173. WeMeditateWeb's dev server owns
  // port 5173, and the two servers run side by side when work touches
  // the `/map` embed. SahajCloud already assumes this port — see
  // `SAHAJATLAS_URL` in its `.env.example`.
  server: { port: 5174, strictPort: true },
  preview: { port: 5174 },
  plugins: [
    // shortcut: vite is pinned to 8.4.3, lift it when this plugin ships a release that builds
    // under 8.4.4+. From 8.4.4 it reads a production build as dev mode and emits no injected
    // stylesheet, which `pnpm build`'s assert:css step catches. Its peer range is `>8.0.0-0`,
    // so a resolve takes the broken pair without a warning.
    cssInjectedByJsPlugin({
      injectCodeFunction: styleSink,
      relativeCSSInjection: true,
      dev: { enableDev: true },
    }),
    react(),
    tsconfigPaths(),
    // `loader` is the input key below, emitted as `loader.js` — the entry `auto.js` starts on
    // every page, and so the only one whose eager import graph is worth flattening. `widget`
    // (`embed.js`) is no longer fetched directly: the loader imports it dynamically once the
    // element nears the viewport, so the browser discovers its graph from that import.
    flattenEntryImports('loader'),
    bundleTranslationDefaults(
      resolve(import.meta.dirname, 'src/config/translations/schema.json'),
    ) as PluginOption,
    stripDsStore(),
    devApproxLocation(),
    circleFlags(),
    // Position in this array does not set the order — `sentryVitePlugin` returns an `enforce: 'pre'`
    // plugin Vite hoists above every plugin here. What makes that safe is the phase: it uploads and
    // deletes in `writeBundle`, after Rollup has written every file. (`flattenEntryImports` only
    // appends to the tail of `embed.js`, in `generateBundle`, which shifts no mappings before it.)
    sentrySourcemapUpload(command),
  ],
  // `build.target` deliberately stays at the Vite 8 default: Baseline
  // Widely Available 2026-01-01 (Chrome/Edge 111, Firefox 114, Safari
  // 16.4). See #45. The map already needs modern browsers, so this
  // config accepts that floor, instead of pinning an older one.
  build: {
    // `'hidden'`, not `true`: Vite writes the maps for the upload but adds no
    // `//# sourceMappingURL=` comment, so nothing advertises them during the seconds they exist
    // on disk, and deletion leaves no comment pointing at a dangling 404.
    sourcemap: uploadsSourcemaps(command) ? 'hidden' : false,
    cssCodeSplit: true,
    rolldownOptions: {
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        // `auto.js`, the one script a host installs. It must parse as a
        // classic script, because Wix writes its tag with no `type`, so
        // it only starts `loader.js` (`src/loader/bridge.ts`).
        bridge: './src/loader/bridge.ts',
        loader: './src/loader/index.ts',
        // Nobody loads `embed.js` directly any more — the loader imports
        // it dynamically. It stays an explicit entry so it keeps a
        // stable, unhashed filename. `pnpm size` measures it as its own
        // graph, and the smoke lane fetches it by name.
        widget: './src/Widget.tsx',
      },
      output: {
        // All three stay unhashed, at the dist root. `auto.js` is the
        // URL hosts hardcode, and `loader.js` and `embed.js` are the
        // names the file before each one asks for.
        entryFileNames: (assetInfo) =>
          STABLE_ENTRY_FILES.get(assetInfo.name) ?? 'assets/[name]-[hash].js',
      },
    },
  },
}))
