import { dirname, join, sep } from 'node:path'

import ts from 'typescript'
import { describe, expect, it } from 'vitest'

import { CLIENT_PAGE_LIMIT } from './paginate'

import { parseSource } from '@/test-support/source-ast'
import { sourceFiles } from '@/test-support/source-tree'

// The rule this enforces is in `docs/rules/data-layer.md` ("SahajCloud query rules"): a client read
// sends an explicit `limit` and `page` and walks the rest with `readAllPages`. #253 converted the
// three wholesale reads, and the failure mode it leaves is the quietest in the rule — an ABSENT
// `limit` is no refusal: Payload defaults it to 10, so ten rows come back with every gate green.

// Precedent for the shape: `lib/shape/href.test.ts`'s "JSX anchor inventory" and
// `components/atoms/Icons/Icons.usage.test.tsx`. It is parsed, not grepped: a regex over raw text
// has to strip comments first, and every cheap way of that has a false pass in it — commenting out
// a `limit` is exactly the edit this has to catch.

// Known blind spots, since a guard that oversells itself is worse than none. A read is seen only
// where the SDK or `requestJson` is reached through a static default or named import of
// `config/api/client`: a re-export under another name or a dynamic import is still invisible, and
// the last spec below fails on a namespace import rather than leaving this note to carry it.

// `limit` resolves through one import hop to a module-level numeric literal, so a computed one
// reads as unresolvable, which fails rather than passes. Nothing here checks `select` or
// `populate`; those are their own clause of the same rule.

const CLIENT_MODULE = 'config/api/client'
const PAGINATE_MODULE = 'config/api/paginate'
const FETCH_MODULE = 'config/api/fetch'

/**
 * SahajCloud's `MAX_CLIENT_LIMIT` (sydevs/SahajCloud#890). Over it is a 400, not a truncation.
 *
 * Its sibling `MAX_CLIENT_PAGE` of 10000 has no check here: a `page` must vary per call to pass at
 * all, and `MAX_PAGE_WALK` bounds the walk two orders of magnitude below that ceiling, so no
 * assertion on it could ever fail. `paginate.ts` dropped the same constant for the same reason.
 */
const MAX_CLIENT_LIMIT = 2000

/**
 * The custom endpoints `requestJson` reads, split by whether the response is a collection list.
 *
 * The AST cannot tell one from the other — both are a path string — so they are held here the way
 * `href.test.ts` holds `GATED_ANCHORS`, and an unlisted GET fails rather than being guessed at.
 */
const PAGINATED_READS = ['/events/geojson']
const SINGLE_RECORD_READS = ['/clients/me']

/**
 * `client.ts` constructs the SDK and owns the one generic `sdk.request` wrapper, whose argument is
 * its caller's options object — there is nothing at that site to inspect. The count below is what
 * keeps a second read from hiding here.
 */
const CLIENT_WRAPPER_REQUESTS = 1

// A declaration has no call sites, and the generated SahajCloud types are thousands of lines of
// them — the slowest thing under `src/` to parse. Scanning the other 255 files costs ~0.7s
// (measured 2026-10-11).
const sources = sourceFiles({ includeDeclarations: false, includeGeneratedTypes: false })

const parsed = new Map(sources.map((path) => [path, parseSource(path)]))

/** `'./client'` from `config/api/fetch.ts`, or `'@/config/api/client'` from anywhere, both resolve here. */
const resolveSpecifier = (fromPath: string, specifier: string): string => {
  if (specifier.startsWith('@/')) return specifier.slice(2)
  if (!specifier.startsWith('.')) return specifier

  return join(dirname(fromPath), specifier).split(sep).join('/')
}

type Bindings = {
  /** The shared `PayloadSDK` instance's local name — a default import, or its own declaration in `client.ts`. */
  sdk?: string
  requestJson?: string
  readAllPages?: string
  walkSort?: string
  /** A namespace import of the client module, which would reach the SDK under a name this cannot follow. */
  namespaced?: boolean
}

