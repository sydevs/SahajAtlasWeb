/**
 * Ships only the part of the key declaration the loader reads (#559).
 *
 * `src/config/translations/schema.json` is both the contract a bot copies into SahajCloud, where a
 * translator reads every `description` and a reviewer every `maxLength`, and the module the widget
 * boots its English from. Only the second is a payload: `englishDefaults` reads `properties` and
 * `default`, and nothing else ever has. A JSON import is one object literal, so nothing tree-shakes
 * the rest out — whole it measures 10.2 KiB gzipped (6.5 of them notes) on a graph `pnpm size`
 * leaves about 1 KiB spare, and reduced to those two fields 3.4 KiB. So a leaf may gain a note, a
 * bound or a `renamedFrom` at no cost to a host page.
 */

/**
 * One node of the declaration, minus what the loader does not read. ⚠ **`plural` is kept though it
 * is not a value**: without it `englishDefaults` renders every plural key blank.
 *
 * ⚠ **This walks the declaration as a TREE, never as nested objects**: a name is metadata only
 * OUTSIDE a `properties` map, and inside one it is a key — `common.report` declares a leaf called
 * `description`, which an earlier version of this plugin dropped by name with every gate green.
 *
 * ⚠ **A `reader` subtree is dropped whole, a payload rule rather than a tidy-up** — 101 keys of
 * SahajCloud's copy (sydevs/SahajCloud#1324) `englishDefaults` skips anyway. Dropping the node and
 * not its `default` keeps the tree a tree: an empty group would survive as a key with no value.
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
    // ⚠ `enforce: 'pre'` is what makes this see JSON. Vite's own `vite:json` is a core plugin, so
    // it runs ahead of a user plugin with no `enforce`, and this would be handed its JavaScript.
    enforce: 'pre',
    // ⚠ `apply: 'build'` keeps `pnpm dev` on the whole file, so a reader stepping through the
    // declaration in a browser sees the notes and bounds the CMS will. Nothing fails without it:
    // the reduced module boots the widget identically, and the unit lane never loads this config.
    apply: 'build',
    transform(code, id) {
      if (id.split('?')[0] !== declarationPath) return null

      return { code: JSON.stringify(defaultsOnly(JSON.parse(code))), map: null }
    },
  }
}
