#!/usr/bin/env node

/**
 * Checks, or with `--write` syncs, the shared canonical-URL contract against SahajCloud's copy.
 *
 * `atlas-url-contract.json` stays byte-identical in three repos — SahajCloud's
 * `src/lib/atlas/atlas-url-contract.json` upstream, our `src/lib/shape/atlas-url-contract.json`
 * (taken apart again by `src/lib/shape/atlas-url-contract.test.ts`), and SahajAtlasWordpress's
 * `tests/atlas-url-contract.json` — and its own `$comment` says to sync by raw URL, never to
 * re-derive the rules.
 *
 * ⚠ **A drift is not a conflict to resolve but a behaviour change to read**: a moved `version`
 * means a canonical URL changed shape and our parser may no longer restore the view it names.
 */

import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

// Why a script, and not a test: the unit lane must never touch the network (`docs/testing.md`).
// Nothing automated here calls this one — SahajAtlasWordpress's CI diffs its own copy against
// upstream, and the loop's `contractSync` fetches upstream itself and opens the sync PR
// (sydevs/claude-workflow#269).
const UPSTREAM =
  'https://raw.githubusercontent.com/sydevs/SahajCloud/main/src/lib/atlas/atlas-url-contract.json'

const LOCAL = resolve('src/lib/shape/atlas-url-contract.json')
const write = process.argv.includes('--write')

const response = await fetch(UPSTREAM).catch((error) => {
  console.error(`✖ Could not reach SahajCloud: ${error.message}`)
  process.exit(2)
})

if (!response.ok) {
  console.error(`✖ ${UPSTREAM} returned ${response.status}`)
  process.exit(2)
}

const upstream = await response.text()
const local = readFileSync(LOCAL, 'utf8')

if (upstream === local) {
  console.log('✓ atlas-url-contract.json is byte-identical to SahajCloud')
  process.exit(0)
}

// This is not a diff library. The interesting question is almost always
// "did the version move, and did cases appear or vanish", which these
// three lines can answer from the parsed forms.
const summarize = (text, label) => {
  try {
    const { version, cases = [] } = JSON.parse(text)
    return `${label}: version ${version}, ${cases.length} cases`
  } catch {
    return `${label}: unparseable`
  }
}

console.error('✖ atlas-url-contract.json has drifted from SahajCloud.\n')
console.error(`  ${summarize(local, 'ours   ')}`)
console.error(`  ${summarize(upstream, 'theirs ')}\n`)
console.error('  Read their change before taking it — a version bump means the shape of a')
console.error('  canonical URL moved, and our parser may no longer restore the view it names.\n')
console.error(`  ${UPSTREAM}\n`)
console.error('  Then:  pnpm sync:atlas-contract --write  &&  pnpm test:run')

if (write) {
  writeFileSync(LOCAL, upstream)
  console.error('\n✓ Written. Run the unit lane — a red contract spec is the finding, not a fault.')
}

process.exit(1)