const bindingsOf = (source: ts.SourceFile, path: string): Bindings => {
  const bindings: Bindings = {}

  for (const statement of source.statements) {
    if (!ts.isImportDeclaration(statement) || !ts.isStringLiteral(statement.moduleSpecifier)) {
      continue
    }

    const module = resolveSpecifier(path, statement.moduleSpecifier.text)
    const clause = statement.importClause

    if (!clause) continue

    if (module === CLIENT_MODULE && clause.name) bindings.sdk = clause.name.text

    if (
      module === CLIENT_MODULE &&
      clause.namedBindings &&
      ts.isNamespaceImport(clause.namedBindings)
    ) {
      bindings.namespaced = true
    }

    if (clause.namedBindings && ts.isNamedImports(clause.namedBindings)) {
      for (const element of clause.namedBindings.elements) {
        const imported = (element.propertyName ?? element.name).text

        // `import { default as sdk }` reaches the same instance as a default import.
        if (module === CLIENT_MODULE && imported === 'default') bindings.sdk = element.name.text

        if (module === CLIENT_MODULE && imported === 'requestJson') {
          bindings.requestJson = element.name.text
        }

        if (module === PAGINATE_MODULE && imported === 'readAllPages') {
          bindings.readAllPages = element.name.text
        }

        if (module === PAGINATE_MODULE && imported === 'walkSort') {
          bindings.walkSort = element.name.text
        }
      }
    }
  }

  // `client.ts` imports nothing from itself. Bind the instance it builds, so a read added there is
  // seen rather than silently exempt.
  if (path === `${CLIENT_MODULE}.ts`) {
    for (const statement of source.statements) {
      if (!ts.isVariableStatement(statement)) continue

      for (const declaration of statement.declarationList.declarations) {
        const { initializer, name } = declaration

        if (
          ts.isIdentifier(name) &&
          initializer &&
          ts.isNewExpression(initializer) &&
          initializer.expression.getText(source) === 'PayloadSDK'
        ) {
          bindings.sdk = name.text
        }
      }
    }
  }

  return bindings
}

/**
 * Module-level numeric constants, per file.
 *
 * Keyed by file rather than by name: `src/loader/literals.ts` duplicates values across the loader
 * seam on purpose, so two modules legitimately hold one name at two numbers.
 */
const constantsByFile = new Map<string, Map<string, number>>(
  [...parsed].map(([path, source]) => {
    const values = new Map<string, number>()

    for (const statement of source.statements) {
      if (!ts.isVariableStatement(statement)) continue

      for (const declaration of statement.declarationList.declarations) {
        const { initializer, name } = declaration

        if (ts.isIdentifier(name) && initializer && ts.isNumericLiteral(initializer)) {
          values.set(name.text, Number(initializer.text))
        }
      }
    }

    return [path, values]
  }),
)

/** Where a name in one file was imported from: `{ module, imported }`, by local name. */
const importsByFile = new Map<string, Map<string, { module: string; imported: string }>>(
  [...parsed].map(([path, source]) => {
    const bound = new Map<string, { module: string; imported: string }>()

    for (const statement of source.statements) {
      if (!ts.isImportDeclaration(statement) || !ts.isStringLiteral(statement.moduleSpecifier)) {
        continue
      }

      const module = resolveSpecifier(path, statement.moduleSpecifier.text)
      const named = statement.importClause?.namedBindings

      if (named && ts.isNamedImports(named)) {
        for (const element of named.elements) {
          bound.set(element.name.text, {
            module,
            imported: (element.propertyName ?? element.name).text,
          })
        }
      }
    }

    return [path, bound]
  }),
)

/** A module path as it appears in `parsed` (the keys carry an extension, an import specifier does not). */
const fileOf = (module: string): string | undefined =>
  [`${module}.ts`, `${module}.tsx`, `${module}/index.ts`].find((path) => parsed.has(path))

/** Resolves an identifier to a number through its own module, then through the module it came from. */
const constantIn = (path: string, name: string): number | undefined => {
  const local = constantsByFile.get(path)?.get(name)

  if (local !== undefined) return local

  const binding = importsByFile.get(path)?.get(name)
  const sourceFile = binding && fileOf(binding.module)

  return sourceFile ? constantsByFile.get(sourceFile)?.get(binding.imported) : undefined
}

const at = (source: ts.SourceFile, node: ts.Node, label: string): string => {
  const { line } = source.getLineAndCharacterOfPosition(node.getStart(source))

  return `${source.fileName}:${line + 1} ${label}`
}

const optionsOf = (call: ts.CallExpression): ts.ObjectLiteralExpression | undefined => {
  const [first] = call.arguments

  return first && ts.isObjectLiteralExpression(first) ? first : undefined
}

const propertyOf = (
  options: ts.ObjectLiteralExpression | undefined,
  key: string,
): ts.ObjectLiteralElementLike | undefined =>
  options?.properties.find((property) => property.name?.getText() === key)

