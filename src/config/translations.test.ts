import ts from 'typescript'
import { describe, it, expect } from 'vitest'

import { TRANSLATION_SELECT } from './api/fetch'
import { EN_A11Y, withA11y } from './a11y/a11y'
import { DECLARED_ENGLISH, englishDefaults } from './translations'
import declaration from './translations/schema.json'

import { REGISTRATION_QUESTION_NAMES } from '@/types'
import { EVENT_CADENCES, TIME_PERIODS } from '@/lib/shape'
import { at, parseSource } from '@/test-support/source-ast'
import { flattenCopy, placeholderNames } from '@/test-support/translation-copy'
import { readSource, sourceFiles } from '@/test-support/source-tree'

/**
 * This holds the key declaration and the call sites against each other (#198, #559), in both
 * directions exactly: every key the source asks for is DECLARED, so nothing renders as its own
 * dotted name in front of a visitor; and every key the declaration holds is ASKED FOR somewhere,
 * so copy nobody can see does not accumulate in a CMS translators are paid to fill in.
 */

/**
 * ⚠ **The declaration is this repo's own** — `config/translations/schema.json`, which a bot copies
 * into SahajCloud on merge (sydevs/claude-workflow#335). A key and the `t()` that reads it land in
 * one commit, which is what retired the two exemption lists this file used to carry.
 */
const files = sourceFiles({ includeStories: true, includeGeneratedTypes: false })
const allSource = files.map((path) => readSource(path)).join('\n')

// The boot resource is the declaration's English with this repo's screen-reader strings mounted
// on it (`config/a11y/`), so both directions below cover our own copy as well as the CMS's.
const english = new Map(flattenCopy(withA11y(DECLARED_ENGLISH, EN_A11Y)))
const keys = new Set(english.keys())

/** A key the declaration must answer, whether or not a literal in the source spells it out. */
const resolves = (key: string) => keys.has(key) || keys.has(`${key}_other`)

/**
 * Every node of the declaration, by dotted key; a node carrying `properties` is a group.
 *
 * ⚠ A third walk of the same tree — `englishDefaults` and the build plugin's `defaultsOnly` have
 * their own. The plugin's cannot be shared (a `.mjs` cannot import the TS module) and is pinned
 * against `englishDefaults` by its own spec; this one is pinned by the leaf count below.
 */
type Node = {
  properties?: Record<string, Node>
  default?: unknown
  description?: string
  plural?: boolean
  renamedFrom?: string
  reader?: string
}

const walk = (node: Node, prefix = ''): [string, Node][] =>
  Object.entries(node.properties ?? {}).flatMap(([key, child]) => [
    [`${prefix}${key}`, child] as [string, Node],
    ...walk(child, `${prefix}${key}.`),
  ])

const nodes = walk(declaration as Node)
const leaves = nodes.filter(([, node]) => !node.properties)

/**
 * The same walk, stopping at a `reader` node. ⚠ **Four assertions below are about what the WIDGET
 * renders, and the declaration is wider than that since sydevs/SahajCloud#1324** — it also carries
 * the keys SahajCloud's own server reads, so asking those for a boot English form, a `select`
 * entry or a call site would fail for copy that is doing its job.
 */
const widgetWalk = (node: Node, prefix = ''): [string, Node][] =>
  Object.entries(node.properties ?? {})
    .filter(([, child]) => !child.reader)
    .flatMap(([key, child]) => [
      [`${prefix}${key}`, child] as [string, Node],
      ...widgetWalk(child, `${prefix}${key}.`),
    ])

const widgetLeaves = widgetWalk(declaration as Node).filter(([, node]) => !node.properties)

const widgetTabs = Object.entries((declaration as Node).properties ?? {})
  .filter(([, node]) => !node.reader)
  .map(([key]) => key)

// ── The families a literal sweep cannot see ─────────────────────────────────────

