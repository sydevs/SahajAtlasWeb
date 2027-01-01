import react from 'eslint-plugin-react'
import reactHooks from 'eslint-plugin-react-hooks'
import jsxA11y from 'eslint-plugin-jsx-a11y'
import importX from 'eslint-plugin-import-x'
import unusedImports from 'eslint-plugin-unused-imports'
import prettierConfig from 'eslint-config-prettier'
import storybook from 'eslint-plugin-storybook'
import perfectionist from 'eslint-plugin-perfectionist'
import tsParser from '@typescript-eslint/parser'
import tsPlugin from '@typescript-eslint/eslint-plugin'
import reactPackage from 'react/package.json' with { type: 'json' }

import {
  CALL_SITES,
  FLAGS_OFF,
  PROP_NAMES,
  PROP_ORDER,
  SHARED_SHAPES,
  STORIES,
  TEXT_PROPS,
} from './eslint.components.js'

// ⚠ **No `prettier/prettier` rule, deliberately**: `pnpm format:check` gates the same bytes and
// more, so running prettier from inside eslint only paid for it twice — `pnpm lint` measured 16.9s
// with the rule against 8.1s without, 4 cores (#468). `eslint-config-prettier` stays, so eslint's
// own stylistic rules keep out of prettier's way.

// Vite rewrites this expression under the WEB transform, which vitest picks for every jsdom spec,
// so `fileURLToPath` throws AT IMPORT (#302); `src/test-support/repo-source.ts` owns the root.
// ⚠ **Shared by two blocks**, because flat config REPLACES a rule's options rather than merging
// them, so each block listing `no-restricted-syntax` carries every selector that applies there.
const NO_URL_FROM_IMPORT_META = {
  selector:
    'NewExpression[callee.name="URL"][arguments.1.object.type="MetaProperty"][arguments.1.property.name="url"]',
  message:
    'Read a repo file with readRepoSource (src/test-support/repo-source.ts), or, in a .mjs that cannot import it, dirname(fileURLToPath(import.meta.url)) (#302).',
}

// Zod ships a parser for most of what a predicate here hand-rolls (#677).
// ⚠ The report has to land on the METHOD, not on the `CallExpression`: that node starts at the
// head of the chain, so `eslint-disable-next-line` above the `.refine` suppresses nothing and
// the directive itself then warns as unused.
const NO_ZOD_REFINE = {
  selector:
    'CallExpression > MemberExpression.callee > Identifier.property[name=/^(refine|superRefine)$/]',
  message:
    'Try a zod built-in first — .regex(), .min(), z.email(), z.url(), z.iso.date(). Where none fits, disable this line with the reason after `--` (docs/stack.md).',
}

// Read only directly on `.string()`: `.trim().email()` has no top-level form that trims first.
const NO_ZOD_STRING_FORMAT = {
  selector:
    'CallExpression > MemberExpression.callee[object.type="CallExpression"][object.callee.property.name="string"] > Identifier.property[name=/^(base64|base64url|cuid|cuid2|e164|email|emoji|guid|ipv4|ipv6|jwt|nanoid|ulid|url|uuid|date|datetime|duration|time)$/]',
  message:
    'Zod 4 deprecates a format method on z.string(): write the top-level parser — z.email(), z.url(), z.uuid(), z.iso.date().',
}

// ⚠ On the IDENTIFIER, not the import: a namespace `React.forwardRef`, or a destructured
// `await import('react')`, escapes an import ban.
const NO_FORWARD_REF = {
  selector: 'Identifier[name="forwardRef"]',
  message: 'React 19 passes `ref` as an ordinary prop: take it beside the others (#698).',
}

// The selectors that hold in every scope, set as the baseline in the global block below. Flat
// config REPLACES a rule's options per block, so each narrower selector list spreads this rather
// than listing the three — otherwise that block inherits some of them and silently misses the rest.
const EVERY_SCOPE = [NO_ZOD_REFINE, NO_ZOD_STRING_FORMAT, NO_FORWARD_REF]

// One walk of `src/`, in `src/test-support/source-tree.ts` (#286). Nine specs grew their own
// because prose was the only gate. `importNames` is what leaves the single-file readers
// alone: a spec keeping `readFileSync`, `existsSync` or `statSync` is not a walk.
const SOURCE_WALK = ['node:fs', 'fs'].map((name) => ({
  name,
  importNames: ['readdirSync'],
  message: 'Walk src/ through src/test-support/source-tree.ts (#286).',
}))