const asObject = (expression: ts.Expression | undefined): ts.ObjectLiteralExpression | undefined =>
  expression && ts.isObjectLiteralExpression(expression) ? expression : undefined

const valueOf = (property: ts.ObjectLiteralElementLike | undefined): ts.Expression | undefined =>
  property && ts.isPropertyAssignment(property) ? property.initializer : undefined

/** A numeric literal, or an identifier that resolves to one. `undefined` means "could not tell". */
const asNumber = (expression: ts.Expression | undefined, path: string): number | undefined => {
  if (!expression) return undefined
  if (ts.isNumericLiteral(expression)) return Number(expression.text)
  if (ts.isIdentifier(expression)) return constantIn(path, expression.text)

  return undefined
}

const stringOf = (expression: ts.Expression | undefined): string | undefined =>
  expression && ts.isStringLiteral(expression) ? expression.text : undefined

/** Whether the call sits inside a callback passed to `readAllPages`. */
const insideWalk = (call: ts.Node, walkName: string | undefined): boolean => {
  if (!walkName) return false

  for (let node: ts.Node | undefined = call.parent; node; node = node.parent) {
    if (ts.isCallExpression(node) && node.expression.getText() === walkName) return true
  }

  return false
}

type Read = {
  site: string
  file: string
  /** `find` is a typed collection read. `request` is a custom endpoint, which only its path classifies. */
  kind: 'find' | 'request'
  /** `undefined` where the call passes something other than a string literal. */
  path?: string
  /** A `json` or `file` option, which is what makes a custom call a write rather than a read. */
  hasBody: boolean
  options?: ts.ObjectLiteralExpression
  inWalk: boolean
  walkSortName?: string
}

const collectReads = (): { reads: Read[]; wrapperSites: string[]; namespaced: string[] } => {
  const reads: Read[] = []
  const wrapperSites: string[] = []
  const namespaced: string[] = []

  for (const [path, source] of parsed) {
    const bindings = bindingsOf(source, path)

    if (bindings.namespaced) namespaced.push(path)
    if (!bindings.sdk && !bindings.requestJson) continue

    const visit = (node: ts.Node): void => {
      if (ts.isCallExpression(node)) {
        const callee = node.expression
        const isSdkMethod = (method: string): boolean =>
          ts.isPropertyAccessExpression(callee) &&
          callee.name.text === method &&
          ts.isIdentifier(callee.expression) &&
          callee.expression.text === bindings.sdk

        // `findByID` and `findGlobal` read one document and one global. Neither takes a `limit`,
        // so both are out of this inventory by construction, as are `mutate.ts`'s POSTs.
        if (isSdkMethod('find')) {
          reads.push({
            site: at(source, node, `${bindings.sdk}.find`),
            file: path,
            kind: 'find',
            hasBody: false,
            options: optionsOf(node),
            inWalk: insideWalk(node, bindings.readAllPages),
            walkSortName: bindings.walkSort,
          })
        }

        const isRequestJson = ts.isIdentifier(callee) && bindings.requestJson === callee.text

        if (isRequestJson || isSdkMethod('request')) {
          const options = optionsOf(node)

          if (!options) {
            // `client.ts`'s own wrapper forwards its caller's options object.
            wrapperSites.push(at(source, node, 'a forwarded options object'))
          } else {
            reads.push({
              site: at(source, node, isRequestJson ? `${bindings.requestJson}()` : 'sdk.request'),
              file: path,
              kind: 'request',
              hasBody: Boolean(propertyOf(options, 'json') ?? propertyOf(options, 'file')),
              path: stringOf(valueOf(propertyOf(options, 'path'))),
              options,
              inWalk: insideWalk(node, bindings.readAllPages),
              walkSortName: bindings.walkSort,
            })
          }
        }
      }

      ts.forEachChild(node, visit)
    }

    ts.forEachChild(source, visit)
  }

  return { reads, wrapperSites, namespaced }
}

const { reads, wrapperSites, namespaced } = collectReads()

const finds = reads.filter((read) => read.kind === 'find')
// A `method` classifies nothing here. The SDK sends `args` as the query string whatever the verb,
// so `data-layer.md`'s POST-as-GET is a read, and keeping only `'GET'` let one out of this
// inventory with no `limit`, no `page` and no walk. What separates a read from a write is the
// body: `json` or `file` is a write and nothing else is, which is how `mutate.ts`'s POSTs stay out.
const customReads = reads.filter((read) => read.kind === 'request' && !read.hasBody)

