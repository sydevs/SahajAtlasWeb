// The atlas's translation keys, declared here rather than in SahajCloud (#559). `schema.json`
// beside this file is the whole declaration, copied by a bot into SahajCloud's
// `sy-atlas-translations` on every merge that changes it (sydevs/claude-workflow#335).
//
// ⚠ **It also declares the keys SahajCloud's own server reads and no widget surface renders** —
// registrant emails, the landing `<head>`, auto-titles, and the submission flow #318 will render
// (sydevs/SahajCloud#1324). Each carries `reader`, which everything below reads.
//
// ⚠ **An editor's wording in SahajCloud's admin wins, in every language, English included** — a
// `default` is what it machine-translates from (`docs/rules/i18n-and-state.md`).
import type { TranslationTree } from '@/types'

// ⚠ The import attribute is required, not decoration: the browser lane's specs reach this module
// through Node's own ESM loader, which refuses a JSON import without one.
import schema from './schema.json' with { type: 'json' }

/**
 * One leaf's or group's shape, as the builder below walks it.
 *
 * Deliberately narrower than the file: the builder reads `properties`, `plural`, `default` and
 * `reader`, and nothing else, so a note, a bound or a `renamedFrom` can be added to a leaf
 * without touching this.
 */
type SchemaNode = {
  properties?: Record<string, SchemaNode>
  plural?: boolean
  default?: string | Record<string, string>
  reader?: string
}

/**
 * The declared tree, as a type: `{ common: { chrome: { back: string, … }, … }, … }`.
 *
 * This is what types every `t()` key, through `types/i18next.d.ts`. It derives from the
 * declaration rather than from SahajCloud's generated `SyAtlasTranslation`, which is the point of
 * #559 — a key declared here is readable in the same commit, instead of waiting for SahajCloud's
 * types to come back round through `pnpm types:cms`.
 */
export type DeclaredTranslations = Branch<typeof schema>

/**
 * ⚠ **A plural leaf expands into one key per form**, from its own `default` object: i18next
 * resolves a plural from the suffixed keys, never the bare one, which would type a call rendering
 * its own dotted name. ⚠ **A `reader` node is discriminated on the field being THERE, not on its
 * value** — a JSON module types a string as `string`, so `config/translations.test.ts` holds it.
 */
type Branch<Node> = Node extends { properties: infer Props }
  ? {
      [
        Key in keyof Props as Key extends string
          ? Props[Key] extends { reader: string }
            ? never
            : Props[Key] extends { plural: boolean; default: infer Forms }
              ? `${Key}_${keyof Forms & string}`
              : Key
          : never
      ]: Branch<Props[Key]>
    }
  : string

/**
 * The English tree a declaration's `default`s describe. Pure, and takes the declaration as an
 * argument, so a spec can build a three-key fixture rather than searching the real tree.
 *
 * ⚠ **`plural` is what decides a plural leaf, here and in `Branch` above — one field, read
 * twice.** Deciding it from the shape of `default` would state the same rule a second way: a leaf
 * with an object `default` and no flag would type as one key and render as two, with every gate
 * green. `config/translations.test.ts` pins the flag and the shape against each other.
 *
 * ⚠ **A `reader` node and everything under it is left out**, so copy SahajCloud reads for itself
 * never reaches a public bundle.
 */
export function englishDefaults(declaration: SchemaNode): TranslationTree {
  const tree: TranslationTree = {}

  for (const [key, node] of Object.entries(declaration.properties ?? {})) {
    if (node.reader) continue

    if (node.properties) {
      tree[key] = englishDefaults(node)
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

/**
 * What the widget boots with, and the floor every CMS bundle lands on top of.
 *
 * The one cast: the walk above reads the same `properties`, `plural` and `default`s that `Branch`
 * reads, so nothing but those two can disagree, and the spec holds them together against the real
 * file.
 */
export const DECLARED_ENGLISH = englishDefaults(schema) as DeclaredTranslations
