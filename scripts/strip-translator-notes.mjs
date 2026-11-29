/**
 * Keeps the translation declaration's translator notes out of the shipped bundle (#559).
 *
 * `src/config/translations/schema.json` is two things at once: the contract a bot copies into
 * SahajCloud, where a translator reads every `description` and `preview`, and the module the
 * widget boots its English from. Only the second one is a payload. A JSON import is one object
 * literal, so nothing tree-shakes a key out of it — the notes measured 6.5 KiB gzipped on a
 * graph the budget leaves about 1 KiB spare (`pnpm size`).
 *
 * So the notes are dropped from the module, and only from the module. The file on disk is
 * untouched, and the shape the loader reads is unchanged: `englishDefaults` walks `properties`
 * and `default` alone, and `DeclaredTranslations` reads `plural` beside them. Nothing at runtime
 * has ever read a note.
 *
 * ⚠ **`enforce: 'pre'` is what makes this see JSON.** Vite's own `vite:json` plugin is a core
 * plugin, so it runs ahead of a user plugin with no `enforce` and this would be handed the
 * JavaScript it emitted instead.
 *
 * ⚠ **`apply: 'build'` keeps the unit lane and `pnpm dev` on the whole file**, which is where
 * `config/translations.test.ts` asserts that every leaf carries a note.
 */
import { readFileSync } from 'node:fs'

/**
 * Drops each node's own `description` and `preview` — the note and the screen a translator edits
 * against — keeping everything the loader reads.
 *
 * ⚠ **This walks the declaration as a TREE, never as nested objects.** A key name is only
 * metadata OUTSIDE a `properties` map, and inside one it is a translation key: `common.report`
 * declares a leaf called `description`, which a name-based sweep took out of the bundle while
 * every other gate stayed green.
 */
export function withoutTranslatorNotes(node) {
  const { description, preview, properties, ...rest } = node

  if (!properties) return rest

  return {
    ...rest,
    properties: Object.fromEntries(
      Object.entries(properties).map(([key, child]) => [key, withoutTranslatorNotes(child)]),
    ),
  }
}

/**
 * @param {string} declarationPath absolute path of the declaration this strips
 */
export default function stripTranslatorNotes(declarationPath) {
  return {
    name: 'sy-strip-translator-notes',
    enforce: 'pre',
    apply: 'build',
    buildStart() {
      // A path that matches nothing would ship the notes with every gate green, so the plugin
      // refuses to be a no-op instead.
      readFileSync(declarationPath, 'utf8')
    },
    transform(code, id) {
      if (id.split('?')[0] !== declarationPath) return null

      return { code: JSON.stringify(withoutTranslatorNotes(JSON.parse(code))), map: null }
    },
  }
}
