#!/usr/bin/env node
/**
 * A post-build gate. It proves no source map reaches the deployed output (#130).
 * `docs/rules/deployment.md` § "Source maps are uploaded, then deleted" owns the policy, what a
 * leak would cost, and why a failed deletion is the one path a map could reach the output by.
 *
 * This checks the RESULT in the emitted bytes, never the option that produced it, as
 * `assert-css-scoped.mjs` holds the PostCSS pass to the same standard: a future major version
 * could rename `sourcemap` or `filesToDeleteAfterUpload`, and every gate would stay green while
 * the build published our source.
 */
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import process from 'node:process'

// The output directory to check, resolved against this module so the gate's result never depends
// on where someone runs it from. It defaults to `dist/`; `pnpm storybook:build` passes `../build`,
// since Storybook imports the app's real `src/` tree and a `sourcemap: true` added to its own config
// to debug a story would publish it, with no other gate in that pipeline (#279, #280, #283).
const OUT_DIR = resolve(dirname(fileURLToPath(import.meta.url)), process.argv[2] ?? '../dist')

// Only the file types a browser is actually served. This script matches
// `.map` files by name, not by content. It scans every other listed
// extension as text, to find an inline map.
export const SCANNED_EXTENSIONS = ['.js', '.mjs', '.cjs', '.css', '.html']

/**
 * The whole audit, written as a pure function of a file listing and a
 * reader function.
 *
 * This design separates the audit from the filesystem, so a test spec can
 * drive both checks directly. Each check's failure mode is that it
 * silently stops firing. That failure is invisible on a build with nothing
 * to find. `assert-no-sourcemaps.test.ts` pins both checks, and it pins
 * the `scanned` count too.
 *
 * @param {string[]} names Paths relative to the output directory.
 * @param {(name: string) => string | undefined} read Contents, or `undefined` if unreadable.
 * @param {string} [secret] A value that must not appear in the output (the Sentry auth token).
 * @returns {{ failures: string[], scanned: number }}
 */
export function auditOutput(names, read, secret) {
  const failures = []
  const maps = names.filter((name) => name.endsWith('.map'))

  if (maps.length > 0) {
    failures.push(
      `${maps.length} source map(s) survived into the build output: ${maps.join(', ')}\n` +
        '  These must be uploaded and deleted, never deployed — /assets/* is served\n' +
        '  CORS-open and cached immutably for a year, so shipping one publishes this\n' +
        "  repo's source irrevocably. Check `sourcemaps.filesToDeleteAfterUpload` in\n" +
        '  vite.config.ts, and whether the plugin renamed that option.',
    )
  }

  let scanned = 0

  for (const name of names) {
    if (!SCANNED_EXTENSIONS.some((ext) => name.endsWith(ext))) continue

    const source = read(name)

    if (source === undefined) continue

    scanned += 1

    // This checks for the bare token, not the `//#` comment form. An
    // inline map, a dangling reference, and a `/*# … */` CSS comment are
    // all worth failing on. None of our own source has any reason to
    // contain this string. Today's passing gate proves that.
    if (source.includes('sourceMappingURL')) {
      failures.push(
        `${name} references a source map (\`sourceMappingURL\`).\n` +
          "  Usually this means `build.sourcemap` is no longer `'hidden'` or `false`: an\n" +
          '  INLINE map embeds every original source file in the shipped JS, where no\n' +
          '  .map-file check can see it.\n' +
          '  It can also be a dependency that merely embeds the literal string (it is\n' +
          '  ordinary content in stack-trace and source-map libraries). Confirm which by\n' +
          '  reading the match; if it is a dependency, exempt that file by name here\n' +
          '  rather than weakening the check for everything.',
      )
    }

    // Vite cannot inline a variable without a `VITE_` prefix, so this should never trigger — but
    // this whole file exists to replace "should be" with a proof, and a leaked auth token is
    // worse than a leaked map. It costs nothing on an uncredentialed build, which has no secret
    // to look for.
    if (secret && source.includes(secret)) {
      failures.push(
        `${name} contains the value of SENTRY_AUTH_TOKEN.\n` +
          '  A build-time secret has reached the public bundle. Revoke that token before\n' +
          '  doing anything else, then find what put it there.',
      )
    }
  }

  // A gate that scanned nothing passes for the wrong reason.
  // `assert-css-scoped.mjs` guards the same silent-green failure with its
  // `sheets === 0` check.
  if (scanned === 0) {
    failures.push('found no scannable output — the build emitted nothing this gate reads')
  }

  return { failures, scanned }
}

function fail(message) {
  console.error(`\n✗ assert-no-sourcemaps: ${message}\n`)
  process.exit(1)
}

// A test spec imports this module only for its exports. That import must
// not run the gate against a `dist/` directory that may not exist.
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (!existsSync(OUT_DIR)) {
    fail(`no ${OUT_DIR}/ — run the build first`)
  }

  const { failures, scanned } = auditOutput(
    readdirSync(OUT_DIR, { recursive: true, encoding: 'utf8' }),
    (name) => {
      // `readdirSync({ recursive: true })` lists directories, not only
      // files. A directory named `foo.js` would otherwise throw `EISDIR`
      // here. This try block turns that throw into the correct check
      // failure instead.
      try {
        return readFileSync(join(OUT_DIR, name), 'utf8')
      } catch {
        return undefined
      }
    },
    process.env.SENTRY_AUTH_TOKEN,
  )

  if (failures.length > 0) fail(failures.join('\n\n  '))

  console.log(
    `✓ assert-no-sourcemaps: no maps and no sourceMappingURL across ${scanned} emitted file(s)`,
  )
}
