#!/usr/bin/env node
/**
 * Holds "everything public has a caller in the app". For each library component (one with a
 * stories file) it reports a prop nobody passes, a choice of a string-literal prop nobody passes,
 * a seam (`initial…`) an app file passes, and a component nobody draws. It reads the TypeScript
 * program, not the Storybook build, so it needs no build.
 *
 * A use is a JSX attribute on the component, a property of an object literal typed as its props,
 * or a spread. A story, a spec, a mock, a test-support file or the component's own file is no
 * caller. A shared prop is kept whole (`docs/component-rules.md`, Props 1 and 5): one from
 * `atoms/props.ts`, and the looks `color` and `size`, whose values `pnpm check:docs` holds.
 *
 * ⚠ `pnpm knip` does not cover this. Knip's unit is an export: a prop, a choice value or a
 * story-only seam lives inside one that every app file still imports. Measured — a `probeOnly?:
 * boolean` added to `ChipProps` left knip silent and was named here at once.
 */
import { dirname, join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

import ts from 'typescript'

const HERE = dirname(fileURLToPath(import.meta.url))
const SHARED_PROPS = 'src/components/atoms/props.ts'

/**
 * The cases judged legitimate, each `Component.prop` (or `Component`) with its reason.
 * The check also refuses an entry that no longer matches a finding.
 */
export const ALLOWED = /** @type {Record<string, string>} */ ({
  'MapMarker.count':
    'MapMarker previews the art `markers.ts` registers with Mapbox; the map draws a counted bubble through a layer, where no JSX passes it',
  'MapMarker.shape': 'the map draws a bubble through a layer, as above',
  'MapMarker.icon': 'the map draws the online and evening glyphs through a layer, as above',
  Drawer: 'the surface for a place in the URL-driven stack, which the app has one of',
  Switch: 'kept apart from Checkbox by meaning: a setting that applies at once',
})

/** The looks every component shares: an unused one stays, so the set reads the same everywhere. */
const LOOKS = ['color', 'size']

const SKIPPED_NAMES = ['className', 'children', 'ref', 'id', 'name', 'key']

/** @param {string} name */
export const isSkippedProp = (name) => SKIPPED_NAMES.includes(name) || /^(aria|data)-/.test(name)

/** @param {string} name */
export const isSeam = (name) => /^initial[A-Z]/.test(name)

/** @param {string} path A path relative to the repo root, with `/` separators. */
export const isCaller = (path) =>
  !/\.(stories|test|spec)\.tsx?$/.test(path) &&
  !/^(src\/(mocks|storybook|test-support)|\.storybook)\//.test(path)

/** @param {string} root */
function createProject(root) {
  const configPath = join(root, 'tsconfig.json')
  const config = ts.readConfigFile(configPath, ts.sys.readFile)
  const parsed = ts.parseJsonConfigFileContent(config.config, ts.sys, root)
  const host = {
    getScriptFileNames: () => parsed.fileNames,
    getScriptVersion: () => '0',
    getScriptSnapshot: (file) => {
      const text = ts.sys.readFile(file)
      return text === undefined ? undefined : ts.ScriptSnapshot.fromString(text)
    },
    getCurrentDirectory: () => root,
    getCompilationSettings: () => parsed.options,
    getDefaultLibFileName: ts.getDefaultLibFilePath,
    fileExists: ts.sys.fileExists,
    readFile: ts.sys.readFile,
    readDirectory: ts.sys.readDirectory,
    directoryExists: ts.sys.directoryExists,
    getDirectories: ts.sys.getDirectories,
    realpath: ts.sys.realpath,
  }
  const service = ts.createLanguageService(host, ts.createDocumentRegistry())
  const program = /** @type {ts.Program} */ (service.getProgram())

  return { service, program, checker: program.getTypeChecker() }
}

/** @param {ts.SourceFile} file @param {number} pos */
function nodeAt(file, pos) {
  let found = /** @type {ts.Node} */ (file)
  const visit = (node) => {
    if (pos >= node.getStart(file) && pos < node.getEnd()) {
      found = node
      ts.forEachChild(node, visit)
    }
  }
  ts.forEachChild(file, visit)
  return found
}

/** The string literals an expression can take, or null when it is anything else. */
function literalsOf(expression) {
  if (!expression) return null
  let node = expression
  while (
    ts.isParenthesizedExpression(node) ||
    ts.isAsExpression(node) ||
    ts.isSatisfiesExpression(node)
  )
    node = node.expression
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return [node.text]
  if (ts.isConditionalExpression(node)) {
    const whenTrue = literalsOf(node.whenTrue)
    const whenFalse = literalsOf(node.whenFalse)
    return whenTrue && whenFalse ? [...whenTrue, ...whenFalse] : null
  }
  return null
}

/** @param {ts.Node} node */
const insideImportOrExport = (node) => {
  for (let up = node.parent; up; up = up.parent)
    if (ts.isImportDeclaration(up) || ts.isExportDeclaration(up) || ts.isExportAssignment(up))
      return true
  return false
}

/**
 * Every finding on the project at `root`.
 *
 * @param {string} root The repo root, holding `tsconfig.json`.
 * @param {{ allowed?: Record<string, string> }} [options]
 */
export function analyze(root, { allowed = ALLOWED } = {}) {
  const { service, program, checker } = createProject(root)
  const rel = (file) => relative(root, file).split(sep).join('/')
  const resolve = (symbol) =>
    symbol && symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol
  const source = (name) => /** @type {ts.SourceFile} */ (program.getSourceFile(name))
  /** @param {any} declaration */
  const place = (declaration) => {
    const file = declaration.getSourceFile()
    const line = file.getLineAndCharacterOfPosition(declaration.name.getStart(file)).line + 1
    return `${rel(file.fileName)}:${line}`
  }

  const stories = program
    .getSourceFiles()
    .map((file) => rel(file.fileName))
    .filter((path) =>
      /^src\/components\/(atoms|molecules|organisms)\/[^/]+\/[^/]+\.stories\.tsx$/.test(path),
    )

  const components = []
  for (const story of stories) {
    const [, tier, folder, name] =
      /^src\/components\/([^/]+)\/([^/]+)\/([^/]+)\.stories\.tsx$/.exec(story) ?? []
    const file = program.getSourceFile(join(root, `src/components/${tier}/${folder}/${name}.tsx`))
    const module = file && checker.getSymbolAtLocation(file)
    const symbol = module && checker.getExportsOfModule(module).find((s) => s.name === name)
    if (symbol)
      components.push({
        name,
        tier,
        file,
        symbol: resolve(symbol),
        dir: `src/components/${tier}/${folder}/`,
      })
  }

  // Every spread into a JSX element, once, by the component it feeds.
  const spreads = new Map()
  for (const file of program.getSourceFiles()) {
    const path = rel(file.fileName)
    if (path.startsWith('..') || path.includes('node_modules/') || !isCaller(path)) continue
    const visit = (node) => {
      if (ts.isJsxSpreadAttribute(node)) {
        const tag = node.parent.parent.tagName
        const target = resolve(checker.getSymbolAtLocation(tag))
        if (target) {
          const list = spreads.get(target) ?? []
          list.push({
            path,
            props: checker.getPropertiesOfType(checker.getTypeAtLocation(node.expression)),
          })
          spreads.set(target, list)
        }
      }
      ts.forEachChild(node, visit)
    }
    visit(file)
  }

  const libraryTags = new Set(components.map((c) => c.symbol))
  /** @type {Record<'unusedProps' | 'unusedValues' | 'noCaller' | 'oneCaller' | 'seams', any[]>} */
  const found = { unusedProps: [], unusedValues: [], noCaller: [], oneCaller: [], seams: [] }
  let propsRead = 0

  for (const component of components) {
    const { name, file, symbol } = component
    const type = checker.getTypeOfSymbolAtLocation(symbol, file)
    const parameter = type.getCallSignatures()[0]?.getParameters()[0]
    const propsType =
      parameter && checker.getNonNullableType(checker.getTypeOfSymbolAtLocation(parameter, file))
    const properties = propsType
      ? (checker.getAugmentedPropertiesOfType?.(propsType) ??
        checker.getPropertiesOfType(propsType))
      : []
    const ownDeclarations = (propsType?.aliasSymbol ?? propsType?.symbol)?.declarations ?? []
    const defaults = new Map()
    const declared = /** @type {any} */ (symbol.valueDeclaration)
    const initializer = ts.isVariableDeclaration(declared) ? declared.initializer : declared
    const functionNode = ts.isCallExpression(initializer) ? initializer.arguments[0] : initializer
    const parameterNode =
      functionNode && ts.isFunctionLike(functionNode) ? functionNode.parameters[0] : undefined
    if (parameterNode && ts.isObjectBindingPattern(parameterNode.name))
      for (const element of parameterNode.name.elements)
        defaults.set(
          (element.propertyName ?? element.name).getText(),
          literalsOf(element.initializer),
        )

    for (const property of properties) {
      const propName = property.name
      const declarations = (property.declarations ?? []).filter(
        (d) => !rel(d.getSourceFile().fileName).includes('node_modules/'),
      )
      if (declarations.length === 0 || isSkippedProp(propName)) continue
      if (declarations.some((d) => rel(d.getSourceFile().fileName) === SHARED_PROPS)) continue
      const declaration = /** @type {any} */ (declarations[0])
      const where = place(declaration)
      propsRead += 1

      const uses = []
      const referenced = service.findReferences(
        declaration.getSourceFile().fileName,
        declaration.name.getStart(),
      )
      for (const reference of (referenced ?? []).flatMap((r) => r.references)) {
        const path = rel(reference.fileName)
        if (reference.isDefinition || !isCaller(path) || reference.fileName === file.fileName)
          continue
        const node = nodeAt(source(reference.fileName), reference.textSpan.start)
        const parent = node.parent
        if (!parent) continue
        if (ts.isJsxAttribute(parent) && parent.name === node) {
          const target = resolve(checker.getSymbolAtLocation(parent.parent.parent.tagName))
          if (target !== symbol && libraryTags.has(target)) continue
          uses.push({
            path,
            values: literalsOf(
              /** @type {any} */ (parent.initializer)?.expression ?? parent.initializer,
            ),
          })
        } else if (
          (ts.isPropertyAssignment(parent) && parent.name === node) ||
          ts.isShorthandPropertyAssignment(parent)
        ) {
          const contextual = checker.getContextualType(parent.parent)
          const matches = (contextual?.isUnion() ? contextual.types : [contextual]).some(
            (t) =>
              t && (t === propsType || (t.aliasSymbol && t.aliasSymbol === propsType?.aliasSymbol)),
          )
          if (!matches && !declaredIn(declaration, ownDeclarations)) continue
          uses.push({
            path,
            values: ts.isPropertyAssignment(parent) ? literalsOf(parent.initializer) : null,
          })
        }
      }
      for (const spread of spreads.get(symbol) ?? []) {
        const passed = spread.props.find(
          (p) => p.name === propName && !p.declarations?.some((d) => d === declaration),
        )
        if (passed && spread.path !== rel(file.fileName)) {
          uses.push({ path: spread.path, values: null })
        }
      }

      if (isSeam(propName)) {
        for (const path of new Set(uses.map((u) => u.path)))
          found.seams.push({ component: name, prop: propName, where, path })
        continue
      }
      if (LOOKS.includes(propName)) continue
      if (uses.length === 0) {
        found.unusedProps.push({ component: name, prop: propName, where })
        continue
      }

      const sharedType = (
        declaration.type ? [declaration.type, ...allNodes(declaration.type)] : []
      ).some((node) => {
        if (!ts.isTypeReferenceNode(node)) return false
        const target = resolve(checker.getSymbolAtLocation(node.typeName))
        return target?.declarations?.some((d) => rel(d.getSourceFile().fileName) === SHARED_PROPS)
      })
      const declared = checker.getNonNullableType(checker.getTypeOfSymbol(property))
      const choices = declared.isUnion() ? declared.types : []
      if (
        sharedType ||
        choices.length < 2 ||
        !choices.every((t) => t.isStringLiteral()) ||
        uses.some((u) => !u.values)
      )
        continue
      const passedValues = new Set([
        ...uses.flatMap((u) => u.values),
        ...(defaults.get(propName) ?? []),
      ])
      const missing = choices.map((t) => t.value).filter((v) => !passedValues.has(v))
      if (missing.length > 0)
        found.unusedValues.push({ component: name, prop: propName, where, values: missing })
    }

    // A part its own folder's component draws is in use, where the app draws that component.
    const drawn = new Set()
    const callers = new Set()
    const referenced = service.findReferences(file.fileName, declared.name.getStart())
    for (const reference of (referenced ?? []).flatMap((r) => r.references)) {
      const path = rel(reference.fileName)
      if (reference.isDefinition || !isCaller(path) || reference.fileName === file.fileName)
        continue
      const node = nodeAt(source(reference.fileName), reference.textSpan.start)
      if (insideImportOrExport(node)) continue
      drawn.add(path)
      if (!path.startsWith(component.dir)) callers.add(path)
    }
    if (drawn.size === 0) found.noCaller.push({ component: name, where: place(declared) })
    else if (component.tier === 'atoms' && callers.size < 2)
      found.oneCaller.push({
        component: name,
        where: place(declared),
        path: [...callers][0] ?? [...drawn][0],
      })
  }

  const keyOf = (f) => (f.prop ? `${f.component}.${f.prop}` : f.component)
  const matched = new Set()
  const kept = (list) =>
    list.filter((f) => {
      if (!(keyOf(f) in allowed)) return true
      matched.add(keyOf(f))
      return false
    })
  const findings = {
    unusedProps: kept(found.unusedProps),
    unusedValues: kept(found.unusedValues),
    seams: kept(found.seams),
    noCaller: kept(found.noCaller),
    oneCaller: kept(found.oneCaller),
    staleAllowed: /** @type {string[]} */ ([]),
  }
  findings.staleAllowed = Object.keys(allowed).filter((key) => !matched.has(key))

  return { components: components.length, propsRead, findings }
}

/** @param {ts.Node} node @param {ts.Node[]} outer */
const declaredIn = (node, outer) => {
  for (let up = node.parent; up; up = up.parent) if (outer.includes(up)) return true
  return false
}

/** @param {ts.Node} node */
function allNodes(node) {
  const out = []
  const visit = (child) => {
    out.push(child)
    ts.forEachChild(child, visit)
  }
  ts.forEachChild(node, visit)
  return out
}

/** @param {ReturnType<typeof analyze>['findings']} findings */
export function formatFindings(findings) {
  const lines = []
  const byComponent = (list) => [
    ...list
      .reduce(
        (groups, f) => groups.set(f.component, [...(groups.get(f.component) ?? []), f]),
        new Map(),
      )
      .entries(),
  ]
  const section = (title, list, describe) => {
    if (list.length === 0) return
    lines.push(title)
    for (const [component, items] of byComponent(list)) {
      lines.push(`  ${component}`)
      for (const item of items) lines.push(`    ${item.where}  ${describe(item)}`)
    }
  }
  section('Props nobody passes:', findings.unusedProps, (f) => f.prop)
  section(
    'Values of a choice nobody passes:',
    findings.unusedValues,
    (f) => `${f.prop}: ${f.values.join(', ')}`,
  )
  section('Seams an app file passes:', findings.seams, (f) => `${f.prop} in ${f.path}`)
  section('Components nobody draws:', findings.noCaller, () => 'no caller outside its folder')
  section(
    'Atoms with one caller: make it private to that caller:',
    findings.oneCaller,
    (f) => `only ${f.path}`,
  )
  if (findings.staleAllowed.length > 0)
    lines.push(
      'ALLOWED entries that match no finding:',
      ...findings.staleAllowed.map((k) => `  ${k}`),
    )
  return lines
}

function main() {
  const { components, propsRead, findings } = analyze(join(HERE, '..'))
  const count = Object.values(findings).reduce((sum, list) => sum + list.length, 0)

  if (count > 0) console.error(formatFindings(findings).join('\n'))
  console.log(`${components} components, ${propsRead} props read, ${count} finding(s).`)
  process.exit(count > 0 ? 1 : 0)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main()
