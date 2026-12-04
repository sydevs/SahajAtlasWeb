/**
 * Reads the repo-root files the deploy gates share — the wrangler configs, comments and
 * trailing commas included, and `package.json` beside them.
 *
 * Three readers need the app Worker's own `name` and nothing else would couple them:
 * `assert-preview-host.mjs` anchors the preview host on it, `ci-workflows.test.ts` anchors the
 * production lane's trigger on it, and `wrangler-config.test.ts` asserts the shape of every
 * config in the root. A rename has to fail all three at once, so there is one parser (#282).
 *
 * `package.json` sits here for the same reason: the two specs above read it to pin the scripts
 * that fill each config's `assets.directory` and the wrangler version the publish uploads with,
 * and each had grown its own parse and its own hand-written type for it.
 *
 * The underscore prefix marks this file as a helper, not a runnable script, as
 * `_ci-output.mjs` and `tests/smoke/_helpers/` do.
 */

import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

/** The app Worker's config. `wrangler.design.jsonc` is the Ladle playground's. */
export const APP_CONFIG = 'wrangler.jsonc'

/**
 * The repo root. ⚠ Never `new URL(<path>, import.meta.url)` (#302) — a spec imports this module,
 * and Vite rewrites that expression under the transform vitest picks for a jsdom spec, so
 * `fileURLToPath` throws AT IMPORT. A `.mjs` cannot import `src/test-support/repo-source.ts`,
 * which owns the root everywhere else, so it resolves its own in the form that survives both.
 */
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')

/**
 * @typedef {object} WranglerConfig
 * @property {string} [name]
 * @property {string} [compatibility_date]
 * @property {boolean} [preview_urls]
 * @property {Record<string, unknown>} [previews]
 * @property {string} [main]
 * @property {{ directory?: string, binding?: string, not_found_handling?: string, run_worker_first?: boolean | string[] }} [assets]
 */

/**
 * A config may legally carry comments and trailing commas — wrangler's own schema sets
 * `allowTrailingCommas`. TypeScript's tsconfig reader is the JSONC parser this repo already
 * ships, so a config wrangler accepts never fails here for a reason wrangler would not.
 * @param {string} file
 * @returns {WranglerConfig}
 */
export function readWranglerConfig(file) {
  // ⚠ Required here, not imported: the compiler costs ~0.35 s at module scope, and three CI
  // steps on a required check's critical path import this module for `readPackage` alone.
  const ts = createRequire(import.meta.url)('typescript')
  const text = readFileSync(join(ROOT, file), 'utf8')
  const { config, error } = ts.parseConfigFileTextToJson(file, text)

  if (error) throw new Error(`${file}: ${ts.flattenDiagnosticMessageText(error.messageText, ' ')}`)

  return /** @type {WranglerConfig} */ (config)
}

/**
 * @typedef {object} PackageJson
 * @property {Record<string, string>} scripts
 * @property {Record<string, string>} devDependencies
 * @property {{ node: string }} engines
 */

/** @returns {PackageJson} */
export function readPackage() {
  return /** @type {PackageJson} */ (JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')))
}

/**
 * The app Worker's name, as Cloudflare knows it. A missing one throws rather than returning
 * `undefined`: every caller anchors a host or a check-run name on this value, and each would
 * otherwise build an anchor that matches nothing and passes by vacuum.
 * @returns {string}
 */
export function appWorkerName() {
  const { name } = readWranglerConfig(APP_CONFIG)

  if (!name) throw new Error(`${APP_CONFIG} names no Worker`)

  return name
}
