#!/usr/bin/env node
/**
 * Refuses a component setting that reaches the library, and the agents reading it, with no
 * explanation. It reads the build's own record of each component (`build/services/core/docgen`),
 * so it checks exactly what the Docs page and `storybook tools docs show` print.
 *
 * A description goes in a JSDoc above the prop. A variant of a `tv()` recipe carries none through
 * `VariantProps`, so the component's props type declares it again with its JSDoc.
 * Run after `pnpm storybook:build`.
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const DOCGEN_DIR = join(HERE, '..', 'build', 'services', 'core', 'docgen')

/** Settings whose name already says what they do, on every component. */
export const SELF_EXPLAINING = ['className', 'children', 'disabled', 'value', 'id', 'name']

/** @param {string} name */
export const needsDescription = (name) =>
  !SELF_EXPLAINING.includes(name) && !/^on[A-Z]/.test(name) && !/^(aria|data)-/.test(name)

/**
 * A setting a library declared and we pass through (Radix's `open`, React's `id`) is its to
 * document, not ours.
 *
 * @param {{ declarations?: { fileName: string }[] }} prop
 */
export const isOurs = (prop) =>
  // No declaration at all is a variant of one of our `tv()` recipes, read through `VariantProps`.
  !prop.declarations?.length ||
  prop.declarations.some(({ fileName }) => !fileName.includes('node_modules/'))

/**
 * @param {Record<string, { name: string, description?: string, reactComponentMeta?: { props?: Record<string, { description?: string, declarations?: { fileName: string }[] }> } }>} components
 * @returns {{ component: string, missing: string[], undescribed: boolean }[]}
 */
export function findGaps(components) {
  return Object.values(components)
    .map((component) => ({
      component: component.name,
      undescribed: !component.description?.trim(),
      missing: Object.entries(component.reactComponentMeta?.props ?? {})
        .filter(
          ([name, prop]) => needsDescription(name) && isOurs(prop) && !prop.description?.trim(),
        )
        .map(([name]) => name),
    }))
    .filter(({ missing, undescribed }) => undescribed || missing.length > 0)
}

function main() {
  if (!existsSync(DOCGEN_DIR)) {
    console.error(`No component record at \`${DOCGEN_DIR}\`. Run \`pnpm storybook:build\` first.`)
    process.exit(1)
  }

  const components = Object.assign(
    {},
    ...readdirSync(DOCGEN_DIR)
      .filter((file) => file.endsWith('.json'))
      .map((file) => JSON.parse(readFileSync(join(DOCGEN_DIR, file), 'utf8')).components),
  )
  const gaps = findGaps(components)

  for (const { component, missing, undescribed } of gaps) {
    if (undescribed) console.error(`${component}: the component has no description`)
    if (missing.length > 0) console.error(`${component}: no description for ${missing.join(', ')}`)
  }

  const count = gaps.reduce((sum, gap) => sum + gap.missing.length + Number(gap.undescribed), 0)

  console.log(`${Object.keys(components).length} components read, ${count} description(s) missing.`)
  process.exit(count > 0 ? 1 : 0)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main()
