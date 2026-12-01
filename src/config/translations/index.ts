// The atlas's translation keys, declared here rather than in SahajCloud (#559).
//
// `schema.json` beside this file is the whole declaration: every key the widget reads, its
// English, its translator note, and the bounds a translator is held to. A bot copies it into
// SahajCloud's `sy-atlas-translations` on every merge that changes it
// (sydevs/claude-workflow#335), so the key a `t()` call asks for and the key the CMS answers
// are one statement in one commit.
//
// ⚠ **It also declares the keys SahajCloud's own server reads and no widget surface renders** —
// its registrant emails, the atlas landing page's `<head>`, an event's auto-title, and the
// submission flow #318 will render (sydevs/SahajCloud#1324). SahajCloud composes nothing and
// declares no key of its own, so one file answers "who may name a translation key". Each such
// node carries `reader`, and everything below reads that mark rather than a list of tab names.
//
// ⚠ **Live wording is still edited in SahajCloud's admin, in every language including English.**
// A `default` here is the value a key STARTS from — what the widget boots with before the CMS
// answers, and what SahajCloud writes into English for a key nobody has translated yet. Editing
// one does not retranslate anything (`docs/rules/i18n-and-state.md`).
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
 * The one server that may claim a key the widget does not render.
 *
 * ⚠ **Presence of `reader` is what every reader here acts on, never its value**, because a JSON
 * module types a string as `string`: `Node extends { reader: 'sahajcloud' }` can never match, so
 * `Branch` below discriminates on the key being there at all. The value still has to be exactly
 * this, and `config/translations.test.ts` is what holds it — otherwise a typo would silently
 * excuse a key from both directions of that spec.
 */
export const SAHAJCLOUD_READER = 'sahajcloud'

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
 * ⚠ **A plural leaf expands into one key per form**, so `sessions_count` is declared once and
 * typed as `sessions_count_one` and `sessions_count_other`. i18next resolves a plural from the
 * suffixed keys and never from the bare one, so the bare name would type a call that renders its
 * own dotted name.
 *
 * The forms come from the leaf's own `default` object, which is why a new plural category needs
 * no edit here.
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
 * The English tree a declaration's `default`s describe.
 *
 * Pure, and takes the declaration as an argument, so a spec can build a three-key fixture and
 * read the result rather than searching the real tree for the one case it is about.
 *
 * ⚠ **`plural` is what decides a plural leaf, here and in `Branch` above — one field, read
 * twice.** Deciding it from the shape of `default` instead would state the same rule a second
 * way: a leaf with an object `default` and no flag would then type as one key and render as two,
 * with lint, typecheck and the lane green. `config/translations.test.ts` pins the flag and the
 * shape against each other for the same reason.
 *
 * ⚠ **A `reader` node and everything under it is left out**, so SahajCloud's email templates and
 * landing-page copy never reach a public bundle, and a `t()` for one fails the spec's
 * referenced-key sweep rather than rendering empty. That omission is also what keeps those 101
 * keys out of the dead-key direction: unreachable copy cannot accumulate here, because the widget
 * never claims it.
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
