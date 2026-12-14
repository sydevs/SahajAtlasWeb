import { join } from 'node:path'

import { ESLint } from 'eslint'
import { describe, expect, it } from 'vitest'

import { REPO_ROOT } from '../src/test-support/repo-source'

// Through ESLint rather than over the config's text, because what a selector list contains is not
// what a file is linted with: `eslint.config.js`'s own ⚠ holds why every scope covering `src/`
// carries the selector separately, and a hand-edited `files` glob is the way that goes wrong.
const eslint = new ESLint({ cwd: REPO_ROOT })

/** One rule's reports, plus anything ESLint itself raised — an unused directive, a parse failure. */
const reports = async (rule: string, code: string, path: string) => {
  const [result] = await eslint.lintText(code, { filePath: join(REPO_ROOT, path) })

  return result.messages.filter(({ ruleId }) => ruleId === rule || !ruleId)
}

const problems = (code: string, path: string) => reports('no-restricted-syntax', code, path)

const SCHEMA = (call: string) => `import z from 'zod'\n\nexport const S = z.string()${call}\n`

describe('no-restricted-syntax over zod', () => {
  it.each([
    'src/types/probe.ts',
    'src/components/Probe.tsx',
    'src/test-support/probe.ts',
    'src/test-support/probe.tsx',
    'src/probe.test.ts',
  ])('refuses a .refine in %s', async (path) => {
    expect(await problems(SCHEMA('.refine(() => true)'), path)).toHaveLength(1)
  })

  it('refuses a .superRefine too', async () => {
    expect(await problems(SCHEMA('.superRefine(() => {})'), 'src/types/probe.ts')).toHaveLength(1)
  })

  it('names the built-ins to try first', async () => {
    const [problem] = await problems(SCHEMA('.refine(() => true)'), 'src/types/probe.ts')

    for (const builtIn of ['.regex()', '.min()', 'z.email()', 'z.url()', 'z.iso.date()'])
      expect(problem?.message).toContain(builtIn)
  })

  it('leaves a built-in alone', async () => {
    expect(await problems(SCHEMA('.regex(/x/)'), 'src/types/probe.ts')).toEqual([])
  })

  it.each(['email', 'url', 'uuid', 'date', 'datetime'])(
    'refuses z.string().%s() for the top-level parser',
    async (format) => {
      const [problem, ...rest] = await problems(SCHEMA(`.${format}()`), 'src/types/probe.ts')

      expect(problem?.message).toContain('deprecates')
      expect(rest).toEqual([])
    },
  )

  it.each([
    ['a format after a trim, which has no top-level form', SCHEMA('.trim().email()')],
    ['the top-level parser', "import z from 'zod'\n\nexport const S = z.email()\n"],
    ['a format on z.iso', "import z from 'zod'\n\nexport const S = z.iso.date()\n"],
  ])('leaves %s alone', async (_name, code) => {
    expect(await problems(code, 'src/types/probe.ts')).toEqual([])
  })

  // Pins the ⚠ in `eslint.config.js`: the escape works only while the report lands on the method.
  it('is suppressed by a disable above the call', async () => {
    const code =
      "import z from 'zod'\n\nexport const S = z\n  .string()\n" +
      '  // eslint-disable-next-line no-restricted-syntax -- a reason\n  .refine(() => true)\n'

    expect(await problems(code, 'src/types/probe.ts')).toEqual([])
  })
})

