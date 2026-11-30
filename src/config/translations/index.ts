// The atlas's translation keys, declared here rather than in SahajCloud (#559).
//
// `schema.json` beside this file is the whole declaration: every key the widget reads, its
// English, its translator note, and the bounds a translator is held to. A bot copies it into
// SahajCloud's `sy-atlas-translations` on every merge that changes it
// (sydevs/claude-workflow#335), so the key a `t()` call asks for and the key the CMS answers
// are one statement in one commit.
//
// ⚠ **Live wording is still edited in SahajCloud's admin, in every language including English.**
// A `default` here is the value a key STARTS from — what the widget boots with before the CMS
// answers, and what SahajCloud writes into English for a key nobody has translated yet. Editing
// one does not retranslate anything (`docs/rules/i18n-and-state.md`).
import type { TranslationTree } from '@/types'

// ⚠ The import attribute is required, not decoration: the browser lane's specs reach this module
// through Node's own ESM loader, which refuses a JSON import without one.
import schema from './schema.json' with { type: 'json' }

export type TranslationSchema = typeof schema

/**
 * One leaf's or group's shape, as the builder below walks it.
 *
 * Deliberately narrower than the file: the builder reads `properties`, `plural` and `default`,
 * and nothing else, so a note, a bound or a `renamedFrom` can be added to a leaf without
 * touching this.
 */
type SchemaNode = {
  properties?: Record<string, SchemaNode>
  plural?: boolean
  default?: string | Record<string, string>
}

/**
 * The declared tree, as a type: `{ common: { chrome: { back: string, … }, … }, … }`.
 *
 * This is what types every `t()` key, through `types/i18next.d.ts`. It derives from the
 * declaration rather than from SahajCloud's generated `SyAtlasTranslation`, which is the point of
 * #559 — a key declared here is readable in the same commit, instead of waiting for SahajCloud's
 * types to come back round through `pnpm types:cms`.
 */
export type DeclaredTranslations = Branch<TranslationSchema>

type Branch<Node> = Node extends { properties: infer Props } ? Group<Props> : string

/**
 * ⚠ **A plural leaf expands into one key per form**, so `sessions_count` is declared once and
 * typed as `sessions_count_one` and `sessions_count_other`. i18next resolves a plural from the
 * suffixed keys and never from the bare one, so the bare name would type a call that renders its
 * own dotted name.
 *
 * The forms come from the leaf's own `default` object, which is why a new plural category needs
 * no edit here.
 */
type Group<Props> = {
  [Key in keyof Props as Key extends string ? PluralKeys<Key, Props[Key]> : never]: Branch<
    Props[Key]
  >
}

type PluralKeys<Key extends string, Node> = Node extends { plural: boolean; default: infer Forms }
  ? `${Key}_${keyof Forms & string}`
  : Key

/**
 * The English tree a declaration's `default`s describe, typed from that declaration.
 *
 * Pure, and takes the declaration as an argument, so a spec can build a three-key fixture and
 * read the result rather than searching the real tree for the one case it is about.
 *
 * ⚠ **`plural` is what decides a plural leaf, here and in `PluralKeys` above — one field, read
 * twice.** Deciding it from the shape of `default` instead would state the same rule a second
 * way: a leaf with an object `default` and no flag would then type as one key and render as two,
 * with lint, typecheck and the lane green. `config/translations.test.ts` pins the flag and the
 * shape against each other for the same reason.
 */
export function englishDefaults<Node extends SchemaNode>(declaration: Node): Branch<Node> {
  // The one cast: `build` answers in the shape `DeclaredTranslations` describes, by walking the
  // same `properties`, `plural` and `default`s that type reads. Nothing but this function's two
  // halves can disagree, and the spec holds them together against the real file.
  return build(declaration) as Branch<Node>
}

const build = (declaration: SchemaNode): TranslationTree => {
  const tree: TranslationTree = {}

  for (const [key, node] of Object.entries(declaration.properties ?? {})) {
    if (node.properties) {
      tree[key] = build(node)
    } else if (node.plural) {
      for (const [form, value] of Object.entries(node.default ?? {})) {
        tree[`${key}_${form}`] = value
      }
    } else {
      tree[key] = typeof node.default === 'string' ? node.default : ''
    }
  }

  return tree
}

/** What the widget boots with, and the floor every CMS bundle lands on top of. */
export const DECLARED_ENGLISH = englishDefaults(schema)
