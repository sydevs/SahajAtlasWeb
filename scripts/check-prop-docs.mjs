#!/usr/bin/env node
/**
 * Refuses a component setting that reaches the library, and the agents reading it, with no
 * explanation. It reads the build's own record of each component (`build/services/core/docgen`),
 * so it checks exactly what the Docs page and `storybook tools docs show` print. The same read
 * holds three more rules of `docs/component-rules.md`: the shared `color` and `size` values, a
 * component's first story, and the stories every input carries.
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
const INDEX = join(HERE, '..', 'build', 'index.json')

/** The one vocabulary of looks: `danger` is an Alert's, `current` a control drawn on a tint. */
export const SHARED_VALUES = {
  color: ['primary', 'secondary', 'contrast', 'neutral', 'danger', 'current'],
  size: ['xs', 'sm', 'md', 'lg'],
}

const COMPONENT_TIERS = /^(Atoms|Molecules|Organisms)\//

/** A gallery of several things, with no most common use to lead with. */
export const NO_DEFAULT = ['Atoms/Icons']

const INPUTS = /^Atoms\/Inputs\//

export const INPUT_STORIES = ['Default', 'Disabled', 'Invalid']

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

/**
 * @param {Record<string, { name: string, reactComponentMeta?: { props?: Record<string, { type?: { value?: { value: string }[] } }> } }>} components
 * @returns {string[]}
 */
export function findLookGaps(components) {
  return Object.values(components).flatMap((component) =>
    Object.entries(SHARED_VALUES).flatMap(([name, shared]) =>
      (component.reactComponentMeta?.props?.[name]?.type?.value ?? [])
        .map(({ value }) => value.replace(/^["']|["']$/g, ''))
        .filter((value) => !shared.includes(value))
        .map((value) => `${component.name}: \`${name}="${value}"\` is not a shared ${name}`),
    ),
  )
}

/**
 * @param {{ type: string, title: string, exportName?: string }[]} entries The built index, in sidebar order.
 * @returns {string[]}
 */
export function findStoryGaps(entries) {
  /** @type {Map<string, string[]>} */
  const stories = new Map()

  for (const { type, title, exportName } of entries)
    if (type === 'story' && exportName)
      stories.set(title, [...(stories.get(title) ?? []), exportName])

  return [...stories].flatMap(([title, names]) => [
    ...(COMPONENT_TIERS.test(title) && !NO_DEFAULT.includes(title) && names[0] !== 'Default'
      ? [`${title}: the first story is \`${names[0]}\`, not \`Default\``]
      : []),
    ...(INPUTS.test(title)
      ? INPUT_STORIES.filter((name) => !names.includes(name)).map(
          (name) => `${title}: an input has no \`${name}\` story`,
        )
      : []),
  ])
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
  const entries = Object.values(JSON.parse(readFileSync(INDEX, 'utf8')).entries)
  const broken = [...findLookGaps(components), ...findStoryGaps(entries)]

  for (const line of broken) console.error(line)

  console.log(
    `${Object.keys(components).length} components read, ${count} description(s) missing, ${broken.length} rule(s) broken.`,
  )
  process.exit(count + broken.length > 0 ? 1 : 0)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main()
