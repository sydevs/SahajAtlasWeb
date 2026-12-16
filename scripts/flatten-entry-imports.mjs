/**
 * Gives a JS entry the same discovery coverage an HTML entry gets for free (issue #96).
 *
 * Vite writes a `<link rel="modulepreload">` for an entry's whole static closure into the HTML
 * shell, so `dist/index.html` lets a browser discover every eager chunk from one parse. `embed.js`
 * has no shell, so a host discovers only direct imports and everything deeper costs a round trip —
 * measured at 7 of 10 chunks, missing the largest. An injected `<link>` cannot fix it, since static
 * imports are fetched AND evaluated before a module's body runs.
 *
 * ⚠ So the missing chunks join the entry's own import list, AFTER the existing ones: ES modules
 * evaluate depth-first, so a trailing specifier only adds fetch parallelism, never reordering.
 */

/**
 * Every chunk reachable from `entry` through STATIC imports, including
 * `entry`'s own direct imports. `chunk.imports` is rolldown's own record
 * of static imports — it never records dynamic ones. So this is exactly
 * the eager graph `scripts/check-bundle-size.mjs` budgets.
 *
 * A `Set` walked with `for…of` visits values appended during the same
 * iteration. So this traversal needs no separate worklist.
 *
 * @param {Record<string, {type: string, imports?: string[]}>} bundle
 * @param {{imports?: string[]}} entry
 * @returns {Set<string>}
 */
export function importClosure(bundle, entry) {
  const closure = new Set(entry.imports ?? [])

  for (const file of closure) {
    const chunk = bundle[file]

    if (chunk?.type !== 'chunk') continue

    for (const dep of chunk.imports ?? []) closure.add(dep)
  }

  return closure
}

/**
 * The `import "…";` lines to append to an entry, one for every chunk in
 * its closure that it does not already import directly. Each specifier is
 * relative to the ENTRY's own directory, not the output root — `embed.js`
 * sits at the output root today, but `entryFileNames` is free to move it.
 *
 * @param {Record<string, {type: string, imports?: string[]}>} bundle
 * @param {{fileName: string, imports?: string[]}} entry
 * @returns {{ missing: string[], code: string }}
 */
export function flattenedImports(bundle, entry) {
  const direct = new Set(entry.imports ?? [])
  const missing = [...importClosure(bundle, entry)].filter((f) => !direct.has(f)).sort()

  // This uses POSIX path semantics regardless of the host OS. These are
  // URL-ish module specifiers. On Windows, `path.relative` would return
  // backslashes, and no browser can resolve those.
  const from = entry.fileName.includes('/') ? entry.fileName.replace(/\/[^/]*$/, '') : ''
  const specifier = (file) => {
    if (!from) return `./${file}`

    const segments = from.split('/')
    const target = file.split('/')
    let shared = 0

    while (shared < segments.length && segments[shared] === target[shared]) shared += 1

    const up = '../'.repeat(segments.length - shared)
    const rest = target.slice(shared).join('/')

    return up ? `${up}${rest}` : `./${rest}`
  }

  return { missing, code: missing.map((f) => `import "${specifier(f)}";`).join('\n') }
}

/**
 * The Vite plugin. `entryName` is the `rolldownOptions.input` KEY, not the
 * emitted filename. This couples the plugin to the config a few lines
 * away, instead of to a content hash.
 *
 * @param {string} entryName
 * @returns {import('vite').Plugin}
 */
export default function flattenEntryImports(entryName) {
  return {
    name: 'sy-flatten-entry-imports',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const entry = Object.values(bundle).find(
        (c) => c.type === 'chunk' && c.isEntry && c.name === entryName,
      )

      // The second clause here narrows the type. `Array.prototype.find`
      // cannot carry that narrowing out of its own predicate function. It
      // is not really a second condition — an asset can never match `name`
      // and `isEntry` together.
      if (!entry || entry.type !== 'chunk') {
        // `error`, not `warn`: `pnpm build` has no `onwarn` override and Vite does not fail on
        // rollup warnings, and `pnpm size` cannot catch it either — flattening changes DISCOVERY,
        // not bytes. Renaming the input key would otherwise silently revert this whole
        // optimization with every gate still green.
        this.error(
          `flattenEntryImports: no entry chunk named "${entryName}". Update the name to ` +
            'match the `rolldownOptions.input` key in vite.config.ts.',
        )

        return
      }

      // The rewrite lands in `generateBundle`, after rolldown has hashed the output, so rewriting
      // a hash-named entry would ship bytes that do not match their own filename — and `_headers`
      // marks that path `immutable, max-age=31536000`, so the URL would promise content-addressing
      // while serving something else. Checked here rather than trusted to an `entryFileNames`.
      if (/-[A-Za-z0-9_-]{8}\.js$/.test(entry.fileName)) {
        this.error(
          `flattenEntryImports: refusing to rewrite hash-named "${entry.fileName}" — ` +
            'generateBundle runs after hashing, so the emitted bytes would no longer match ' +
            'the hash. Give this entry a stable name via `entryFileNames` first.',
        )

        return
      }

      const { missing, code } = flattenedImports(bundle, entry)

      if (!missing.length) return

      entry.code += `\n${code}\n`
      entry.imports = [...(entry.imports ?? []), ...missing]
    },
  }
}
