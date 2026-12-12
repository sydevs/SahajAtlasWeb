import { join } from 'node:path'

import { ESLint } from 'eslint'
import { describe, expect, it } from 'vitest'

import { REPO_ROOT } from '../src/test-support/repo-source'

// Flat config REPLACES a rule's options rather than merging them, so every block listing
// `no-restricted-syntax` has to carry every selector that applies in its scope — and `src/` is
// covered by three blocks with different scopes, not one. A fourth block, or a scope edited by
// hand, drops a ban for the files it matches with `pnpm lint` still green (#677).
//
// So this asserts the ban through ESLint itself, at a path in each of those scopes, rather than
// over the config's text: what a selector list contains is not what a file is linted with.
const eslint = new ESLint({
  cwd: REPO_ROOT,
  overrideConfigFile: join(REPO_ROOT, 'eslint.config.js'),
})

const lint = async (code: string, path: string) => {
  const [result] = await eslint.lintText(code, { filePath: join(REPO_ROOT, path) })

  return result.messages
}

const messagesFor = async (code: string, path: string) =>
  (await lint(code, path)).filter((message) => message.ruleId === 'no-restricted-syntax')

const SCHEMA = (call: string) => `import z from 'zod'\n\nexport const S = z.string()${call}\n`

describe('no-restricted-syntax over zod', () => {
  it.each([
    'src/types/probe.ts',
    'src/components/Probe.tsx',
    'src/probe.test.ts',
    'src/test-support/probe.ts',
  ])('refuses a .refine in %s, naming the built-ins', async (path) => {
    const [message, ...rest] = await messagesFor(SCHEMA('.refine(() => true)'), path)

    expect(rest).toEqual([])
    expect(message?.message).toContain('.regex()')
    expect(message?.message).toContain('z.email()')
    expect(message?.message).toContain('z.iso.date()')
  })

  it('refuses a .superRefine too', async () => {
    const messages = await messagesFor(SCHEMA('.superRefine(() => {})'), 'src/types/probe.ts')

    expect(messages).toHaveLength(1)
  })

  it('leaves a built-in alone', async () => {
    const messages = await messagesFor(SCHEMA('.regex(/x/)'), 'src/types/probe.ts')

    expect(messages).toEqual([])
  })

  // The escape the message offers has to work on the line above the call. It only does while the
  // report lands on the method: a report on the `CallExpression` lands at the head of the chain,
  // where the directive suppresses nothing and warns as unused instead.
  it('is suppressed by a disable above the call', async () => {
    const messages = await lint(
      "import z from 'zod'\n\nexport const S = z\n  .string()\n" +
        '  // eslint-disable-next-line no-restricted-syntax -- a reason\n  .refine(() => true)\n',
      'src/types/probe.ts',
    )

    expect(messages.filter((message) => message.ruleId === 'no-restricted-syntax')).toEqual([])
    expect(messages.filter((message) => /Unused eslint-disable/.test(message.message))).toEqual([])
  })
})
