import ts from 'typescript'

// What a component's source says about its props, for the controls no story sets up. Storybook
// reads prop types on the server, so `vite.config.ts` hands this to the browser at build time.
//
// ⚠ Storybook's own docgen record is NOT a substitute, and is not redundant either: `pnpm
// check:docs` reads it for the descriptions this file never parses. What it cannot answer, read
// off `build/services/core/docgen`: it flattens a union props type, so `required` names what only
// some callers pass (Button's `children`) and `mixed` loses the member whose type varies by
// branch; and it types a prop by NAME, so `opaque` cannot see that `AlertAction[]` holds an
// `onClick`. Everything else below — the defaults, the choices, `icon` and `onClose` — it serves.

/** What one component declares, as `prop-controls.ts` reads it in the browser. */
export type DeclaredProps = {
  /** It takes an `icon`; `or-false` where `false` draws none and leaving it out draws its own. */
  icon?: 'optional' | 'or-false'
  /** It can be dismissed: `onClose` is optional. */
  onClose?: true
  /** Its starting values: the signature's, and off for every optional flag. */
  defaults: Record<string, string | number | boolean>
  /** What every caller must pass: a story that leaves one out has a harness that supplies it. */
  required: string[]
  /** What no control can type: content, a DOM node, a date, a record that holds a handler. */
  opaque: string[]
  /** What takes more than one kind of value: text or a number, one answer or several. */
  mixed: string[]
  /** Its optional choices with no starting value: the control offers leaving each out. */
  choices: Record<string, string[]>
}

export const parseSource = (file: string, text: string) =>
  ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true)

const typeNamed = (source: ts.SourceFile, name: string) =>
  source.statements.find(
    (node): node is ts.TypeAliasDeclaration | ts.InterfaceDeclaration =>
      (ts.isTypeAliasDeclaration(node) || ts.isInterfaceDeclaration(node)) &&
      node.name.text === name,
  )

const findType = (sources: ts.SourceFile[], name: string) =>
  sources.map((source) => typeNamed(source, name)).find(Boolean)

type Member = { signature: ts.PropertySignature; inUnion: boolean; generics: string[] }

/**
 * The members a props type declares: its own, and those of every type it is built of by union or
 * intersection, looked up in its own file, the shared `atoms/props.ts` and the files beside it
 * that it imports. One found under a union belongs to some callers only.
 */
function ownMembers(
  node: ts.Node,
  sources: ts.SourceFile[],
  inUnion = false,
  found: Member[] = [],
  generics: string[] = [],
): Member[] {
  if (ts.isTypeAliasDeclaration(node) || ts.isInterfaceDeclaration(node)) {
    generics = node.typeParameters?.map((parameter) => parameter.name.text) ?? []
  }

  if (ts.isTypeLiteralNode(node) || ts.isInterfaceDeclaration(node)) {
    for (const signature of node.members.filter(ts.isPropertySignature)) {
      found.push({ signature, inUnion, generics })
    }
  } else if (ts.isUnionTypeNode(node) || ts.isIntersectionTypeNode(node)) {
    const within = inUnion || ts.isUnionTypeNode(node)

    node.types.forEach((part) => ownMembers(part, sources, within, found, generics))
  } else if (ts.isParenthesizedTypeNode(node) || ts.isTypeAliasDeclaration(node)) {
    ownMembers(node.type, sources, inUnion, found, generics)
  } else if (ts.isTypeReferenceNode(node)) {
    const named = findType(sources, node.typeName.getText())

    if (named) ownMembers(named, sources, inUnion, found)
  }

  return found
}

/** The values of a type written as text choices, here or under a name in `sources`. */
function choicesOf(type: ts.TypeNode | undefined, sources: ts.SourceFile[]): string[] | undefined {
  if (!type) return undefined
  if (ts.isParenthesizedTypeNode(type)) return choicesOf(type.type, sources)
  if (ts.isLiteralTypeNode(type)) {
    return ts.isStringLiteral(type.literal) ? [type.literal.text] : undefined
  }

  if (ts.isUnionTypeNode(type)) {
    const parts = type.types.map((part) => choicesOf(part, sources))

    return parts.every((part) => part !== undefined) ? parts.flat() : undefined
  }

  // `keyof typeof TABLE`: the keys of a table written out in one of `sources`.
  if (ts.isTypeOperatorNode(type) && ts.isTypeQueryNode(type.type)) {
    const name = type.type.exprName.getText()
    let table: ts.Expression | undefined

    for (const source of sources) {
      ts.forEachChild(source, function find(node): void {
        if (ts.isVariableDeclaration(node) && node.name.getText() === name) {
          table = node.initializer
        } else if (ts.isVariableStatement(node) || ts.isVariableDeclarationList(node)) {
          ts.forEachChild(node, find)
        }
      })
    }

    if (table && ts.isAsExpression(table)) table = table.expression

    return table && ts.isObjectLiteralExpression(table)
      ? table.properties.flatMap((property) => (property.name ? [property.name.getText()] : []))
      : undefined
  }

  if (!ts.isTypeReferenceNode(type)) return undefined

  const named = findType(sources, type.typeName.getText())

  return named && ts.isTypeAliasDeclaration(named) ? choicesOf(named.type, sources) : undefined
}

