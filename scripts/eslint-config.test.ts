import { join } from 'node:path'

import { ESLint } from 'eslint'
import { describe, expect, it } from 'vitest'

import { REPO_ROOT } from '../src/test-support/repo-source'

// Through ESLint rather than over the config's text, because what a selector list contains is not
// what a file is linted with: `eslint.config.js`'s own ⚠ holds why every scope covering `src/`
// carries the selector separately. Named rather than discovered from `cwd`, which is also what
// couples this spec to the file so an edit to it selects this (`scripts/select-unit-specs.mjs`).
const eslint = new ESLint({
  cwd: REPO_ROOT,
  overrideConfigFile: join(REPO_ROOT, 'eslint.config.js'),
})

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
    const path = 'src/components/atoms/Popover/Popover.tsx'

    expect(await reports('no-restricted-imports', RADIX, path)).toEqual([])
    expect(await reports('no-restricted-imports', FLOATING, path)).toEqual([])
  })
})

// Owned by nobody, so the ban is in `EVERY_SCOPE`: one case per scope that carries a selector
// list, plus the global baseline, with a spelling each.
describe('forwardRef', () => {
  const IMPORTED =
    "import { forwardRef } from 'react'\n\nexport const Probe = forwardRef(() => null)\n"
  const DYNAMIC =
    'export const fake = async () => {\n' +
    "  const { forwardRef } = await import('react')\n\n  return forwardRef\n}\n"
  const NAMESPACED =
    "import * as React from 'react'\n\nexport const P = React.forwardRef(() => null)\n"

  it.each([
    ['src/components/atoms/Probe/Probe.tsx', IMPORTED],
    ['src/views/Probe.tsx', NAMESPACED],
    ['src/views/probe.test.tsx', DYNAMIC],
    ['src/test-support/probe.ts', IMPORTED],
    // The React outside `src/`, which no block below the global one matches:
    // `.storybook/` holds React files outside `src/` that import components with a `forwardRef`, and a
    // root config is where the next one would be reached for.
    ['.storybook/probe.tsx', IMPORTED],
    ['tests/browser/probe.ts', NAMESPACED],
    ['probe.config.ts', DYNAMIC],
  ])('is refused in %s', async (path, code) => {
    // One report per identifier, so an import and its use each raise one.
    const messages = (await problems(code, path)).map(({ message }) => message)

    expect([...new Set(messages)]).toEqual([expect.stringContaining('ordinary prop')])
  })
})

describe('a media query', () => {
  const WINDOW = "export const dark = () => window.matchMedia('(x)').matches\n"
  const ALIASED = "export const dark = (win: Window) => win.matchMedia('(x)').matches\n"
  const BARE = "export const dark = () => matchMedia('(x)').matches\n"

  it.each([
    ['no-restricted-properties', WINDOW],
    // The spelling a frame's own window takes, which an `object: "window"` entry would miss.
    ['no-restricted-properties', ALIASED],
    ['no-restricted-globals', BARE],
  ])('is refused by %s at a call site', async (rule, code) => {
    const [problem, ...rest] = await reports(rule, code, 'src/hooks/probe.ts')

    expect(rest).toEqual([])
    expect(problem?.message).toContain('@/config/responsive')
  })

  it.each([WINDOW, ALIASED, BARE])('passes in its owner', async (code) => {
    expect(await reports('no-restricted-properties', code, 'src/config/responsive.ts')).toEqual([])
  })

  it('keeps every other ban in that owner', async () => {
    const copy = 'export const copy = (t: string) => navigator.clipboard.writeText(t)\n'

    expect(
      await reports('no-restricted-properties', copy, 'src/config/responsive.ts'),
    ).toHaveLength(1)
  })
})

describe('an Intl formatter', () => {
  const CLOCK = "export const f = new Intl.DateTimeFormat('en')\n"
  const NUMBER = "export const f = new Intl.NumberFormat('en')\n"
  const SINCE = "export const f = new Intl.RelativeTimeFormat('en')\n"

  // Each constructor names the module that owns ITS job, so a distance call site is not sent to
  // the clock's module, which `docs/stack.md` gives a row of its own.
  it.each([
    [CLOCK, '@/lib/time'],
    [SINCE, '@/lib/time'],
    [NUMBER, '@/lib/distance'],
  ])('is refused at a call site, naming its own owner', async (code, owner) => {
    const [problem, ...rest] = await reports('no-restricted-properties', code, 'src/views/probe.ts')

    expect(rest).toEqual([])
    expect(problem?.message).toContain(owner)
  })

  it.each([CLOCK, NUMBER, SINCE])('passes in @/lib/time, which owns all three', async (code) => {
    expect(await reports('no-restricted-properties', code, 'src/lib/time.ts')).toEqual([])
  })

  // A distance's unit style is the only reason that module formats at all, so the clock and the
  // relative form stay refused there.
  it('owns NumberFormat alone in @/lib/distance', async () => {
    expect(await reports('no-restricted-properties', NUMBER, 'src/lib/distance.ts')).toEqual([])
    expect(await reports('no-restricted-properties', CLOCK, 'src/lib/distance.ts')).toHaveLength(1)
    expect(await reports('no-restricted-properties', SINCE, 'src/lib/distance.ts')).toHaveLength(1)
  })

  // The ban names three constructors, so the jobs `Intl` serves elsewhere stay unguarded.
  it.each(['DisplayNames', 'Collator', 'ListFormat', 'Locale'])(
    'leaves Intl.%s alone',
    async (member) => {
      const code = `export const f = new Intl.${member}('en')\n`

      expect(await reports('no-restricted-properties', code, 'src/views/probe.ts')).toEqual([])
    },
  )
})

