/**
 * The lint half of `docs/component-rules.md`: `no-restricted-syntax` entries by the kind of file
 * they hold, and the prop order. ⚠ Imports nothing and names no path, on purpose: SahajAtlasWeb
 * owns this file and the loop's contract sync copies it to WeMeditateWeb, where each repo's own
 * `eslint.config.js` decides which files a list covers.
 */
const RULES = 'docs/component-rules.md'

const said = (rule, message) => `${message} (${RULES}, ${rule}).`

// A component's props: a named `…Props` type, or the type written on a destructured parameter.
const PROPS_SCOPES = [
  'TSTypeAliasDeclaration[id.name=/Props$/]',
  'TSInterfaceDeclaration[id.name=/Props$/]',
  'ObjectPattern > TSTypeAnnotation',
]

const prop = (match) =>
  PROPS_SCOPES.map((scope) => `${scope} TSPropertySignature${match}`).join(', ')

/** Rules 2 and 4, 7 and 8: how a prop is named and typed. For every file that declares props. */
export const PROP_NAMES = [
  {
    selector: prop('[key.name=/^(is|has|show|should|can)[A-Z]/]'),
    message: said('Props 2', 'A boolean is a bare adjective: `loading`, not `isLoading`'),
  },
  {
    selector: prop('[key.name=/^on(Value|Checked|Pressed)Change$/]'),
    message: said('Props 2', 'An input reports its value through `onChange(value)`'),
  },
  {
    selector: prop(' > TSTypeAnnotation > TSUnionType > TSNullKeyword'),
    message: said('Props 4', 'An optional prop is left out (`name?: string`), never `| null`'),
  },
  {
    selector: prop('[key.name=/^icon(Size|Color|Stroke|StrokeWidth)$/]'),
    message: said('Props 7', 'A component draws its own icon: size one with the `icon:` variant'),
  },
  {
    selector: prop('[key.name=/^(close|dismiss|sr|loading|remove|clear)(Label|Text)$/]'),
    message: said('Props 8', 'A word that is the same at every call site is the component’s own'),
  },
]

/** Rule 6. For components, where a control and an agent read the prop. */
export const TEXT_PROPS = [
  {
    selector: prop(
      '[key.name=/^(title|description|label|text|placeholder|help|hint|error|warning)$/] > TSTypeAnnotation :matches(TSTypeReference[typeName.name=/^React(Node|Element)$/], TSQualifiedName[right.name=/^React(Node|Element)$/])',
    ),
    message: said('Props 6', 'Text is a `string`; anything richer is `children`'),
  },
]

/** Rule 5. Not for the file that declares the shared types. */
export const SHARED_SHAPES = [
  {
    selector: prop('[key.name=/^(defaultValue|defaultChecked|defaultOpen|onOpenChange)$/]'),
    message: said('Props 5', 'Take `ValueProps`, `CheckedProps` or `OpenProps` whole'),
  },
  {
    selector: prop('[key.name="options"]:not(:has(TSTypeReference[typeName.name="ChoiceOption"]))'),
    message: said('Props 5', 'A list of choices is `options: ChoiceOption[]`'),
  },
]

/** Rule 3. For every file that draws a component. */
export const FLAGS_OFF = [
  {
    // A component is the function with a capital: a helper's options are its own business.
    selector:
      ':matches(FunctionDeclaration[id.name=/^[A-Z]/], VariableDeclarator[id.name=/^[A-Z]/] > ArrowFunctionExpression) > ObjectPattern.params > Property > AssignmentPattern > Literal[value=true]',
    message: said('Props 3', 'A flag left out is off: name it for the uncommon state'),
  },
  {
    selector:
      'CallExpression[callee.name="tv"] > ObjectExpression > Property[key.name="defaultVariants"]',
    message: said(
      'Props 3',
      'A default is written in the function signature, where the library reads it',
    ),
  },
  {
    selector:
      'CallExpression[callee.name="tv"] > ObjectExpression > Property[key.name="variants"] > ObjectExpression > Property[key.name=/^(is|has|show)[A-Z]/]',
    message: said('Props 2', 'A variant is named like the prop it styles: a bare adjective'),
  },
]

/** Rules 4 and 7, at a call site. For app code and stories alike. */
export const CALL_SITES = [
  {
    selector: 'JSXAttribute[name.name="icon"] > JSXExpressionContainer > JSXElement',
    message: said('Props 7', 'Pass the icon as a component: `icon={Check}`'),
  },
  {
    selector: 'JSXAttribute[name.name="target"] Literal[value="_blank"]',
    message: said('Props 4', '`external` on the link opens a new tab, with its `rel` and arrow'),
  },
]

/** Stories rule 3. For story files. */
export const STORIES = [
  {
    selector: 'Property[key.name="argTypes"]',
    message: said(
      'Stories 3',
      'Fix the control in the component’s props or the shared control code; else disable this line with the reason after `--`',
    ),
  },
]

const KEEP = (name, pattern) => ({ groupName: name, elementNamePattern: pattern })

/**
 * Rule 11, as `perfectionist/sort-object-types` and `sort-interfaces` options: groups in order,
 * and no order inside one. Whatever matches nothing is content, and leads.
 */
export const PROP_ORDER = [
  {
    useConfigurationIf: { declarationMatchesPattern: 'Props$' },
    type: 'unsorted',
    groups: [
      'unknown',
      'look',
      'value',
      'default',
      'change',
      'blur',
      'flag',
      'callback',
      'identity',
      'className',
      'ref',
      'seam',
    ],
    customGroups: [
      KEEP('look', '^(color|variant|size|radius)$'),
      KEEP('value', '^(value|checked|open)$'),
      KEEP('default', '^default[A-Z]'),
      KEEP('change', '^(onChange|onOpenChange)$'),
      KEEP('blur', '^onBlur$'),
      KEEP('identity', '^(id|name|role|aria-.+|data-.+)$'),
      KEEP('className', '[cC]lassName$'),
      KEEP('seam', '^initial[A-Z]'),
      KEEP('ref', '^ref$'),
      KEEP('callback', '^on[A-Z]'),
      { groupName: 'flag', elementValuePattern: '^boolean$' },
    ],
  },
  // Every other type keeps the order it was written in.
  { type: 'unsorted' },
]
