/**
 * Fetches the SahajCloud OpenAPI spec, the REST API contract, to
 * src/types/payload/openapi.json for local reference.
 *
 * That file is **gitignored** — a large, frequently-changing artifact for checking request and
 * response shapes, not a committed source (`types:cms` fetches the committed TS types separately).
 *
 * The docs endpoint uses HTTP Basic auth, with any username. The password comes from
 * `SAHAJCLOUD_DOCS_PASSWORD`, in the environment or in `.env.local` (`docs/environment.md`).
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ENDPOINT = 'https://cloud.sydevelopers.com/api/openapi.json'
const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url))
const OUT_DIR = join(SCRIPT_DIR, '../src/types/payload')
const OUT_FILE = join(OUT_DIR, 'openapi.json')

// This function prefers the environment variable. It falls back to parsing
// .env.local, so the script works out of the box without exporting the
// variable. Never hardcode the password here — package.json is committed
// to git.
async function resolvePassword() {
  if (process.env.SAHAJCLOUD_DOCS_PASSWORD) return process.env.SAHAJCLOUD_DOCS_PASSWORD

  try {
    const env = await readFile(join(SCRIPT_DIR, '../.env.local'), 'utf8')
    const line = env.match(/^\s*SAHAJCLOUD_DOCS_PASSWORD\s*=\s*(.*)$/m)
    if (line) {
      const raw = line[1].trim()
      // A quoted value gives only the text inside the quotes, so a trailing ` # comment` is
      // ignored as it is for the other .env.local variables. An unquoted one is verbatim, so a
      // `#` inside the password stays intact instead of truncating the value.
      const quoted = raw.match(/^(["'])(.*?)\1/)
      return quoted ? quoted[2] : raw
    }
  } catch {
    // .env.local is optional
  }

  return null
}

const password = await resolvePassword()

if (!password) {
  console.error(
    'Missing SAHAJCLOUD_DOCS_PASSWORD — set it in .env.local (see docs/environment.md).',
  )
  process.exit(1)
}

const auth = 'Basic ' + Buffer.from(`docs:${password}`).toString('base64')
const response = await fetch(ENDPOINT, { headers: { Authorization: auth } })

if (!response.ok) {
  console.error(`Failed to fetch OpenAPI: ${response.status} ${response.statusText}`)
  process.exit(1)
}

const spec = await response.json()

await mkdir(OUT_DIR, { recursive: true })
await writeFile(OUT_FILE, JSON.stringify(spec, null, 2) + '\n')

console.log(`Wrote src/types/payload/openapi.json (${Object.keys(spec.paths ?? {}).length} paths)`)
