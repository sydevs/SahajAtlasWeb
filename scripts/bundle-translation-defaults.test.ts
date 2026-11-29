import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { DECLARED_ENGLISH, englishDefaults } from '../src/config/translations'
import { REPO_ROOT, readRepoSource } from '../src/test-support/repo-source'

import bundleTranslationDefaults, { defaultsOnly } from './bundle-translation-defaults.mjs'

/**
 * The plugin that ships only the part of the key declaration the loader reads (#559).
 *
 * ⚠ **The assertion that matters is the LAST one**: the reduced module still builds the exact
 * English the widget boots with. Everything this plugin drops belongs to the contract rather than
 * the bundle, so the only way it can ship a defect is by dropping something `englishDefaults`
 * reads — and what it reads sits on the same node as what it does not.
 */
const DECLARATION_PATH = 'src/config/translations/schema.json'
const DECLARATION = join(REPO_ROOT, DECLARATION_PATH)

const plugin = bundleTranslationDefaults(DECLARATION)
const transform = (code: string, id: string) => plugin.transform(code, id)

describe('defaultsOnly', () => {
  it('keeps a default and its children, and nothing else', () => {
    expect(
      defaultsOnly({
        type: 'object',
        description: 'A tab.',
        preview: { path: '/filters' },
        additionalProperties: false,
        properties: {
          leaf: {
            type: 'string',
            default: 'Clear',
            maxLength: 12,
            strict: true,
            renamedFrom: 'old.key',
            description: 'A note.',
          },
        },
      }),
    ).toEqual({ properties: { leaf: { default: 'Clear' } } })
  })

  it('keeps a translation key that is itself called `description`', () => {
    // `common.report.description` is one. An earlier version swept by key name and took it out of
    // the bundle with every other gate green — a name is metadata outside a `properties` map and
    // a key inside one, and only the tree tells those apart.
    expect(
      defaultsOnly({
        description: 'The report form.',
        properties: {
          description: { type: 'string', default: 'Tell us what went wrong.', description: 'A.' },
        },
      }),
    ).toEqual({ properties: { description: { default: 'Tell us what went wrong.' } } })
  })

  it('keeps the forms of a plural default whole', () => {
    expect(defaultsOnly({ plural: true, default: { one: 'One', other: 'Many' } })).toEqual({
      default: { one: 'One', other: 'Many' },
    })
  })
})

describe('the plugin', () => {
  it('transforms the declaration, and only the declaration', () => {
    expect(transform('{"description":"x"}', DECLARATION)?.code).toBe('{}')
    expect(transform('{"description":"x"}', `${DECLARATION}?raw`)?.code).toBe('{}')
    expect(transform('{"description":"x"}', join(REPO_ROOT, 'package.json'))).toBeNull()
  })

  it('is build-only, so the unit lane and `pnpm dev` read the whole contract', () => {
    // `config/translations.test.ts` asserts that every leaf carries a note, which a reduced
    // module could not satisfy.
    expect(plugin.apply).toBe('build')
    // Vite's own `vite:json` plugin would otherwise turn the module into JavaScript before this
    // ever saw it.
    expect(plugin.enforce).toBe('pre')
  })

  it('leaves the boot English identical', () => {
    const reduced = transform(readRepoSource(DECLARATION_PATH), DECLARATION)!.code

    expect(englishDefaults(JSON.parse(reduced))).toEqual(DECLARED_ENGLISH)
  })
})