// One owner per package or platform API: a call site imports the owner, never what it wraps.
// `docs/stack.md` lists the jobs; a row here is one a linter can hold. An owner is a file, or a
// directory as `dir/**`, and a row carrying `dir` holds for that directory alone. A file's block
// carries its directory's rows as well as its own.
const TAILWIND_VARIANTS = {
  group: ['tailwind-variants', 'tailwind-variants/*', 'tailwind-merge'],
  message:
    'Import tv from @/styles/tv: the package entry ships a second merge engine, and bare lite merges nothing.',
}

const MEDIA_QUERY = 'A media query is read through @/config/responsive (docs/stack.md).'
const ON_SCREEN_TIME = 'A date or time on screen is formatted through @/lib/time (docs/stack.md).'
const ON_SCREEN_DISTANCE =
  'A distance on screen is formatted through @/lib/distance (docs/stack.md).'

const OWNED = [
  {
    rule: 'imports',
    dir: 'src/lib/**',
    entry: {
      group: ['react', 'react-dom', 'react-dom/*', 'react-i18next', 'i18next'],
      message: 'src/lib/ is pure domain helpers: no React, no i18n. A hook goes in src/hooks/.',
    },
    owners: [],
  },
  {
    rule: 'imports',
    dir: 'src/components/atoms/**',
    entry: {
      group: ['@tanstack/react-query'],
      message: 'An atom renders from its props: data arrives as props (DESIGN_SYSTEM.md).',
    },
    owners: [],
  },
  {
    rule: 'imports',
    dir: 'src/components/molecules/**',
    entry: {
      group: ['@tanstack/react-query', '@/config/store', '@/config/api', '@/config/api/*'],
      message:
        'A molecule draws from its props: one that reads data is an organism (docs/component-rules.md, Props 10).',
    },
    owners: [],
  },
  {
    rule: 'imports',
    dir: 'src/components/atoms/**',
    entry: {
      group: ['react-router', 'react-router/*', '@/config/store'],
      message:
        'An atom takes a route or stored state as props, or composes the Link atom (DESIGN_SYSTEM.md).',
    },
    // The Link atom IS the anchor: it reads the location it marks current, and records the
    // camera the route leaves behind.
    owners: ['src/components/atoms/Link/Link.tsx'],
  },
  { rule: 'imports', entry: TAILWIND_VARIANTS, owners: ['src/styles/tv.ts'] },
  {
    rule: 'imports',
    entry: {
      group: ['@sentry/browser'],
      message:
        'Report through @/lib/report: a static import puts Sentry in the eager bundle, where report.ts loads it on the first error.',
    },
    owners: [],
  },
  {
    rule: 'imports',
    entry: { group: ['@turf/*'], message: 'Geometry goes through @/lib/geo (docs/stack.md).' },
    owners: [
      'src/lib/geo.ts',
      'src/lib/region-shape.ts',
      'src/hooks/use-map-controller-mapbox.tsx',
    ],
  },
  {
    rule: 'imports',
    entry: {
      group: ['dompurify'],
      message: 'Stored HTML is cleaned by EventDetails/sanitize.ts (docs/stack.md).',
    },
    owners: ['src/components/organisms/EventDetails/sanitize.ts'],
  },
  {
    rule: 'imports',
    entry: {
      group: ['@radix-ui/react-*', 'vaul'],
      message: 'Use the atom in @/components/atoms, or add one there (docs/stack.md).',
    },
    owners: [
      'src/components/atoms/**',
      // A lightbox over a photo shares no part of Modal's skin: no card, no header, its own
      // focus target and a close control drawn to read over an arbitrary image.
      'src/components/molecules/ImageGallery/ImageGallery.tsx',
      // The expanded map's dialog publishes itself as the app's portal target and needs
      // `contain: layout`, which the generic Modal must never carry (src/components/AGENTS.md).
      'src/views/InlineEmbedView/InlineEmbedView.tsx',
    ],
  },
  {
    rule: 'imports',
    entry: {
      group: ['@floating-ui/react'],
      message: 'A floating panel is usePopover or the Popover atom (docs/stack.md).',
    },
    owners: [
      'src/hooks/use-popover.ts',
      // usePopover shares the behaviour, not the markup, so each surface renders its own
      // portal and focus manager. Both already take their geometry from the hook.
      'src/components/atoms/Popover/Popover.tsx',
      'src/components/molecules/ShareContent/ShareContent.tsx',
    ],
  },
  {
    rule: 'globals',
    entry: { name: 'matchMedia', message: MEDIA_QUERY },
    owners: ['src/config/responsive.ts'],
  },
  // ⚠ No `object`: the property form is what reaches `win.matchMedia`, the spelling a frame's own
  // window takes, which an `object: 'window'` entry would miss.
  {
    rule: 'properties',
    entry: { property: 'matchMedia', message: MEDIA_QUERY },
    owners: ['src/config/responsive.ts'],
  },
  ...['DateTimeFormat', 'RelativeTimeFormat'].map((property) => ({
    rule: 'properties',
    entry: { object: 'Intl', property, message: ON_SCREEN_TIME },
    owners: ['src/lib/time.ts'],
  })),
  {
    rule: 'properties',
    entry: { object: 'Intl', property: 'NumberFormat', message: ON_SCREEN_DISTANCE },
    // `formatDistance` owns a distance, and its unit style is an `Intl.NumberFormat`.
    owners: ['src/lib/time.ts', 'src/lib/distance.ts'],
  },
  {
    rule: 'properties',
    entry: {
      object: 'document',
      property: 'head',
      message:
        'The widget adopts its styles into its own root through styles/sheet.ts (src/components/AGENTS.md).',
    },
    // The `@font-face` sheet, which is document-global: a family registered inside the shadow
    // root is not resolvable by the rules the host's document holds. And the classic bridge's
    // module script, which is what later adopts the styles into the widget's own root.
    owners: ['src/styles/fonts.ts', 'src/loader/bridge.ts'],
  },
  {
    rule: 'imports',
    entry: {
      group: ['colord', 'colord/*'],
      message: 'Colour maths lives in @/config/theme (docs/stack.md).',
    },
    owners: ['src/config/theme/**'],
  },
  {
    rule: 'imports',
    entry: { group: ['uqr'], message: 'A QR code comes from @/lib/share/qr (docs/stack.md).' },
    owners: ['src/lib/share/qr.ts'],
  },
  {
    rule: 'globals',
    entry: {
      name: 'fetch',
      message: 'Call SahajCloud through @/config/api, under react-query (docs/stack.md).',
    },
    owners: ['src/config/api/**', 'src/lib/report.ts'],
  },
  {
    rule: 'properties',
    entry: {
      object: 'document',
      property: 'activeElement',
      message:
        'Read focus through @/lib/active-element: inside the shadow root this names the host element.',
    },
    owners: ['src/lib/active-element.ts'],
  },
  {
    rule: 'properties',
    entry: {
      object: 'i18n',
      property: 'dir',
      message: 'Read the direction with useDirection, as Radix does (docs/stack.md).',
    },
    // Each states it once: to Radix, on the embed's root, and on the standalone site's `<html>`.
    owners: ['src/providers.tsx', 'src/Widget.tsx', 'src/App.tsx'],
  },
  {
    rule: 'properties',
    entry: {
      object: 'navigator',
      property: 'clipboard',
      message: 'Copy through useCopy (docs/stack.md).',
    },
    owners: ['src/hooks/use-copy.ts'],
  },
  {
    rule: 'properties',
    entry: {
      object: 'navigator',
      property: 'share',
      message: 'Share through useWebShare (docs/stack.md).',
    },
    owners: ['src/hooks/use-web-share.ts'],
  },
  {
    rule: 'properties',
    entry: {
      object: 'navigator',
      property: 'geolocation',
      message: 'Locate the visitor through useLocator (docs/stack.md).',
    },
    owners: ['src/hooks/use-locator.tsx'],
  },
  {
    rule: 'imports',
    entry: { group: ['../../*'], message: 'Reach another folder through the @/ alias (src/).' },
    owners: [],
  },
  ...['toLocaleDateString', 'toLocaleTimeString'].map((property) => ({
    rule: 'properties',
    entry: { property, message: ON_SCREEN_TIME },
    owners: [],
  })),
]