const literalOptions = (source: string, name: string): string[] => {
  const table = new RegExp(`${name}[^{]*\\{([^}]*)\\}`, 's').exec(source)

  return table ? [...table[1].matchAll(/['"]([a-z_][a-zA-Z0-9_.]*)['"]/g)].map((m) => m[1]) : []
}

/** The array form of the same idea, for a table written `= [...]` rather than `= {...}`. */
const arrayLiterals = (source: string, name: string): string[] => {
  const table = new RegExp(`${name}[^[]*\\[([^\\]]*)\\]`, 's').exec(source)

  return table ? [...table[1].matchAll(/['"]([a-z_][a-zA-Z0-9_.]*)['"]/g)].map((m) => m[1]) : []
}

// `FORMAT_OPTIONS` is module-local to the component that renders it — exporting a list only a
// spec reads would be the wrong trade — so it is read out of its source, the way `WEEK_NUMBERS`
// reads `use-event-display.ts`. `EVENT_CADENCES` and `TIME_PERIODS` are already exported from
// `lib/shape`, so those import.
const filtersSource = readSource('components/organisms/SearchFilters/filter-blocks.tsx')

const FORMATS = arrayLiterals(filtersSource, 'const FORMAT_OPTIONS[^=]*=')
const CADENCES = EVENT_CADENCES.map((o) => o.toLowerCase())

// ⚠ The format words are `common.format.*`, not `filters.format.*`: one pair of words answers
// for the filter option, a class's where-line and a calendar entry.
const FILTER_OPTIONS = [
  ...FORMATS.map((o) => `common.format.${o}`),
  ...CADENCES.map((o) => `filters.cadence.${o}`),
  ...TIME_PERIODS.map((o) => `filters.time.${o}`),
]

const QUESTIONS = REGISTRATION_QUESTION_NAMES.map((name) => `registration.questions.${name}`)

const WEEK_NUMBERS = literalOptions(
  readSource('hooks/use-event-display.ts'),
  'const WEEK_NUMBER_KEYS =',
)

const POLICY_KEYS = [...allSource.matchAll(/messageKey: '([a-z_][a-zA-Z0-9_.]*)'/g)].map(
  (match) => match[1],
)

const REFUSAL_KEYS = [
  ...[
    'ReportIssueForm/ReportIssueForm',
    'RegistrationForm/RegistrationForm',
    'EventSubmissionForm/EventSubmissionForm',
  ].flatMap((file) => {
    const source = readSource(`components/organisms/${file}.tsx`)

    return [
      ...literalOptions(source, 'const REFUSAL_MESSAGE_KEYS[^=]*='),
      ...literalOptions(source, 'const STATE_MESSAGE_KEYS[^=]*='),
    ]
  }),
]

// ⚠ **The second direction is what needs the dynamic families spelled out.** A key built at
// runtime — `filters.time.${period}`, a `messageKey` out of `ERROR_POLICY` — appears in no
// literal, so a sweep reading only `t('…')` would call it dead and delete live copy. Each family
// reads the OPTIONS out of the constant that generates them, so adding one needs no edit here.

// ⚠ **The fixed chrome each group also owns — its `label`, and the `any` that clears it — used to
// be written down beside those options, and that is what kept three dead keys alive.** Every
// `label` is read by a literal and no `any` is read at all, so a hand-written floor under them
// could only ever hide a key nothing renders.
const DYNAMIC_KEYS = [
  ...FILTER_OPTIONS,
  ...QUESTIONS,
  ...WEEK_NUMBERS,
  ...POLICY_KEYS,
  ...REFUSAL_KEYS,
]

const LITERAL_KEYS = [...allSource.matchAll(/\bt\(\s*'([a-z_][a-zA-Z0-9_.]*)'/g)].map((m) => m[1])

/** The names an object literal's own properties give, or `undefined` where one is not a plain name. */
const namesOf = (options: ts.ObjectLiteralExpression): string[] | undefined => {
  const names = options.properties.flatMap(({ name }) =>
    name && (ts.isIdentifier(name) || ts.isStringLiteralLike(name)) ? [name.text] : [],
  )

  return names.length === options.properties.length ? names.sort() : undefined
}

/**
 * Every `t('<key>', { … })` in the source, as where it sits, the key, and the names it passes.
 *
 * ⚠ **Parsed, not grepped.** A quarter of these literals hold a nested call, a ternary or a
 * template, and every cheap regex over the braces reads an identifier out of one as a passed name
 * — a false failure on healthy copy, which is how the exemption lists above came back once.
 * `config/api/reads.inventory.test.ts` parses `src/**` for the same reason.
 *
 * ⚠ **It sees a literal key beside a literal object, and nothing else.** A key read from a
 * variable is invisible — `t(policy.messageKey, values)` (`Fallbacks/FallbackAlert.tsx`) is the
 * one that matters, so **no `ERROR_POLICY` row is covered here**, `search.country_site.title`'s
 * `%{country}` included.
 *
 * Only the files whose text holds such a call are parsed: 29 of 479, measured at 115 ms against
 * 366 ms, for the same matches. The floor below is what refuses a prefilter that stops matching.
 */
const valueCalls = files
  .filter((path) => /\bt\(\s*'[a-z_][a-zA-Z0-9_.]*'\s*,/.test(readSource(path)))
  .flatMap((path) => {
    const source = parseSource(path)
    const found: { where: string; key: string; names: string[] }[] = []

    const visit = (node: ts.Node) => {
      if (
        ts.isCallExpression(node) &&
        ts.isIdentifier(node.expression) &&
        node.expression.text === 't'
      ) {
        const [key, options] = node.arguments

        if (key && ts.isStringLiteral(key) && options && ts.isObjectLiteralExpression(options)) {
          const names = namesOf(options)

          if (names) found.push({ where: at(source, node), key: key.text, names })
        }
      }

      ts.forEachChild(node, visit)
    }

    visit(source)

    return found
  })

/**
 * i18next's plural suffixes, which `englishDefaults` spreads a `plural` leaf into.
 *
 * ⚠ **A closed set, not a `<key>_` prefix:** 36 declared pairs would collide with one
 * (`common.chrome.back` and `back_to`, `calendar.next` and `next_class`), so a prefix match would
 * union a sibling's `%{…}` into a plural key the day one of those parents gains a form.
 */
const PLURAL_SUFFIXES = ['zero', 'one', 'two', 'few', 'many', 'other']

/** The English a key renders, across every plural form the declaration spread it into. */
const englishFor = (key: string): string[] =>
  english.has(key)
    ? [english.get(key)!]
    : PLURAL_SUFFIXES.flatMap((form) => english.get(`${key}_${form}`) ?? [])

describe('the declaration', () => {
  it('gives every leaf its English and its translator note', () => {
    // A blank value is the failure a key-name check cannot see: i18next resolves it, renders
    // nothing, and the control it labels becomes unnameable — WebKit drops the widget root's
    // landmark role outright when its accessible name resolves empty (#92). The note is what a
    // translator works from, and SahajCloud has no other source for it.
    expect(leaves.length).toBeGreaterThan(150)

    const blank = leaves.filter(([, leaf]) =>
      leaf.plural
        ? typeof leaf.default !== 'object' ||
          Object.values(leaf.default as Record<string, string>).some((form) => !form.trim())
        : typeof leaf.default !== 'string' || !leaf.default.trim(),
    )

    expect(
      blank.map(([key]) => key),
      'no English default — add one',
    ).toEqual([])

    const unnoted = nodes.filter(([, node]) => !node.description?.trim())

    expect(
      unnoted.map(([key]) => key),
      'no translator note — add one',
    ).toEqual([])
  })

  it('marks a plural leaf, and only a plural leaf, with an object default', () => {
    // ⚠ The flag is what `englishDefaults` and `PluralKeys` both read, and the shape of `default`
    // is the CLDR family SahajCloud stores. Disagree, and a leaf types as one key and renders as
    // two — a raw dotted name in front of a visitor, through every other gate.
    const mismatched = leaves.filter(
      ([, leaf]) => Boolean(leaf.plural) !== (typeof leaf.default === 'object'),
    )

    expect(
      mismatched.map(([key]) => key),
      'a `plural: true` leaf takes an object default, and nothing else may',
    ).toEqual([])
  })

  it('carries both English plural forms on every plural leaf', () => {
    // i18next resolves `_one`/`_other` from `count`, never the bare key, so a plural leaf
    // missing a form renders a raw key on whatever card reads it. Asserted on the BUILT tree, so
    // this covers the spread as well as the declaration.
    const plurals = widgetLeaves.filter(([, leaf]) => leaf.plural)

    expect(plurals.length).toBeGreaterThan(5)

    const wrong = plurals.filter(
      ([key]) => !keys.has(`${key}_one`) || !keys.has(`${key}_other`) || keys.has(key),
    )

    expect(
      wrong.map(([key]) => key),
      'a plural key must reach the tree as `_one` and `_other`, and never bare',
    ).toEqual([])
  })

  it('carries both English plural forms on a marked plural leaf too', () => {
    // The assertion above reads the BUILT tree, which a marked leaf never reaches, so nothing
    // held its forms: delete `other` from `emails.sessions_count` and this lane stays green while
    // SahajCloud spreads what it finds and a registrant email renders the raw suffixed key.
    const marks = nodes.filter(([, node]) => node.reader).map(([key]) => key)
    const plurals = leaves.filter(
      ([key, leaf]) =>
        leaf.plural && marks.some((mark) => key === mark || key.startsWith(`${mark}.`)),
    )

    expect(plurals.length).toBeGreaterThan(0)

    const wrong = plurals.filter(([, leaf]) => {
      const forms = Object.keys((leaf.default ?? {}) as Record<string, unknown>)

      return !forms.includes('one') || !forms.includes('other')
    })

    expect(
      wrong.map(([key]) => key),
      'a marked plural leaf declares `one` and `other`',
    ).toEqual([])
  })

  it('renames only from a key it no longer declares', () => {
    // `renamedFrom` carries another key's translations across in SahajCloud — its machine file
    // keeps the old key's value, and a migration moves every locale's override
    // (sydevs/SahajCloud#1377). A source the declaration still holds is live copy, so claiming it
    // would give one key's translations to two.
    const declared = new Set(leaves.map(([key]) => key))
    const renames = leaves.filter(([, leaf]) => leaf.renamedFrom)
    const live = renames.filter(([, leaf]) => declared.has(leaf.renamedFrom!))

    expect(
      live.map(([key]) => key),
      'renamed from a key still declared',
    ).toEqual([])
  })

  it('marks every node SahajCloud reads for itself, and names the one reader', () => {
    // Declared here and rendered by nothing in this repo (sydevs/SahajCloud#1324): `emails` is the
    // registrant mail, `seo` the landing page's `<head>`, `event.auto_title` its auto-titles and
    // `common.chrome.widget_label` that page's fallback `<title>`. The mark keeps them out of the
    // boot English, the `t()` type and the `select`, so a missing one ships email copy to visitors.
    const marked = nodes.filter(([, node]) => node.reader)

    expect(
      marked.map(([key]) => key),
      'a node SahajCloud reads, and only those',
    ).toEqual(['common.chrome.widget_label', 'event.auto_title', 'seo', 'emails'])

    expect(
      [...new Set(marked.map(([, node]) => node.reader))],
      'the only reader is `sahajcloud`',
    ).toEqual(['sahajcloud'])

    // Nested marks would make the inheritance above ambiguous, and buy nothing: the subtree of a
    // marked node is already out of every widget-facing derivation.
    expect(
      marked.flatMap(([key, node]) => walk(node, `${key}.`).filter(([, c]) => c.reader)),
      'a mark inside a marked subtree',
    ).toEqual([])
  })

  it('keeps every marked key out of the boot English', () => {
    // The mark's whole effect, asserted on the BUILT tree rather than on `englishDefaults`'
    // argument: 40 keys of email templates and landing-page copy in a public bundle is the cost
    // of reading it wrong, and `pnpm size` would not call that a regression.
    const marked = nodes.filter(([, node]) => node.reader).map(([key]) => key)

    expect(marked.length).toBeGreaterThan(3)

    expect(
      [...keys].filter((key) => marked.some((mark) => key === mark || key.startsWith(`${mark}.`))),
      'read by SahajCloud and shipped to the browser anyway',
    ).toEqual([])
  })

  it('builds the boot English from the defaults, plural forms spread', () => {
    // The pure half, on a fixture rather than on the real tree: what `bootResources` is, and the
    // one transform it applies.
    expect(
      englishDefaults({
        properties: {
          group: {
            properties: {
              plain: { default: 'Plain' },
              counted: { plural: true, default: { one: 'One class', other: '%{count} classes' } },
            },
          },
        },
      }),
    ).toEqual({
      group: { plain: 'Plain', counted_one: 'One class', counted_other: '%{count} classes' },
    })
  })
})

describe('the tab list the widget reads', () => {
  it('is the declaration, in the select the widget sends', () => {
    // The one statement that cannot derive it: the SDK `select` must stay a literal for its own
    // type-check (`config/api/fetch.ts`). Before this, adding a tab to the declaration left the
    // select silently behind, so a group reached the snapshot without ever being requested.
    expect(Object.keys(TRANSLATION_SELECT).sort()).toEqual([...widgetTabs].sort())
  })

  it('selects every sub-group of `event`, and nothing else', () => {
    // `event` is the one tab the widget reads only part of, so its `select` names sub-groups
    // rather than `true`. A sub-group the declaration adds would otherwise never be requested.
    expect(Object.keys(TRANSLATION_SELECT.event).sort()).toEqual(
      Object.entries(declaration.properties.event.properties)
        .filter(([, node]) => !(node as Node).reader)
        .map(([key]) => key)
        .sort(),
    )
  })
})

describe('every key a call site asks for', () => {
  it('derives each dynamic family from a table it actually found', () => {
    // ⚠ **A table read out of source that stops matching goes vacuously green** — a constant
    // renamed or a table reformatted returns `[]`, and every assertion below then passes for a
    // reason that has nothing to do with the copy. Emptiness is the whole assertion here: pinning
    // the CONTENTS would put the hand-written list back, one file over.
    for (const [name, family] of Object.entries({
      FORMATS,
      WEEK_NUMBERS,
      REFUSAL_KEYS,
      POLICY_KEYS,
    })) {
      expect(family, `${name} read no table — its regex no longer matches the source`).not.toEqual(
        [],
      )
    }
  })

  it('is declared, for a literal key', () => {
    expect(LITERAL_KEYS.length).toBeGreaterThan(100)

    expect(
      LITERAL_KEYS.filter((key) => !resolves(key)),
      'read by a `t()` call and declared nowhere — add it to schema.json',
    ).toEqual([])
  })

  it('passes exactly the values its declared sentence interpolates', () => {
    // Nothing else sees inside a declared string: the keys are held against the call sites above
    // without reading either one's `%{…}`, so a placeholder renamed on one side alone passes every
    // gate and renders the raw token to a visitor. A floor, because a sweep that stops matching
    // goes vacuously green.
    expect(valueCalls.length).toBeGreaterThan(50)

    const mismatched = valueCalls.filter(
      ({ key, names }) =>
        [...new Set(placeholderNames(englishFor(key).join(' ')))].join() !== names.join(),
    )

    expect(
      mismatched.map(({ where, key, names }) => `${where} ${key}: ${names.join()}`),
      'the values a `t()` call passes are not the `%{…}` its default names',
    ).toEqual([])
  })

  it('is declared, for a key built at runtime', () => {
    // These are derived from the constants that generate them, so a new filter option or
    // registration question fails here rather than rendering its own key.
    expect(DYNAMIC_KEYS.length).toBeGreaterThan(30)

    expect(
      DYNAMIC_KEYS.filter((key) => !resolves(key)),
      'built at runtime and declared nowhere — add it to schema.json',
    ).toEqual([])
  })
})

describe('every key the declaration holds', () => {
  // Quoted ANYWHERE in the source, not only inside a `t()` call: a key can legitimately be held in
  // a constant and handed to `t` elsewhere (`use-event-display`'s register label, every
  // `messageKey`). This direction asks whether the copy is reachable at all, so the weaker test is
  // the right one — the stricter direction above is what catches a typo.
  const quoted = [...allSource.matchAll(/['"]([a-z_][a-zA-Z0-9_.]*)['"]/g)].map((m) => m[1])
  const referenced = new Set([...LITERAL_KEYS, ...DYNAMIC_KEYS, ...quoted])

  it('is referenced somewhere in the source', () => {
    // The other direction, and exact: copy nobody renders is copy translators are asked to fill
    // in for nothing. A key the app stopped reading leaves the declaration in the same commit,
    // so there is no exemption list and no window to exempt.
    const dead = [...keys].filter((key) => {
      const logical = key.replace(/_(one|few|many|other)$/, '')

      return !referenced.has(key) && !referenced.has(logical)
    })

    expect(dead, 'declared, referenced by nothing — drop it from schema.json').toEqual([])
  })
})
