import { describe, expect, it } from 'vitest'

import { DECLARED_ENGLISH, englishDefaults } from '../src/config/translations'
import declaration from '../src/config/translations/schema.json' with { type: 'json' }

import bundleTranslationDefaults, { defaultsOnly } from './bundle-translation-defaults.mjs'

/**
 * The plugin that ships only the part of the key declaration the loader reads (#559).
 *
 * ⚠ **The assertion that matters is the LAST one**: the reduced module still builds the exact
 * English the widget boots with. Everything this plugin drops belongs to the contract rather than
 * the bundle, so the only way it can ship a defect is by dropping something `englishDefaults`
 * reads — and what it reads sits on the same node as what it does not.
 *
 * `apply` and `enforce` are deliberately NOT asserted: what those settings mean is Vite's, so a
 * spec restating them would prove only that the object literal was not edited. The plugin's own
 * docblock carries why each is set.
 */
const DECLARATION = '/repo/src/config/translations/schema.json'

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

  it('drops a `reader` subtree whole', () => {
    // SahajCloud reads those keys and no widget surface renders them (sydevs/SahajCloud#1324), so
    // shipping their English costs a host page bytes nothing can read. The node goes rather than
    // its `default`, or an empty group would reach the bundle as a key with no value.
    expect(
      defaultsOnly({
        properties: {
          widget: { type: 'string', default: 'Back', description: 'A.' },
          emails: {
            type: 'object',
            reader: 'sahajcloud',
            description: 'Registrant mail.',
            properties: {
              subject: { type: 'string', default: "You're registered", description: 'B.' },
            },
          },
        },
      }),
    ).toEqual({ properties: { widget: { default: 'Back' } } })
  })

  it('keeps a plural leaf whole, flag included', () => {
    // The flag is what `englishDefaults` reads to spread the forms, so dropping it rendered every
    // plural key blank — caught by the last assertion in this file, not by any gate above it.
    expect(defaultsOnly({ plural: true, default: { one: 'One', other: 'Many' } })).toEqual({
      plural: true,
      default: { one: 'One', other: 'Many' },
    })
  })
})

describe('the plugin', () => {
  it('transforms the declaration, and only the declaration', () => {
    expect(transform('{"description":"x"}', DECLARATION)?.code).toBe('{}')
    expect(transform('{"description":"x"}', `${DECLARATION}?raw`)?.code).toBe('{}')
    expect(transform('{"description":"x"}', '/repo/package.json')).toBeNull()
  })

  it('leaves the boot English identical', () => {
    const reduced = transform(JSON.stringify(declaration), DECLARATION)!.code

    expect(englishDefaults(JSON.parse(reduced))).toEqual(DECLARED_ENGLISH)
  })
})