const SHIPPED = {
  files: ['src/**/*.{ts,tsx}'],
  ignores: ['**/*.{test,spec,stories}.{ts,tsx}', 'src/test-support/**', 'src/mocks/**'],
}

// Kept alike by hand in SahajAtlasWeb, WeMeditateWeb and SahajCloud: change all three.
const owns = (owner, file) =>
  owner === file || (owner.endsWith('/**') && file?.startsWith(owner.slice(0, -2)))

const ownedBy = (owners, file) => owners.some((glob) => owns(glob, file))

// ⚠ Flat config REPLACES a rule's options per block, so every block restates each ban on its
// files: `base`, then the `OWNED` rows `file` does not own. A severity with no options KEEPS
// the earlier block's, hence `off` for an empty list.
// ⚠ `no-restricted-imports` does not see `import()`.
const ownedRules = (file, base = {}) => {
  const live = (rule) => [
    ...(base[rule] ?? []),
    ...OWNED.filter(
      (o) => o.rule === rule && (!o.dir || owns(o.dir, file)) && !ownedBy(o.owners, file),
    ).map(({ entry }) => entry),
  ]
  const list = (entries) => (entries.length ? ['error', ...entries] : 'off')
  const imports = live('imports')
  const split = { paths: imports.filter((e) => e.name), patterns: imports.filter((e) => e.group) }

  return {
    'no-restricted-imports': list(imports.length ? [split] : []),
    'no-restricted-globals': list(live('globals')),
    'no-restricted-properties': list(live('properties')),
  }
}

