/**
 * Ships only the part of the key declaration the loader reads (#559).
 *
 * `src/config/translations/schema.json` is two things at once: the contract a bot copies into
 * SahajCloud, where a translator reads every `description` and a reviewer every `maxLength`, and
 * the module the widget boots its English from. Only the second is a payload, and it is a small
 * part of the file — `englishDefaults` reads `properties` and `default`, and nothing else ever
 * has. A JSON import is one object literal, so nothing tree-shakes the rest out of it: whole it
 * measures 10.2 KiB gzipped on a graph `pnpm size` leaves about 1 KiB spare, and the notes alone
 * are 6.5 of those.
 *
 * Reduced to those two fields it is 3.4 KiB, slightly UNDER the hand-synced English snapshot it
 * replaced. So this is what keeps the declaration's own richness free: a leaf may gain a note, a
 * bound or a `renamedFrom` at no cost to a host page.
 *
 * ⚠ **`enforce: 'pre'` is what makes this see JSON.** Vite's own `vite:json` plugin is a core
 * plugin, so it runs ahead of a user plugin with no `enforce` and this would be handed the
 * JavaScript it emitted instead.
 *
 * ⚠ **`apply: 'build'` keeps `pnpm dev` on the whole file**, so a reader stepping through the
 * declaration in a browser sees the notes and bounds the CMS will. Nothing fails without it: the
 * reduced module boots the widget identically, and the unit lane never loads this config at all.
 */

/**
 * One node of the declaration, with everything the loader does not read dropped.
 *
 * ⚠ **`plural` is kept, and it is the one field here that is not a value.** `englishDefaults`
 * reads it to decide whether to spread a leaf into `_one`/`_other`, so a reduced module without
 * it renders every plural key blank. Its own spec is what caught that.
 *
 * ⚠ **This walks the declaration as a TREE, never as nested objects.** A name is metadata only
 * OUTSIDE a `properties` map, and inside one it is a translation key: `common.report` declares a
 * leaf called `description`, which an earlier version of this plugin dropped by name while every
 * gate stayed green.
 *
 * ⚠ **A `reader` subtree is dropped whole, and that is a payload rule rather than a tidy-up.**
 * Those 101 keys are SahajCloud's registrant emails and landing-page copy
 * (sydevs/SahajCloud#1324); `englishDefaults` skips them at runtime, so shipped they would be
 * bytes nothing can ever read — on a graph this gate leaves about 1 KiB spare. Dropping the node
 * rather than its `default` is what keeps the reduced tree a tree: an empty group would survive
 * as a key with no value.
 */
export function defaultsOnly(node) {
  const kept = {}

  if ('default' in node) kept.default = node.default
  if ('plural' in node) kept.plural = node.plural

  if (node.properties) {
    kept.properties = Object.fromEntries(
      Object.entries(node.properties)
        .filter(([, child]) => !child.reader)
        .map(([key, child]) => [key, defaultsOnly(child)]),
    )
  }

  return kept
}

/**
 * @param {string} declarationPath absolute path of the declaration this reduces
 */
export default function bundleTranslationDefaults(declarationPath) {
  return {
    name: 'sy-bundle-translation-defaults',
    enforce: 'pre',
    apply: 'build',
    transform(code, id) {
      if (id.split('?')[0] !== declarationPath) return null

      return { code: JSON.stringify(defaultsOnly(JSON.parse(code))), map: null }
    },
  }
}
