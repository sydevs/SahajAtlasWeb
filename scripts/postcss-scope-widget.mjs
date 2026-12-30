import selectorParser from 'postcss-selector-parser'

/**
 * A PostCSS pass that pins every rule this repo emits to the widget's scope class (#91).
 * `src/components/AGENTS.md` owns why, now the embed is behind a shadow boundary (#236): the prefix
 * confines nothing, and what survives is the COLLAPSE of `:root`, `html`, `body`, `:host` and the
 * theme classes onto `.sy-atlas`, the only thing defining the theme tokens there. It runs LAST in
 * `postcss.config.js` and refuses to emit an unscoped selector.
 *
 * The scope class sits on the widget's theme-root wrapper (`src/Widget.tsx`), on `<html>` for the
 * standalone build and from the Storybook decorator. Keep it in sync with `WIDGET_SCOPE_CLASS` in
 * `src/lib/scope.ts`.
 */
export const WIDGET_SCOPE = 'sy-atlas'

// Selectors that address the document root. Inside the widget there is no
// document to own — the theme-root wrapper plays that part. So these
// collapse onto the scope class, instead of nesting under it. `:host`
// appears in Tailwind's own Preflight (`html, :host`).
const ROOT_SELECTORS = new Set([':root', 'html', 'body', ':host'])

// The light and dark classes live on the SAME element as the scope class, the theme root, so a
// rule whose whole selector is one of them must compound onto the scope, not descend from it.
// Radix Colors' dark files use exactly this shape (`.dark, .dark-theme { --gray-1: … }`), and so
// do our own brand-default blocks in globals.css.
//
// `light` and `dark` are OURS — the classes `applyTheme` writes (src/hooks/use-theme.ts);
// `light-theme` and `dark-theme` come from Radix Colors. Exported so the spec can pin the first
// pair against the theme module: rename one without updating this set and the palette block
// silently descends instead of compounding, with no other gate to catch it.
export const THEME_CLASSES = new Set(['light', 'light-theme', 'dark', 'dark-theme'])

// One parser instance for the whole run. `selectorParser()` builds a
// fresh Processor on every call. This pass runs once per selector, across
// a few thousand selectors per build, and again on every dev-server CSS
// edit.
const parser = selectorParser()

/**
 * The prefix, wrapped in `:where()` so it contributes ZERO specificity. A bare `.sy-atlas` would
 * raise every rule by one class, Preflight included, and that then outranks third-party CSS a
 * library injects at RUNTIME, which this pass never sees: scoped Preflight `.sy-atlas input`
 * (0,1,1) beat Mapbox's geocoder `.mbx…--Input { padding: 0 40px }` (0,1,0) and unpadded the field.
 */
const prefix = (scope) => `:where(.${scope})`

/**
 * Prefixes one selector so it can only match inside the widget.
 *
 * This function is pure and exported, so the unit lane covers the tricky
 * shapes directly, rather than only by eyeballing a built stylesheet.
 *
 * @param {string} selector a single selector (no commas — callers split a list first)
 * @param {string} scope the scope class name, without the leading dot
 * @returns {string}
 */