const shipped = (file) => ownedRules(file, { imports: SOURCE_WALK })

// A directory's block comes before a file's, so a file inside an owning directory keeps both.
const OWNER_BLOCKS = [
  ...new Set(OWNED.flatMap(({ dir, owners }) => (dir ? [dir, ...owners] : owners))),
]
  .sort((a, b) => b.endsWith('/**') - a.endsWith('/**'))
  .map((owner) => ({ files: [owner], ignores: SHIPPED.ignores, rules: shipped(owner) }))

// Not for specs: this list overlaps neither spec block below.
const SHIPPED_SYNTAX = [
  ...EVERY_SCOPE,
  {
    // framer-motion's popLayout pops the outgoing child out of flow with a `<style>` it appends
    // to `document.head`: the host's head, which cannot reach into the shadow root. So in an
    // embed nothing pops, and the drawer's views flickered in beside the outgoing one until
    // `src/views/DrawerStack/ViewLayer.tsx` replaced it.
    selector: 'Literal[value="popLayout"]',
    message:
      'popLayout styles the host document, not the shadow root — overlap the layers absolutely instead (src/views/DrawerStack/ViewLayer.tsx).',
  },
  {
    // Each `motion.*` bundles every feature framer-motion has, which no size budget notices at
    // 17.5 KiB gz, where `m.*` draws the ones `src/providers.tsx` loads.
    selector:
      'ImportDeclaration[source.value="framer-motion"] > ImportSpecifier[imported.name="motion"]',
    message:
      'Import `m`, not `motion`: `motion` bundles every framer-motion feature into the eager graph (src/providers.tsx).',
  },
  {
    selector: 'Property[key.name="hour12"]',
    message: 'Never force a clock: the locale decides 12 or 24 hours (@/lib/time).',
  },
  {
    selector:
      'CallExpression[arguments.length=0] > MemberExpression.callee[property.name=/^toLocale(Lower|Upper)Case$/]',
    message:
      'With no tag this follows the browser, and a Turkish one lowers I to ı: use toLowerCase() or toUpperCase(), or name the locale.',
  },
  {
    selector:
      'CallExpression[callee.name="createPortal"] > MemberExpression.arguments[object.name="document"][property.name="body"]',
    message:
      'Portal into overlayContainer(): document.body is outside the shadow root, so nothing there is styled (src/lib/overlay.ts).',
  },
]

// A component's own comment states each pattern; these are the two lint can see.
const FIELD_WIRING = {
  selector: 'JSXAttribute[name.name="htmlFor"]',
  message: 'InputField names the input inside it through context: pass no `htmlFor`.',
}

const ALERT_ACTIONS = {
  selector:
    'JSXElement[openingElement.name.name="Alert"] JSXOpeningElement[name.name=/^(Button|Link)$/]',
  message: 'An Alert draws its next steps itself: pass them as `actions`.',
}

// Whatever draws a component, stories included (docs/component-rules.md).
const DRAWN = [...SHIPPED_SYNTAX, ...CALL_SITES, FIELD_WIRING, ALERT_ACTIONS]