describe('document.head', () => {
  const APPEND = 'export const add = (node: Node) => document.head.appendChild(node)\n'
  // The owned row keys on the file, so every spelling of the write is refused, not a listed few.
  const HTML =
    "export const add = (css: string) => document.head.insertAdjacentHTML('beforeend', css)\n"

  it.each([APPEND, HTML])('is refused in shipped code', async (code) => {
    const [problem, ...rest] = await reports('no-restricted-properties', code, 'src/views/probe.ts')

    expect(rest).toEqual([])
    expect(problem?.message).toContain('styles/sheet.ts')
  })

  it.each(['src/styles/fonts.ts', 'src/loader/bridge.ts'])('passes in %s', async (path) => {
    expect(await reports('no-restricted-properties', APPEND, path)).toEqual([])
  })
})

describe('a layer', () => {
  const REACT = "import { useState } from 'react'\n\nexport default useState\n"
  const I18N = "import { useTranslation } from 'react-i18next'\n\nexport { useTranslation }\n"
  const QUERY = "import { useQuery } from '@tanstack/react-query'\n\nexport { useQuery }\n"

  it('keeps React out of src/lib, an owner file included', async () => {
    expect(await reports('no-restricted-imports', REACT, 'src/lib/probe.ts')).toHaveLength(1)
    expect(await reports('no-restricted-imports', REACT, 'src/lib/geo.ts')).toHaveLength(1)
    expect(await reports('no-restricted-imports', REACT, 'src/hooks/probe.ts')).toEqual([])
  })

  it('keeps the router and the stores out of an atom, bar the Link atom', async () => {
    const ROUTER = "import { useLocation } from 'react-router'\n\nexport { useLocation }\n"
    const STORE = "import { rememberCamera } from '@/config/store'\n\nexport { rememberCamera }\n"
    const link = 'src/components/atoms/Link/Link.tsx'
    const atom = 'src/components/atoms/Probe/Probe.tsx'

    expect(await reports('no-restricted-imports', ROUTER, atom)).toHaveLength(1)
    expect(await reports('no-restricted-imports', STORE, atom)).toHaveLength(1)
    expect(await reports('no-restricted-imports', ROUTER, link)).toEqual([])
    expect(await reports('no-restricted-imports', STORE, link)).toEqual([])
    expect(
      await reports('no-restricted-imports', ROUTER, 'src/components/molecules/Probe/Probe.tsx'),
    ).toEqual([])
  })

  // An owner is per layer entry, so the Link atom keeps every other ban on its directory.
  it('keeps the other layer bans on an owner of one', async () => {
    expect(
      await reports('no-restricted-imports', QUERY, 'src/components/atoms/Link/Link.tsx'),
    ).toHaveLength(1)
  })

  // An atom supplies its own screen-reader words ("Close", "Loading"), so it may translate.
  it('keeps data fetching out of an atom and a molecule, and lets both translate', async () => {
    const STORE = "import { useMapStore } from '@/config/store'\n\nexport { useMapStore }\n"

    for (const tier of ['atoms', 'molecules']) {
      const path = `src/components/${tier}/Probe/Probe.tsx`

      expect(await reports('no-restricted-imports', QUERY, path)).toHaveLength(1)
      expect(await reports('no-restricted-imports', STORE, path)).toHaveLength(1)
      expect(await reports('no-restricted-imports', I18N, path)).toEqual([])
    }

    const organism = 'src/components/organisms/Probe/Probe.tsx'

    expect(await reports('no-restricted-imports', QUERY, organism)).toEqual([])
    expect(await reports('no-restricted-imports', STORE, organism)).toEqual([])
  })
})