/**
 * Every claim the rule makes about one list read, as a list of violations. The `readAllPages` and
 * `walkSort` checks go beyond `limit` and `page`, and all four are visible from this one call
 * expression: `limit: 2000, page: 1` without a walk truncates silently above 2000 rows, and a walk
 * sorted by a non-unique key repeats and drops rows at every page boundary.
 */
const violationsOf = (read: Read): string[] => {
  const problems: string[] = []
  const { file, site } = read
  // `sdk.find` takes the query at the top level. `requestJson` carries it under `args`, beside the
  // `method` and `path` that say which endpoint it is.
  const query =
    read.kind === 'find' ? read.options : asObject(valueOf(propertyOf(read.options, 'args')))

  if (!query) {
    return [`${site}: the query is not an object literal here, so this spec cannot read it.`]
  }

  const limit = propertyOf(query, 'limit')
  const page = propertyOf(query, 'page')
  const pagination = propertyOf(query, 'pagination')
  const sort = propertyOf(query, 'sort')

  if (!limit) {
    problems.push(
      `${site}: sends no \`limit\`. An absent limit is not an unbounded read — Payload defaults it to 10, so this returns ten rows with every gate green.`,
    )
  } else {
    const value = asNumber(valueOf(limit), file)

    if (value === undefined) {
      problems.push(
        `${site}: \`limit\` is not a number this spec can resolve. Send \`CLIENT_PAGE_LIMIT\`, or a numeric literal.`,
      )
    } else if (value < 1 || value > MAX_CLIENT_LIMIT) {
      problems.push(
        `${site}: \`limit\` is ${value}. SahajCloud allows 1…${MAX_CLIENT_LIMIT}; 0 is Payload's unbounded sentinel and a client gets no unbounded read.`,
      )
    }
  }

  if (!page) {
    problems.push(`${site}: sends no \`page\`. Pass the page \`readAllPages\` hands its callback.`)
  } else {
    // A fixed `page` is the defect a present-and-in-range check waves through: the walk then asks
    // for the same page `totalPages` times and concatenates it, so the read duplicates rows rather
    // than paginating. Only a value that varies per call can be the page the walk is on.
    const value = asNumber(valueOf(page), file)

    if (value !== undefined) {
      problems.push(
        `${site}: \`page\` is the fixed value ${value}. Pass the page \`readAllPages\` hands its callback, or this read repeats one page.`,
      )
    }
  }

  if (pagination) {
    problems.push(
      `${site}: sends \`pagination\`. A client gets no unbounded read (SahajCloud#887, #889) — walk the pages instead.`,
    )
  }

  if (!read.inWalk) {
    problems.push(
      `${site}: is not inside a \`readAllPages\` callback, so it reads one page and calls it the whole set.`,
    )
  }

  const sortValue = valueOf(sort)

  if (
    !sortValue ||
    !ts.isCallExpression(sortValue) ||
    sortValue.expression.getText() !== read.walkSortName
  ) {
    problems.push(
      `${site}: does not sort through \`walkSort\`. A LIMIT/OFFSET walk needs a total order, and only \`id\` makes any key list total.`,
    )
  }

  return problems
}

/** The top-level names in `fetch.ts` that send a read with no `locale`. */
const localeFreeFetchers = (): string[] => {
  const path = `${FETCH_MODULE}.ts`
  const source = parsed.get(path)!
  const { sdk, requestJson } = bindingsOf(source, path)
  const names: string[] = []

  const visit = (node: ts.Node, fetcher: string): void => {
    if (ts.isCallExpression(node)) {
      const callee = node.expression.getText()
      const isRequestJson = callee === requestJson

      if (isRequestJson || callee.startsWith(`${sdk}.`)) {
        const options = optionsOf(node)
        const query = isRequestJson ? asObject(valueOf(propertyOf(options, 'args'))) : options

        if (!propertyOf(query, 'locale')) names.push(fetcher)
      }
    }

    ts.forEachChild(node, (child) => visit(child, fetcher))
  }

  for (const statement of source.statements) {
    const name = ts.isVariableStatement(statement)
      ? statement.declarationList.declarations[0].name.getText()
      : 'an unnamed statement'

    visit(statement, name)
  }

  return names
}

const RULE = 'docs/rules/data-layer.md, "SahajCloud query rules (enforced — 400 on violation)"'