// `OWNED` builds one block per owner, and flat config replaces a rule's options per block, so
// what an owner is linted with is only visible through ESLint.
describe('an owned package or platform API', () => {
  const TURF = "import distance from '@turf/distance'\n\nexport default distance\n"
  const RADIX = "import * as Dialog from '@radix-ui/react-dialog'\n\nexport default Dialog\n"
  const FLOATING =
    "import { useFloating } from '@floating-ui/react'\n\nexport default useFloating\n"
  const FETCH = "export const load = () => fetch('/x')\n"
  const CLIPBOARD = 'export const copy = (text: string) => navigator.clipboard.writeText(text)\n'

  it.each([
    ['no-restricted-imports', TURF, 'src/views/probe.ts'],
    ['no-restricted-imports', RADIX, 'src/views/Probe.tsx'],
    ['no-restricted-globals', FETCH, 'src/hooks/probe.ts'],
    ['no-restricted-properties', CLIPBOARD, 'src/views/Probe.tsx'],
  ])('is refused by %s at a call site', async (rule, code, path) => {
    const [problem, ...rest] = await reports(rule, code, path)

    expect(rest).toEqual([])
    expect(problem?.message).toMatch(/@\/|docs\/stack\.md/)
  })

  it.each([
    ['no-restricted-imports', TURF, 'src/lib/geo.ts'],
    ['no-restricted-imports', RADIX, 'src/components/atoms/Probe/Probe.tsx'],
    ['no-restricted-globals', FETCH, 'src/config/api/probe.ts'],
    ['no-restricted-properties', CLIPBOARD, 'src/hooks/use-copy.ts'],
    // A spec may import what its subject wraps.
    ['no-restricted-imports', TURF, 'src/views/probe.test.ts'],
  ])('passes %s in its owner', async (rule, code, path) => {
    expect(await reports(rule, code, path)).toEqual([])
  })

  it('keeps every other ban in an owner', async () => {
    expect(await reports('no-restricted-imports', RADIX, 'src/lib/geo.ts')).toHaveLength(1)
    expect(await reports('no-restricted-globals', FETCH, 'src/hooks/use-copy.ts')).toHaveLength(1)
  })

  it('lets a file inside an owning directory own a second package', async () => {
    const path = 'src/components/atoms/Dropdown/Dropdown.tsx'

    expect(await reports('no-restricted-imports', RADIX, path)).toEqual([])
    expect(await reports('no-restricted-imports', FLOATING, path)).toEqual([])
  })
})

describe('a layer', () => {
  const REACT = "import { useState } from 'react'\n\nexport default useState\n"
  const I18N = "import { useTranslation } from 'react-i18next'\n\nexport { useTranslation }\n"

  it('keeps React out of src/lib, an owner file included', async () => {
    expect(await reports('no-restricted-imports', REACT, 'src/lib/probe.ts')).toHaveLength(1)
    expect(await reports('no-restricted-imports', REACT, 'src/lib/geo.ts')).toHaveLength(1)
    expect(await reports('no-restricted-imports', REACT, 'src/hooks/probe.ts')).toEqual([])
  })

  it('keeps translation out of an atom, and lets a molecule translate', async () => {
    const atom = 'src/components/atoms/Probe/Probe.tsx'

    expect(await reports('no-restricted-imports', I18N, atom)).toHaveLength(1)
    expect(
      await reports('no-restricted-imports', I18N, 'src/components/molecules/Probe/Probe.tsx'),
    ).toEqual([])
  })
})

describe('the smaller bans on shipped code', () => {
  it.each([
    ['no-restricted-imports', "import { x } from '../../lib/x'\n\nexport { x }\n"],
    ['no-restricted-properties', 'export const day = (at: Date) => at.toLocaleDateString()\n'],
    ['no-restricted-syntax', 'export const options = { hour12: true }\n'],
    [
      'no-restricted-syntax',
      "import { createPortal } from 'react-dom'\n\nexport const up = () => createPortal(null, document.body)\n",
    ],
  ])('%s refuses %j', async (rule, code) => {
    expect(await reports(rule, code, 'src/views/Probe.tsx')).toHaveLength(1)
  })

  it('takes a component by name, and leaves a story its default export', async () => {
    const code = 'export default function Probe() {\n  return null\n}\n'

    expect(await problems(code, 'src/components/atoms/Probe/Probe.tsx')).toHaveLength(1)
    expect(await problems(code, 'src/components/atoms/Probe/Probe.stories.tsx')).toEqual([])
    expect(await problems(code, 'src/views/Probe.tsx')).toEqual([])
  })
})