export function scopeSelector(selector, scope = WIDGET_SCOPE) {
  // A selector already scoped by hand (`.sy-atlas`, `.sy-atlas.dark`, `.sy-atlas .foo`) is left as
  // is, before this function pays for a parse. It keeps its real specificity on purpose: it is
  // ours, and it is meant to beat the collapsed `:root` blocks it sits alongside.
  if (isSelectorScoped(selector, scope)) return selector

  const root = parser.astSync(selector)
  const sel = root.first

  if (!sel || sel.nodes.length === 0) return selector

  const first = sel.nodes[0]

  // A root selector, alone or leading a compound (`html.dark`, `body > .foo`), gets its root token
  // swapped for the scope. Only a BARE root token qualifies: a functional `:host(.theme)` carries a
  // condition that dropping the node would discard, leaving a rule that over-matches inside the
  // widget, so that case falls through to the ordinary prefixing below.
  if (
    (first.type === 'tag' || first.type === 'pseudo') &&
    ROOT_SELECTORS.has(first.type === 'tag' ? first.value : first.value.toLowerCase()) &&
    (first.type === 'tag' || first.nodes === undefined || first.nodes.length === 0)
  ) {
    const rest = sel.nodes.slice(1).join('')

    return `${prefix(scope)}${rest}`
  }

  // A bare theme class compounds onto the scope element, which is where it lives.
  if (sel.nodes.length === 1 && first.type === 'class' && THEME_CLASSES.has(first.value)) {
    return `${prefix(scope)}${selector}`
  }

  const hasCombinator = sel.nodes.some(selectorParser.isCombinator)

  // With no combinator, a plain descendant prefix already says everything
  // `:is()` would, and it keeps the output shorter and more readable.
  // This covers most of the stylesheet.
  if (!hasCombinator) return `${prefix(scope)} ${selector}`

  // With a combinator, the selector must be wrapped so its own ancestor parts can be satisfied BY
  // the scope element. Pseudo-elements move outside the wrapper: `:is(.a > .b::before)` is invalid
  // CSS, while `:is(.a > .b)::before` says what was meant. The walk carries along any pseudo-CLASS
  // qualifying a pseudo-element (`::-webkit-scrollbar-thumb:hover`), which binds to it, not to it.
  const trailing = []

  while (sel.nodes.length > 1) {
    const node = sel.nodes[sel.nodes.length - 1]

    if (node.type !== 'pseudo') break

    const isElement = selectorParser.isPseudoElement(node)

    // A pseudo-CLASS comes along only when it qualifies a pseudo-element
    // further left in the same compound. Otherwise it belongs to the
    // compound, and it stays inside the wrapper.
    if (!isElement && !qualifiesPseudoElement(sel)) break

    trailing.unshift(node.toString())
    node.remove()

    if (isElement) break
  }

  // `*::before` and `::before` select the same elements, so a CSS optimiser may drop the universal
  // selector — v4's own lightningcss does, emitting `.x>*+:before` for the List molecule's
  // `[&>*+*]:before:` variants. Peeling the pseudo-element off that leaves the body ending in a
  // combinator with its subject gone; putting the `*` back restores what the shorthand meant.
  if (trailing.length > 0 && selectorParser.isCombinator(sel.nodes[sel.nodes.length - 1])) {
    sel.append(selectorParser.universal())
  }

  const body = sel.toString().trim()

  // A pseudo-element left inside the wrapper, or a body ending in a combinator, produces a rule
  // that parses but matches NOTHING, and the forgiving `:is()` list swallows that — neither
  // throwing nor tripping `assertScoped`. Read from the AST, never the raw text: a string test for
  // `::` would misfire on Tailwind's own escaped variant classes (`.before\:content-\[\'\'\]`).
  const stillInvalid =
    sel.nodes.some(selectorParser.isPseudoElement) ||
    selectorParser.isCombinator(sel.nodes[sel.nodes.length - 1])

  if (stillInvalid) {
    throw new Error(
      `scope-widget-css: cannot safely wrap "${selector}" — the :is() body would be invalid ("${body}"), and the rule would silently match nothing`,
    )
  }

  return `${prefix(scope)} :is(${body})${trailing.join('')}`
}

/** Is there a pseudo-element further left in this compound, before anything else? */
function qualifiesPseudoElement(sel) {
  for (let i = sel.nodes.length - 2; i >= 0; i -= 1) {
    const node = sel.nodes[i]

    // Anything that is not a pseudo — a combinator, a class, or a tag — ends the run.
    if (node.type !== 'pseudo') return false
    if (selectorParser.isPseudoElement(node)) return true
  }

  return false
}

/**
 * Does this selector only ever style elements inside the widget scope? ⚠ A scope token at the HEAD
 * of the string is a FAST PATH, never the test: this pass is not the last thing to touch a selector
 * — the minifier flattens native nesting and moves the scope into the SUBJECT, as Swiper 12 does
 * (issue #104) — so the question is whether the element the rule PAINTS is inside the scope.
 */
const scopedPatterns = new Map()

/**
 * `~` or `+` anywhere — deliberately over-broad. It only routes. It never decides: `.sy-atlas ~
 * .foo` leads with the scope and styles a SIBLING of the widget root, an arbitrary host element, so
 * the fast path declines any sibling combinator and lets the subject walk answer. (`+` inside
 * `:nth-child(2n+1)` merely sends a rare selector down the slow path, at no real cost.)
 */
const MAYBE_SIBLING = /[~+]/

