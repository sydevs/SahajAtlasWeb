import { describe, expect, it } from 'vitest'

import { readRepoSource } from '../src/test-support/repo-source'

// ⚠ No two rules in one `_headers` file may set the same header name on paths that overlap (#279).
// The platform applies every matching rule and comma-joins a repeated value, so two setting
// `Access-Control-Allow-Origin` serve `*, *` — the #91 font failure again. ⚠ Workers static assets
// add no CORS of their own (#283), and the post-deploy smoke lane reads too late to be this.

// Both Workers' files: the design Worker serves `.storybook/static/`, never `public/`.
const SITES = [
  {
    file: 'public/_headers',
    known: ['/assets/*', '/flags/*', '/auto.js', '/loader.js', '/embed.js', '/*'],
  },
  { file: '.storybook/static/_headers', known: ['/assets/*', '/flags/*', '/*'] },
]

type Rule = { pattern: string; headers: string[] }

/** The pattern shapes `overlaps` can decide: a literal path, or a prefix ending in `*`. */
const DECIDABLE = /^\/[^*:]*\*?$/

/**
 * `public/_headers` as a list of rules: any unindented line is a pattern, and the indented
 * `Name: value` lines under it are its headers.
 *
 * Every unindented line, not only one opening with `/`: Cloudflare also accepts a full URL
 * as a pattern (`https://sahajatlas.com/*`). Skipping an unrecognised one would attribute
 * its headers to the rule ABOVE it, so the collision check would read a file that is not
 * the file while the decidability guard stayed green on a pattern it never saw. Record it
 * and let that guard refuse it.
 */
export function parseRules(text: string): Rule[] {
  const rules: Rule[] = []

  for (const line of text.split('\n')) {
    if (!line.trim() || line.trimStart().startsWith('#')) continue

    if (!/^\s/.test(line)) {
      rules.push({ pattern: line.trim(), headers: [] })
      continue
    }

    const name = /^\s+([A-Za-z0-9-]+):/.exec(line)?.[1]

    if (name) rules.at(-1)?.headers.push(name.toLowerCase())
  }

  return rules
}

/**
 * Whether two patterns can match one path. Decidable only for the shapes this file uses —
 * a literal path, or a prefix ending in `*`. `assertDecidable` refuses anything else
 * rather than answering wrongly.
 */
export function overlaps(a: string, b: string): boolean {
  const [globA, globB] = [a.endsWith('*'), b.endsWith('*')]
  const [prefixA, prefixB] = [a.replace(/\*$/, ''), b.replace(/\*$/, '')]

  if (globA && globB) return prefixA.startsWith(prefixB) || prefixB.startsWith(prefixA)
  if (globA) return b.startsWith(prefixA)
  if (globB) return a.startsWith(prefixB)

  return a === b
}

describe.each(SITES)('$file', ({ file, known }) => {
  const rules = parseRules(readRepoSource(file))

  // Vacuity guards. Every assertion below passes on an empty parse, so a reformat that
  // breaks the parser would turn the whole spec green — the failure `docs/testing.md`
  // calls the hardest kind to notice. These pin what the file is known to contain.
  it('parses the rules it is known to carry', () => {
    expect(rules.map((rule) => rule.pattern)).toEqual(expect.arrayContaining(known))
    expect(rules.length).toBeGreaterThanOrEqual(known.length)
    expect(rules.every((rule) => rule.headers.length > 0)).toBe(true)
  })

  // `overlaps` answers for a literal path or a trailing-`*` prefix. A `*` in the middle,
  // or Cloudflare's `:placeholder`, would make it answer wrongly — so fail instead.
  it('uses only pattern shapes the overlap check can decide', () => {
    for (const { pattern } of rules) {
      expect(pattern, `${pattern} is not a literal path or a trailing-* prefix`).toMatch(DECIDABLE)
    }
  })

  it('never sets one header name on two patterns that can match the same path', () => {
    const collisions: string[] = []

    for (const [i, rule] of rules.entries()) {
      for (const other of rules.slice(i + 1)) {
        if (!overlaps(rule.pattern, other.pattern)) continue

        for (const name of rule.headers.filter((n) => other.headers.includes(n))) {
          collisions.push(`${name} on both ${rule.pattern} and ${other.pattern}`)
        }
      }
    }

    // The message names the consequence, not the rule: a reader who hits this needs to
    // know the value is comma-joined, not that a spec disagrees with them.
    expect(
      collisions,
      `Cloudflare joins a repeated header value with a comma, so each of these serves "<value>, <value>": ${collisions.join('; ')}`,
    ).toEqual([])
  })

  // The acceptance criterion #279 is held to: every path readable cross-origin, by one
  // rule. The collision spec above forbids a second; this one forbids zero, and forbids
  // the single rule covering less than the whole site.
  it('makes every path readable cross-origin from exactly one rule', () => {
    const cors = rules.filter((rule) => rule.headers.includes('access-control-allow-origin'))

    expect(cors.map((rule) => rule.pattern)).toEqual(['/*'])
  })
})

// The decidability guard can only refuse a pattern the parser recorded. A full-URL pattern —
// Cloudflare accepts one — reaches it only because `parseRules` records every unindented
// line; dropped instead, its headers would join the rule above and both guards would pass
// on a file neither had read.
it('records a pattern shape it cannot decide, rather than dropping it', () => {
  const parsed = parseRules(
    ['/*', '  X-Robots-Tag: noindex', 'https://sahajatlas.com/*', '  Cache-Control: no-store'].join(
      '\n',
    ),
  )

  expect(parsed).toEqual([
    { pattern: '/*', headers: ['x-robots-tag'] },
    { pattern: 'https://sahajatlas.com/*', headers: ['cache-control'] },
  ])
  expect('https://sahajatlas.com/*').not.toMatch(DECIDABLE)
})

// The library is no search surface (#106), and the smoke lane reads the app's preview alone.
describe('the component library refuses indexing', () => {
  it('sends X-Robots-Tag: noindex on every path', () => {
    const text = readRepoSource('.storybook/static/_headers')
    const everyPath = parseRules(text).find((rule) => rule.pattern === '/*')

    expect(everyPath?.headers).toContain('x-robots-tag')
    expect(text).toMatch(/^\s+X-Robots-Tag: noindex$/m)
  })

  it('disallows every crawler that reads robots.txt', () => {
    expect(readRepoSource('.storybook/static/robots.txt')).toMatch(
      /^User-agent: \*\nDisallow: \/$/m,
    )
  })
})