// ⚠ Flat config REPLACES this rule's options per block, so a file that owns one of the bans gets
// the whole list again without it, in a block after the directory's.
const componentSyntax = (owned = []) => [
  'error',
  ...[...DRAWN, ...PROP_NAMES, ...TEXT_PROPS, ...SHARED_SHAPES, ...FLAGS_OFF].filter(
    (entry) => !owned.includes(entry),
  ),
  {
    // Named exports keep a barrel's surface explicit and an import name greppable.
    selector: 'ExportDefaultDeclaration, ExportAllDeclaration',
    message: 'A component file exports by name, and a barrel lists its surface (DESIGN_SYSTEM.md).',
  },
]

const COMPONENT_BLOCKS = [
  ['src/components/**/*.{ts,tsx}'],
  ['src/components/atoms/props.ts', SHARED_SHAPES],
  ['src/components/molecules/InputField/InputField.tsx', [FIELD_WIRING]],
].map(([file, owned]) => ({
  files: [file],
  ignores: SHIPPED.ignores,
  rules: { 'no-restricted-syntax': componentSyntax(owned) },
}))

export default [
  {
    ignores: [
      'dist/**',
      'dist-browser/**', // the browser lane's own build (pnpm build:browser)
      'build/**', // the component library's static build (pnpm storybook:build)
      'playwright-report/**',
      'test-results/**',
      'node_modules/**',
      'public/**',
      'coverage/**',
      '.claude/**',
      'src/types/payload/**', // generated/synced from SahajCloud via `pnpm types:cms`
      'src/config/live-preview/translation-preview.ts', // synced from SahajCloud by contractSync
    ],
  },
  // shortcut: eslint-plugin-react 7.37.5 and eslint-plugin-jsx-a11y 6.10.2 declare `eslint` ^9.7
  // and ^9, so both run outside their declared range here — upgrade once each declares 10.
  {
    settings: {
      react: {
        // ⚠ Not 'detect': eslint-plugin-react 7.37.5 detects through `context.getFilename`, which
        // ESLint 10 removed, so every file crashes the run.
        version: reactPackage.version,
      },
    },
  },
  react.configs.flat.recommended,
  jsxA11y.flatConfigs.recommended,
  prettierConfig,
  {
    files: ['**/*.{js,jsx,ts,tsx}'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      parser: tsParser,
      parserOptions: {
        ecmaFeatures: {
          jsx: true,
        },
      },
    },
    plugins: {
      '@typescript-eslint': tsPlugin,
      'react-hooks': reactHooks,
      'import-x': importX,
      'unused-imports': unusedImports,
    },
    rules: {
      // ⚠ The baseline, so a scope list cannot go stale: every narrower block setting this rule
      // re-spreads EVERY_SCOPE, and what no block below matches — `.storybook/`, `tests/`, the root
      // configs — is reached here.
      'no-restricted-syntax': ['error', ...EVERY_SCOPE],
      'no-console': ['warn', { allow: ['warn', 'error'] }],
      'react/prop-types': 'off',
      'react/jsx-uses-react': 'off',
      'react/react-in-jsx-scope': 'off',
      'react/no-unescaped-entities': 'off',
      'react-hooks/rules-of-hooks': 'warn',
      // A deliberate omission or re-run trigger takes a narrow `eslint-disable-next-line` with its
      // reason after `--`, never a wider disable: the next array in the same file is still checked.
      'react-hooks/exhaustive-deps': 'warn',
      'jsx-a11y/click-events-have-key-events': 'warn',
      'jsx-a11y/interactive-supports-focus': 'warn',
      'jsx-a11y/no-static-element-interactions': 'warn',
      'no-unused-vars': 'off',
      // A redeclaration written by hand fails here instead of waiting for `pnpm typecheck`.
      // ⚠ It did not catch #370 because that merge went past the merge queue, not because the
      // rule is blind to a merged tree: the gate job runs `pnpm lint` on a `merge_group` entry
      // too, against the tree the merge will produce (#375).
      '@typescript-eslint/no-redeclare': 'error',
      'unused-imports/no-unused-vars': 'off',
      'unused-imports/no-unused-imports': 'warn',
      '@typescript-eslint/no-unused-vars': [
        'warn',
        {
          args: 'after-used',
          ignoreRestSiblings: false,
          argsIgnorePattern: '^_.*?$',
        },
      ],
      'import-x/order': [
        'warn',
        {
          groups: [
            'type',
            'builtin',
            'object',
            'external',
            'internal',
            'parent',
            'sibling',
            'index',
          ],
          'newlines-between': 'always',
        },
      ],
      'react/self-closing-comp': 'warn',
      'react/jsx-sort-props': [
        'warn',
        {
          callbacksLast: true,
          shorthandFirst: true,
          noSortAlphabetically: false,
          reservedFirst: true,
        },
      ],
      'padding-line-between-statements': [
        'warn',
        { blankLine: 'always', prev: '*', next: 'return' },
        { blankLine: 'always', prev: ['const', 'let', 'var'], next: '*' },
        {
          blankLine: 'any',
          prev: ['const', 'let', 'var'],
          next: ['const', 'let', 'var'],
        },
      ],
    },
  },
  {
    // Specs keep the two bans that are about source text, not about ownership: a spec may import
    // the package its subject wraps.
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/test-support/**'],
    rules: {
      'no-restricted-imports': ['error', { paths: SOURCE_WALK, patterns: [TAILWIND_VARIANTS] }],
    },
  },
  { ...SHIPPED, rules: { ...shipped(), 'react/no-danger': 'error' } },
  ...OWNER_BLOCKS,
  {
    // The one place stored HTML is rendered, through `sanitizeDescription`.
    files: ['src/components/organisms/EventDetails/EventDetails.tsx'],
    rules: { 'react/no-danger': 'off' },
  },
  {
    // Stories and mocks too: both reach a visitor's browser, through the component library.
    files: SHIPPED.files,
    ignores: ['**/*.{test,spec}.{ts,tsx}', 'src/test-support/**'],
    rules: { 'no-restricted-syntax': ['error', ...DRAWN] },
  },
  {
    files: ['src/**/*.stories.tsx'],
    rules: { 'no-restricted-syntax': ['error', ...DRAWN, ...STORIES] },
  },
  {
    files: ['src/views/**/*.tsx'],
    ignores: SHIPPED.ignores,
    rules: { 'no-restricted-syntax': ['error', ...DRAWN, ...PROP_NAMES, ...FLAGS_OFF] },
  },
  ...COMPONENT_BLOCKS,
  {
    // `pnpm lint:fix` sorts a props type into the rule's groups, so nobody orders one by hand.
    files: ['src/components/**/*.tsx', 'src/views/**/*.tsx'],
    ignores: SHIPPED.ignores,
    plugins: { perfectionist },
    rules: {
      'perfectionist/sort-object-types': ['warn', ...PROP_ORDER],
      'perfectionist/sort-interfaces': ['warn', ...PROP_ORDER],
    },
  },
  {
    // The non-spec half of the lane's module graph: `source-tree.ts` and the `scripts/*.mjs` a
    // spec imports, with the helpers those import. Shipped code and the build configs are out —
    // `src/styles/fonts.ts` and `.storybook/` write the same form as the Vite asset-URL idiom. Flat
    // config hands a file matching the block below its options whole, so the two never stack.
    files: ['src/test-support/**/*.{ts,tsx}', 'scripts/**/*.mjs'],
    rules: {
      'no-restricted-syntax': ['error', NO_URL_FROM_IMPORT_META, ...EVERY_SCOPE],
    },
  },
  {
    // A spec may not derive a repo root at all, not even the safe way (#289): a hand-rolled one
    // duplicates `readRepoSource` and is what the next author copies. The block above cannot
    // carry this — `repo-source.ts` owns that root, and the `scripts/*.mjs` have no reader to
    // import.
    files: ['**/*.{test,spec}.{ts,tsx}'],
    rules: {
      'no-restricted-syntax': [
        'error',
        NO_URL_FROM_IMPORT_META,
        ...EVERY_SCOPE,
        {
          // Shape-specific, not a ban on `import.meta.url` itself: `src/lib/shadow-patches.test.ts`
          // resolves into `node_modules` with `createRequire(import.meta.url)`, which no
          // repo-relative reader can serve.
          selector:
            'CallExpression[callee.name="fileURLToPath"][arguments.0.object.type="MetaProperty"][arguments.0.property.name="url"]',
          message: 'Read a repo file with readRepoSource (src/test-support/repo-source.ts) (#289).',
        },
      ],
    },
  },
  // Storybook's own rules for a story file: a default export, a story that can be indexed, no
  // import from a renderer package the framework already re-exports.
  ...storybook.configs['flat/recommended'],
]