export function isSelectorScoped(selector, scope = WIDGET_SCOPE) {
  const trimmed = selector.trim()

  let pattern = scopedPatterns.get(scope)

  if (!pattern) {
    pattern = new RegExp(`^(:where\\()?\\.${scope}(?![\\w-])`)
    scopedPatterns.set(scope, pattern)
  }

  if (pattern.test(trimmed) && !MAYBE_SIBLING.test(trimmed)) return true

  // Nothing without the class anywhere in it can be confined by it. This check is what spares the
  // TRANSFORM a parse: its input is third-party selectors that never mention the scope. On the
  // ASSERT side every selector mentions it, so the head regex short-circuits instead.
  if (!trimmed.includes(`.${scope}`)) return false

  return isSubjectConfined(parser.astSync(trimmed).first, scope)
}

/**
 * Scans right-to-left from the subject, reporting whether anything on its ANCESTOR chain pins it
 * inside the scope; the walk stops at the first step that is not an ancestor step. Refusing `+` and
 * `~` is NECESSARY, not fastidious: a bare `.sy-atlas` counts as a scope token, so crediting
 * siblings would accept `:is(:where(.sy-atlas)) ~ .b` — a real leak, shipping green.
 */
function isSubjectConfined(sel, scope) {
  if (!sel) return false

  for (let i = sel.nodes.length - 1; i >= 0; i -= 1) {
    const node = sel.nodes[i]

    if (!selectorParser.isCombinator(node)) {
      if (isScopeToken(node, scope)) return true
      continue
    }

    const combinator = node.value.trim() || ' '

    if (combinator !== ' ' && combinator !== '>') return false
  }

  return false
}

/**
 * Does this one node confine its compound to the scope? Either it IS the scope class, or it is an
 * `:is()`/`:where()` whose EVERY branch is scoped — "every" being what keeps this widened test a
 * fix rather than a hole, so `:is(:where(.sy-atlas) .a, .b) .c` is still rejected.
 */
function isScopeToken(node, scope) {
  if (node.type === 'class') return node.value === scope
  if (node.type !== 'pseudo' || !/^:(is|where)$/i.test(node.value)) return false

  return node.nodes?.length > 0 && node.nodes.every((b) => isSelectorScoped(b.toString(), scope))
}

/** Rules inside `@keyframes` are `from`/`to`/`50%` — not selectors, and never prefixed. */
function isKeyframeStep(rule) {
  return rule.parent?.type === 'atrule' && /keyframes$/i.test(rule.parent.name)
}

// Words that can appear in an `animation` shorthand as something other than a name. The rename is
// a token substitution over that shorthand, so a keyframe actually CALLED one of these would
// rewrite the wrong token: `@keyframes ease` turns `animation: 1s ease` into
// `animation: 1s sy-atlas-ease`. Nothing ships such a name; if one appears, this pass fails loudly.
const ANIMATION_KEYWORDS = new Set([
  'normal',
  'reverse',
  'alternate',
  'alternate-reverse',
  'none',
  'forwards',
  'backwards',
  'both',
  'running',
  'paused',
  'infinite',
  'linear',
  'ease',
  'ease-in',
  'ease-out',
  'ease-in-out',
  'step-start',
  'step-end',
  'initial',
  'inherit',
  'unset',
  'revert',
  'revert-layer',
  'auto',
])

/**
 * Unwraps every `@layer`, keeping its contents at the position it held: unlayered author styles
 * outrank EVERY author layer, so anything we put in one loses to a host page's plain `button { }`
 * (#156 inverted). globals.css imports Tailwind's parts without a `layer()` clause for that reason,
 * leaving only `@layer properties`, whose zero-specificity `--tw-*: initial` needs no ordering.
 *
 * @param {import('postcss').Root} root
 * @returns {number} how many `@layer` at-rules were unwrapped
 */
function flattenCascadeLayers(root) {
  let flattened = 0

  root.walkAtRules(/^layer$/i, (atRule) => {
    flattened += 1

    // A statement at-rule (`@layer properties;`) only declares order. It
    // has no body to keep, and `replaceWith` with no nodes would leave an
    // empty rule behind.
    if (!atRule.nodes) {
      atRule.remove()
      return
    }

    atRule.replaceWith(atRule.nodes)
  })

  return flattened
}

/**
 * Renames every `@keyframes` rule in the sheet. It also rewrites the
 * declarations that use them. This runs in two passes, because a
 * keyframe may be defined after its first use.
 */