describe('the SahajCloud collection-read inventory', () => {
  it('finds source files and the reads inside them (the walk itself must not silently break)', () => {
    expect(sources.length).toBeGreaterThan(100)
    // Against the imported constant, never `MAX_CLIENT_LIMIT`: the claim is that the resolver
    // still follows `fetch.ts`'s import hop to a number. Lowering the page size is a tuning
    // change, and it must not go red under a walker-health label.
    expect(constantIn('config/api/fetch.ts', 'CLIENT_PAGE_LIMIT')).toBe(CLIENT_PAGE_LIMIT)
    expect(finds.length).toBeGreaterThanOrEqual(1)
    expect(customReads.length).toBeGreaterThanOrEqual(2)
  })

  it('has every `sdk.find` call site reading in bounded, totally ordered pages', () => {
    const problems = finds.flatMap(violationsOf)

    expect(
      problems,
      `A collection read does not follow ${RULE}. Each line below names the file, the line and what to change:\n\n${problems.join('\n')}\n`,
    ).toEqual([])
  })

  it('has every custom endpoint read classified, and every list read among them paginated', () => {
    const unlisted = customReads
      .filter(
        (read) => !read.path || ![...PAGINATED_READS, ...SINGLE_RECORD_READS].includes(read.path),
      )
      .map(
        (read) =>
          `${read.site}: ${read.path ?? '(a path this spec cannot read)'} is in neither inventory. Decide which it is, then list it: PAGINATED_READS if it returns a collection list (and send \`limit\`, \`page\` and \`walkSort\` through \`readAllPages\`), SINGLE_RECORD_READS if it returns one record. A write belongs at neither — give it a \`json\` or \`file\` body.`,
      )

    expect(
      unlisted,
      `A custom SahajCloud read is not in this spec's inventory. Only this file can say which kind it is.\n\n${unlisted.join('\n')}\n`,
    ).toEqual([])

    const problems = customReads
      .filter((read) => read.path && PAGINATED_READS.includes(read.path))
      .flatMap(violationsOf)

    expect(
      problems,
      `A paginated custom endpoint does not follow ${RULE}.\n\n${problems.join('\n')}\n`,
    ).toEqual([])
  })

  it('keeps `requestJson`s own forwarding the only unreadable call site', () => {
    expect(
      wrapperSites,
      `A SahajCloud request forwards an options object this spec cannot read. Only \`requestJson\` in ${CLIENT_MODULE}.ts may. Give a new read a literal \`method\` and \`path\` at its own call site, where ${RULE} can be checked.\n\n${wrapperSites.join('\n')}\n`,
    ).toHaveLength(CLIENT_WRAPPER_REQUESTS)
  })

  // `applyRequestContext` sends the ACTIVE language for a read that names none, which can fill a
  // key naming another one (#694). So each such read is listed here, beside why it may.
  it('has every read naming its locale, bar the ones no language changes', () => {
    expect(
      localeFreeFetchers(),
      'A fetcher in `config/api/fetch.ts` sends no `locale`. Take it as a parameter from the contract whose key names it, or list the fetcher here if nothing it returns is localized.',
    ).toEqual([
      'getRegionShape', // An outline.
      'getClient', // Keyed per API key: its region `name` is a fallback in the boot language.
      'getAtlasConfig', // Settings, read before the language is known.
    ])
    expect(
      [...(importsByFile.get(`${FETCH_MODULE}.ts`)?.values() ?? [])],
      "`config/api/fetch.ts` imports `activeLocale`, the language on screen rather than the key's.",
    ).not.toContainEqual({ module: CLIENT_MODULE, imported: 'activeLocale' })
  })

  it('has nothing reaching the SDK under a name this inventory cannot follow', () => {
    expect(
      namespaced,
      `These files import \`${CLIENT_MODULE}\` as a namespace, which hides every read in them from this inventory — the blind-spot note at the top of this file depends on there being none. Import \`sdk\` and \`requestJson\` by name instead.\n\n${namespaced.join('\n')}\n`,
    ).toEqual([])
  })
})

/**
 * The wholesale caches, by the first member of their key.
 *
 * Each has ONE contract — key, fetcher and windows — declared beside its fetcher, which its loader
 * and every screen spread. A key spelled out anywhere else is a second definition of one cache
 * entry: it reads, and it states options of its own that React Query writes onto the shared entry.
 */
const WHOLESALE_KEYS = ['geojson', 'regions']

const wholesaleKeySites = (): string[] => {
  const sites: string[] = []

  for (const source of parsed.values()) {
    const visit = (node: ts.Node): void => {
      if (ts.isArrayLiteralExpression(node)) {
        const [first] = node.elements

        if (first && ts.isStringLiteralLike(first) && WHOLESALE_KEYS.includes(first.text)) {
          sites.push(at(source, node, `['${first.text}', …]`))
        }
      }

      ts.forEachChild(node, visit)
    }

    ts.forEachChild(source, visit)
  }

  return sites
}

