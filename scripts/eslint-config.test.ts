import { join } from 'node:path'

import { ESLint } from 'eslint'
import { describe, expect, it } from 'vitest'

import { REPO_ROOT } from '../src/test-support/repo-source'

// Through ESLint rather than over the config's text, because what a selector list contains is not
// what a file is linted with: `eslint.config.js`'s own ⚠ holds why every scope covering `src/`
// carries the selector separately, and a hand-edited `files` glob is the way that goes wrong.
const eslint = new ESLint({ cwd: REPO_ROOT })

/** `no-restricted-syntax` reports, plus anything ESLint itself raised — an unused directive, a parse failure. */
const problems = async (code: string, path: string) => {
  const [result] = await eslint.lintText(code, { filePath: join(REPO_ROOT, path) })

  return result.messages.filter(({ ruleId }) => ruleId === 'no-restricted-syntax' || !ruleId)
}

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

  // Pins the ⚠ in `eslint.config.js`: the escape works only while the report lands on the method.
  it('is suppressed by a disable above the call', async () => {
    const code =
      "import z from 'zod'\n\nexport const S = z\n  .string()\n" +
      '  // eslint-disable-next-line no-restricted-syntax -- a reason\n  .refine(() => true)\n'

    expect(await problems(code, 'src/types/probe.ts')).toEqual([])
  })
})