const LITERALS = /^\s*(['"][^'"]*['"]\s*\|?\s*)+$/
const KINDS = /^(string|number|boolean|.+\[\])$/

/** A type written as two kinds of value, such as `number | string` or `string | string[]`. */
const twoKinds = (type: string) =>
  new Set(
    type
      .split('|')
      .map((part) => part.trim())
      .filter((part) => KINDS.test(part))
      .map((part) => (part.endsWith('[]') ? 'list' : part)),
  ).size > 1

// A type naming any of these holds something a person cannot type into a control.
const OPAQUE = /\b(ReactNode|ReactElement|HTMLElement|Element|Date|RefObject)\b/

/** A type named in `sources`, or a list of it, that holds a function. */
function holdsFunction(type: ts.TypeNode | undefined, sources: ts.SourceFile[]): boolean {
  if (!type) return false
  if (ts.isArrayTypeNode(type)) return holdsFunction(type.elementType, sources)
  if (!ts.isTypeReferenceNode(type)) return false

  const named = findType(sources, type.typeName.getText())

  return !!named && named.getText().includes('=>')
}

/** The starting values a component writes in its own signature: `size = 'md'`. */
function signatureDefaults(source: ts.SourceFile, name: string) {
  const defaults: DeclaredProps['defaults'] = {}
  let done = false

  const visit = (node: ts.Node, inside: boolean): void => {
    if (done) return

    const here =
      inside ||
      ((ts.isFunctionDeclaration(node) || ts.isVariableDeclaration(node)) &&
        node.name?.getText() === name)
    const pattern = ts.isFunctionLike(node) ? node.parameters[0]?.name : undefined

    if (here && pattern && ts.isObjectBindingPattern(pattern)) {
      for (const element of pattern.elements) {
        const value = element.initializer

        if (!value) continue

        const prop = (element.propertyName ?? element.name).getText().replace(/^['"]|['"]$/g, '')

        if (ts.isStringLiteralLike(value)) defaults[prop] = value.text
        else if (ts.isNumericLiteral(value)) defaults[prop] = Number(value.text)
        else if (value.kind === ts.SyntaxKind.TrueKeyword) defaults[prop] = true
        else if (value.kind === ts.SyntaxKind.FalseKeyword) defaults[prop] = false
      }

      done = true

      return
    }

    ts.forEachChild(node, (child) => visit(child, here))
  }

  visit(source, false)

  return defaults
}

// A flag left out is off, so its control starts at off. ⚠ Never the state a component holds
// itself while nobody passes it (set, these would pin it), nor an attribute no control shows.
const NOT_FILLED = /^(checked|open|value|type|aria-.*|data-.*)$/

/**
 * Read from `<Name>Props` and `<Name>`'s own signature; `shared` is `atoms/props.ts`, `beside`
 * the files next to the component that it imports.
 */
export function declaredProps(
  component: string,
  source: ts.SourceFile,
  shared: ts.SourceFile,
  beside: ts.SourceFile[] = [],
): DeclaredProps {
  const props = typeNamed(source, `${component}Props`)
  const sources = [source, shared, ...beside]
  const entry: DeclaredProps = {
    defaults: {},
    required: [],
    opaque: [],
    mixed: [],
    choices: {},
  }
  const typed = new Map<string, string>()

  for (const { signature: member, inUnion, generics } of props ? ownMembers(props, sources) : []) {
    const prop = member.name.getText().replace(/^['"]|['"]$/g, '')
    const type = member.type?.getText() ?? ''
    const before = typed.get(prop) ?? type
    // One caller's type differs from another's: a different type, or a parameter each fills in.
    // Two sets of literals are one choice list, which Storybook already draws.
    const varies =
      inUnion &&
      (generics.includes(type) ||
        (before !== type && !(LITERALS.test(before) && LITERALS.test(type))))

    typed.set(prop, type)
    if ((varies || twoKinds(type)) && !entry.mixed.includes(prop)) entry.mixed.push(prop)

    if (!member.questionToken && !inUnion) entry.required.push(prop)
    if (
      (OPAQUE.test(type) || holdsFunction(member.type, sources)) &&
      !entry.opaque.includes(prop)
    ) {
      entry.opaque.push(prop)
    }

    if (prop === 'icon' && type.startsWith('IconType')) {
      entry.icon = type.endsWith('| false') ? 'or-false' : 'optional'
    }

    if (prop === 'onClose' && member.questionToken) entry.onClose = true
    if (type === 'boolean' && member.questionToken) entry.defaults[prop] = false

    const choices = member.questionToken && !inUnion ? choicesOf(member.type, sources) : undefined

    if (choices) entry.choices[prop] = choices
  }

  Object.assign(entry.defaults, signatureDefaults(source, component))

  for (const prop of Object.keys(entry.defaults)) {
    delete entry.choices[prop]
    if (NOT_FILLED.test(prop)) delete entry.defaults[prop]
  }

  return entry
}
