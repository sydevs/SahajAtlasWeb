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
 * Deliberately narrower than the file: the builder reads `properties`, `default` and nothing
 * else, so a note, a bound or a `renamedFrom` can be added to a leaf without touching this.
 */
type SchemaNode = {
  properties?: Record<string, SchemaNode>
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
 * The English tree a declaration's `default`s describe.
 *
 * Pure, and takes the declaration as an argument, so a spec can build a three-key fixture and
 * read the result rather than searching the real tree for the one case it is about.
 */
export function englishDefaults(declaration: SchemaNode): TranslationTree {
  const tree: TranslationTree = {}

  for (const [key, node] of Object.entries(declaration.properties ?? {})) {
    if (node.properties) {
      tree[key] = englishDefaults(node)
    } else if (typeof node.default === 'object') {
      for (const [form, value] of Object.entries(node.default)) tree[`${key}_${form}`] = value
    } else {
      tree[key] = node.default ?? ''
    }
  }

  return tree
}

/**
 * What the widget boots with, and the floor every CMS bundle lands on top of.
 *
 * The cast is the one place the builder's `TranslationTree` meets the type the declaration
 * describes. They agree by construction — `englishDefaults` walks the same `properties` and
 * `default`s `DeclaredTranslations` reads — and `config/translations.test.ts` holds that both
 * ways against the real file.
 */
export const DECLARED_ENGLISH = englishDefaults(schema) as unknown as DeclaredTranslations

/** A top-level group of the declaration: one tab in SahajCloud's admin, and one `select` key. */
export type WidgetTranslationTab = keyof TranslationSchema['properties']

/**
 * The tabs the widget reads, straight off the declaration.
 *
 * `emails`, `event.title` and `seo` are SahajCloud's own: each is read by its server, has no
 * widget surface, and so is declared there and absent here. The two runtime copies of this list
 * that cannot derive it — `TRANSLATION_SELECT` in `config/api/fetch.ts`, which stays a literal
 * for the SDK's typed `select` — are pinned against it by `config/translations.test.ts`.
 */
export const WIDGET_TRANSLATION_TABS = Object.keys(
  schema.properties,
) as readonly WidgetTranslationTab[]