describe('the smaller bans on shipped code', () => {
  it.each([
    ['no-restricted-imports', "import { x } from '../../lib/x'\n\nexport { x }\n"],
    ['no-restricted-properties', 'export const day = (at: Date) => at.toLocaleDateString()\n'],
    ['no-restricted-syntax', 'export const options = { hour12: true }\n'],
    ['no-restricted-syntax', 'export const fold = (code: string) => code.toLocaleLowerCase()\n'],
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

describe('the component rules', () => {
  const atom = 'src/components/atoms/Probe/Probe.tsx'
  const story = 'src/components/atoms/Probe/Probe.stories.tsx'
  const props = (body: string) => `export type ProbeProps = { ${body} }\n`
  const NODE = "import type { ReactNode } from 'react'\n\n"
  const DRAW = (jsx: string) => `export function Probe() {\n  return ${jsx}\n}\n`

  it.each([
    ['Props 2', props('isOpen?: boolean')],
    ['Props 2', props('showArrow?: boolean')],
    ['Props 2', props('onValueChange?: (value: string) => void')],
    ['Props 4', props('name?: string | null')],
    ['Props 5', props('defaultValue?: string')],
    ['Props 5', props('onOpenChange?: (open: boolean) => void')],
    ['Props 5', props('options: string[]')],
    ['Props 6', NODE + props('title?: ReactNode')],
    ['Props 7', props('iconSize?: number')],
    ['Props 8', props('closeLabel?: string')],
    [
      'Props 3',
      'export function Probe({ arrow = true }: { arrow?: boolean }) {\n  return arrow\n}\n',
    ],
    ['Props 3', 'export const Probe = ({ arrow = true }: { arrow?: boolean }) => arrow\n'],
    [
      'Props 3',
      "import { tv } from '@/styles/tv'\n\nexport const probe = tv({ base: 'p-1', defaultVariants: {} })\n",
    ],
    [
      'Props 2',
      "import { tv } from '@/styles/tv'\n\nexport const probe = tv({ variants: { isOpen: { true: 'p-1' } } })\n",
    ],
    ['Props 7', DRAW('<Probe icon={<svg />} />')],
    ['Props 4', DRAW('<a href="/x" target="_blank" />')],
    ['pass no `htmlFor`', DRAW('<label htmlFor="x" />')],
    ['as `actions`', DRAW('<Alert>\n      <Button />\n    </Alert>')],
  ])('refuses what breaks %s: %j', async (rule, code) => {
    const [problem, ...rest] = await problems(code, atom)

    expect(problem?.message).toContain(rule)
    expect(rest).toEqual([])
  })

  it('leaves the shapes the rules ask for alone', async () => {
    const code =
      "import type { ChoiceOption } from '@/components/atoms/props'\n\n" +
      props(
        'label: string; options: ChoiceOption[]; loading?: boolean; name?: string; onSelect?: (value: string) => void',
      ) +
      'export function Probe({ loading = false }: { loading?: boolean }) {\n  return loading\n}\n' +
      'export const helper = ({ deep = true }: { deep?: boolean }) => deep\n'

    expect(await problems(code, atom)).toEqual([])
  })

  it('lets the shared types declare the shared props', async () => {
    const code = props('defaultValue?: string; onOpenChange?: (open: boolean) => void')

    expect(await problems(code, 'src/components/atoms/props.ts')).toEqual([])
  })

  it('holds a screen to the names and leaves its header rich text', async () => {
    const view = 'src/views/Probe.tsx'

    expect(await problems(NODE + props('title?: ReactNode'), view)).toEqual([])
    expect(await problems(props('isOpen?: boolean'), view)).toHaveLength(1)
  })

  it('refuses `argTypes` in a story, bar a line that says why', async () => {
    const meta = (lead: string) => `export const meta = {\n${lead}  argTypes: {},\n}\n`
    const [problem] = await problems(meta(''), story)

    expect(problem?.message).toContain('Stories 3')
    expect(
      await problems(
        meta(
          '  // eslint-disable-next-line no-restricted-syntax -- a control the kit cannot draw\n',
        ),
        story,
      ),
    ).toEqual([])
    expect(await problems(meta(''), atom)).toEqual([])
  })

  it('sorts a props type into the groups, and no other type', async () => {
    const order = (name: string) =>
      reports(
        'perfectionist/sort-object-types',
        `export type ${name} = { className?: string; color?: string; label: string }\n`,
        atom,
      )

    expect(await order('ProbeProps')).not.toEqual([])
    expect(await order('ProbeShape')).toEqual([])
    expect(
      await reports(
        'perfectionist/sort-object-types',
        'export type ProbeProps = { label: string; color?: string; value?: string; onChange?: (value: string) => void; disabled?: boolean; onClose?: () => void; id?: string; className?: string }\n',
        atom,
      ),
    ).toEqual([])
  })
})
