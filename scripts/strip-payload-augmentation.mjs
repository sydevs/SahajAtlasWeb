/**
 * Post-processes the downloaded src/types/payload/payload-types.ts (see the `types:cms` script) by
 * stripping the trailing `declare module 'payload'` augmentation, which SahajCloud emits so the
 * Payload *backend* can wire its generated `Config` into Payload's `GeneratedTypes`.
 *
 * This widget talks to SahajCloud through `@payloadcms/sdk` and zod and does not depend on the
 * `payload` package, so with it absent the augmentation fails to compile (`TS2664: module
 * 'payload' cannot be found`). Removing the block clears that error and nothing else: the
 * exported interfaces are untouched.
 */

import { readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const TYPES_PATH = join(
  dirname(fileURLToPath(import.meta.url)),
  '../src/types/payload/payload-types.ts',
)

// Matches the augmentation block, and any whitespace before it, through
// end of file. Upstream always emits this block last, so removing to the
// end of the file is safe.
const AUGMENTATION_RE = /\s*declare module 'payload'[\s\S]*$/

const source = await readFile(TYPES_PATH, 'utf8')

if (!AUGMENTATION_RE.test(source)) {
  console.warn(
    "[strip-payload-augmentation] No `declare module 'payload'` block found — " +
      'upstream format may have changed. Leaving payload-types.ts untouched.',
  )
  process.exit(0)
}

const stripped = source.replace(AUGMENTATION_RE, '') + '\n'
await writeFile(TYPES_PATH, stripped)
console.log("[strip-payload-augmentation] Removed `declare module 'payload'` augmentation.")