function namespaceKeyframes(root, scope) {
  /** @type {Map<string, string>} */
  const renamed = new Map()

  root.walkAtRules(/^(-\w+-)?keyframes$/i, (atRule) => {
    const name = atRule.params.trim()

    if (name.startsWith(`${scope}-`)) return

    if (ANIMATION_KEYWORDS.has(name.toLowerCase())) {
      throw atRule.error(
        `@keyframes ${name} is named after an animation keyword; renaming it would corrupt the shorthand values that use it`,
        { plugin: 'scope-widget-css' },
      )
    }

    const scoped = `${scope}-${name}`

    renamed.set(name, scoped)
    atRule.params = scoped
  })

  if (renamed.size === 0) return

  // This replaces whole words only. `animation: 0.5s slideFromBottom` and
  // `animation-name: fadeIn, fadeOut` both match. A name that merely
  // appears as a substring of another token does not match.
  const pattern = new RegExp(
    `(^|[\\s,])(${[...renamed.keys()].map(escapeRegExp).join('|')})(?=$|[\\s,])`,
    'g',
  )

  // `--animate-*` too: Tailwind's animation utilities read the keyframe name from that token.
  root.walkDecls(/^((-\w+-)?animation(-name)?|--animate-[\w-]+)$/i, (decl) => {
    decl.value = decl.value.replace(pattern, (_match, lead, name) => `${lead}${renamed.get(name)}`)
  })
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/**
 * A rule nested inside another rule, through native CSS nesting, is
 * already covered by its parent's prefix. Prefixing a relative selector
 * would produce `:is(> .a)`, which is invalid CSS. Browsers drop it
 * silently.
 */
function isNested(rule) {
  // This walks the whole ancestor chain, not only the immediate parent. A
  // rule nested inside an `@media` inside a rule still belongs to its
  // outer rule's prefix.
  for (let node = rule.parent; node; node = node.parent) {
    if (node.type === 'rule') return true
  }

  return false
}

/** Rules this pass is responsible for: everything except keyframe steps and nested rules. */
function isScopeable(rule) {
  return !isKeyframeStep(rule) && !isNested(rule)
}

/**
 * Throws unless every top-level selector in the sheet is confined to the
 * scope.
 *
 * This function is exported, so the unit lane can cover this safety net
 * directly. It exists for the shapes `scopeSelector` fails to handle,
 * which by definition cannot be reached through the transform alone.
 * Without this check, such a shape would ship as a silent host-page
 * leak — the exact failure mode this whole pass exists to end.
 *
 * @param {import('postcss').Root} root
 * @param {string} [scope]
 * @returns {number} how many rules were checked — so a caller reporting a count does not
 *   need a second walk to get one.
 */
export function assertScoped(root, scope = WIDGET_SCOPE) {
  let checked = 0

  root.walkRules((rule) => {
    if (!isScopeable(rule)) return

    checked += 1

    const leaked = rule.selectors.filter((selector) => !isSelectorScoped(selector, scope))

    if (leaked.length > 0) {
      // There are two ways to reach this line, and the second is not a bug in the CSS: a selector
      // can also be a shape `isSubjectConfined` declines to reason about — a scope reached across a
      // sibling combinator, which `swiper/css/navigation` would produce. Saying so is worth the
      // words: issue #104 was a day spent hunting a leak a flattened-but-confined selector lacked.
      throw rule.error(
        `selector is not confined to the host-page scope — either it would leak, or it is ` +
          `a shape this check declines to credit (see isSubjectConfined): ${leaked.join(', ')}`,
        { plugin: 'scope-widget-css' },
      )
    }
  })

  return checked
}

/**
 * @param {{ scope?: string }} [options]
 * @returns {import('postcss').Plugin}
 */
export default function scopeWidgetCss(options = {}) {
  const scope = options.scope ?? WIDGET_SCOPE

  return {
    postcssPlugin: 'scope-widget-css',
    OnceExit(root, { result }) {
      flattenCascadeLayers(root)
      namespaceKeyframes(root, scope)

      root.walkRules((rule) => {
        if (!isScopeable(rule)) return

        rule.selectors = rule.selectors.map((selector) => scopeSelector(selector, scope))
      })

      // This is a backstop. It proves the pass did what it claims, before
      // the bytes leave the build.
      assertScoped(root, scope)

      result.messages.push({ type: 'scope-widget-css', plugin: 'scope-widget-css', scope })
    },
  }
}

scopeWidgetCss.postcss = true