describe('the wholesale cache keys', () => {
  it('are each spelled once, in the contract beside the fetcher', () => {
    const sites = wholesaleKeySites()
    const strays = sites.filter((site) => !site.startsWith('config/api/fetch.ts:'))

    expect(
      strays,
      `A wholesale cache key is written out where its contract should be spread. Use \`geojsonQuery(locale)\` or \`regionsQuery(locale)\` from \`@/config/api\`, adding only what is this reader's own (\`enabled\`, \`select\`), and its \`.queryKey\` for a cache write.\n\n${strays.join('\n')}\n`,
    ).toEqual([])
    // One declaration each, so a stray cannot hide as a second copy inside the contract's own file.
    expect(sites).toHaveLength(WHOLESALE_KEYS.length)
  })
})

/** The local names a file binds `useLocale()`'s own `locale` to. */
const screenLocaleNames = (source: ts.SourceFile): Set<string> => {
  const names = new Set<string>()

  const visit = (node: ts.Node): void => {
    if (
      ts.isVariableDeclaration(node) &&
      ts.isObjectBindingPattern(node.name) &&
      node.initializer &&
      ts.isCallExpression(node.initializer) &&
      ts.isIdentifier(node.initializer.expression) &&
      node.initializer.expression.text === 'useLocale'
    ) {
      for (const element of node.name.elements) {
        const property = element.propertyName ?? element.name

        if (
          ts.isIdentifier(property) &&
          property.text === 'locale' &&
          ts.isIdentifier(element.name)
        )
          names.add(element.name.text)
      }
    }

    ts.forEachChild(node, visit)
  }

  ts.forEachChild(source, visit)

  return names
}

/**
 * The one scan here that reaches a STORY, since a story seeds the keys a view then reads: the
 * harness hands its seed the served locale, so one reaching for `useLocale()` instead would seed a
 * key nothing reads. Every other scan in this file keeps the narrower set, which is its own
 * (`test-support/source-tree.ts`).
 */
const screenLocaleSources = (): ts.SourceFile[] => [
  ...parsed.values(),
  ...sourceFiles({ includeStories: true })
    .filter((path) => /\.stories\.tsx?$/.test(path))
    .map((path) => parseSource(path)),
]

const screenLocaleReads = (): string[] => {
  const sites: string[] = []

  for (const source of screenLocaleSources()) {
    const names = screenLocaleNames(source)

    if (!names.size) continue

    const named = (node: ts.Node) => ts.isIdentifier(node) && names.has(node.text)

    const visit = (node: ts.Node): void => {
      // Any `…Query(…)`, rather than a list of the eight there are: a ninth would pass a list by
      // vacuum. `clientQuery`, `atlasConfigQuery` and `answeredQuery` take no locale, so no call
      // site of theirs can match.
      if (
        ts.isCallExpression(node) &&
        ts.isIdentifier(node.expression) &&
        node.expression.text.endsWith('Query') &&
        node.arguments.some(named)
      ) {
        sites.push(at(source, node, `${node.expression.text}(…, the language on screen)`))
      }

      if (
        ts.isPropertyAssignment(node) &&
        node.name.getText(source) === 'queryKey' &&
        ts.isArrayLiteralExpression(node.initializer) &&
        node.initializer.elements.some(named)
      ) {
        sites.push(at(source, node, 'queryKey: [… , the language on screen]'))
      }

      ts.forEachChild(node, visit)
    }

    ts.forEachChild(source, visit)
  }

  return sites
}

// The locale a query key names must be the one the widget has resolved to SERVE, which
// `useServedLocale` answers — never the language on SCREEN, which reaches it a fetch later (#740).
// A read under the earlier one fills a second entry for the language the page is leaving, and a
// cache-only read under it misses in silence.
describe('a locale-keyed read', () => {
  it('takes the locale the widget serves, never the language on screen', () => {
    const sites = screenLocaleReads()

    expect(
      sites,
      `A locale-keyed query factory was handed \`useLocale()\`'s locale, which the boot reaches a fetch later than the locale it SERVES. Take the locale from \`useServedLocale\` (\`@/hooks/use-served-locale\`), and keep \`useLocale()\` for copy, formatting and \`lang\`.\n\n${sites.join('\n')}\n`,
    ).toEqual([])
  })
})
