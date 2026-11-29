import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { DECLARED_ENGLISH, englishDefaults } from '../src/config/translations'
import { REPO_ROOT, readRepoSource } from '../src/test-support/repo-source'

import stripTranslatorNotes, { withoutTranslatorNotes } from './strip-translator-notes.mjs'

/**
 * The plugin that keeps the key declaration's translator notes out of the bundle (#559).
 *
 * ⚠ **The assertion that matters is the LAST one**: the stripped module still builds the English
 * the widget boots with. Everything the plugin drops is a note, so the only way it can ship a
 * defect is by taking something `englishDefaults` reads — and a note sits on the same leaf as the
 * default beside it.
 */
const DECLARATION_PATH = 'src/config/translations/schema.json'
const DECLARATION = join(REPO_ROOT, DECLARATION_PATH)

const plugin = stripTranslatorNotes(DECLARATION)
const transform = (code: string, id: string) => plugin.transform(code, id)

describe('withoutTranslatorNotes', () => {
  it('drops a note at any depth, and nothing beside it', () => {
    expect(
      withoutTranslatorNotes({
        type: 'object',
        description: 'A tab.',
        preview: { path: '/filters' },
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
    ).toEqual({
      type: 'object',
      properties: {
        leaf: {
          type: 'string',
          default: 'Clear',
          maxLength: 12,
          strict: true,
          renamedFrom: 'old.key',
        },
      },
    })
  })

  it('keeps a translation key that is itself called `description`', () => {
    // `common.report.description` is one. A sweep by key name took it out of the bundle with
    // every other gate green — the name is metadata outside a `properties` map and a key inside
    // one, and only the tree tells those apart.
    expect(
      withoutTranslatorNotes({
        description: 'The report form.',
        properties: {
          description: { type: 'string', default: 'Tell us what went wrong.', description: 'A.' },
        },
      }),
    ).toEqual({
      properties: { description: { type: 'string', default: 'Tell us what went wrong.' } },
    })
  })

  it('leaves the forms of a plural default alone', () => {
    expect(
      withoutTranslatorNotes({ plural: true, default: { one: 'One', other: 'Many' } }),
    ).toEqual({ plural: true, default: { one: 'One', other: 'Many' } })
  })
})

describe('the plugin', () => {
  it('transforms the declaration, and only the declaration', () => {
    expect(transform('{"description":"x"}', DECLARATION)?.code).toBe('{}')
    expect(transform('{"description":"x"}', `${DECLARATION}?raw`)?.code).toBe('{}')
    expect(transform('{"description":"x"}', join(REPO_ROOT, 'package.json'))).toBeNull()
  })

  it('is build-only, so the unit lane and `pnpm dev` read the notes', () => {
    // `config/translations.test.ts` asserts that every leaf carries one, which a stripped module
    // could not satisfy.
    expect(plugin.apply).toBe('build')
    // Vite's own `vite:json` plugin would otherwise turn the module into JavaScript before this
    // ever saw it.
    expect(plugin.enforce).toBe('pre')
  })

  it('leaves the boot English byte-identical', () => {
    const stripped = transform(readRepoSource(DECLARATION_PATH), DECLARATION)!.code

    expect(englishDefaults(JSON.parse(stripped))).toEqual(DECLARED_ENGLISH)
  })
})
