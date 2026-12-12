import react from 'eslint-plugin-react'
import reactHooks from 'eslint-plugin-react-hooks'
import jsxA11y from 'eslint-plugin-jsx-a11y'
import importX from 'eslint-plugin-import-x'
import unusedImports from 'eslint-plugin-unused-imports'
import prettierConfig from 'eslint-config-prettier'
import tsParser from '@typescript-eslint/parser'
import tsPlugin from '@typescript-eslint/eslint-plugin'
import reactPackage from 'react/package.json' with { type: 'json' }

// This is a flat config. It matches the other SY projects: WeMeditateWeb and
// sy-devs-cms. Prettier handles formatting through `.prettierrc`. The lint
// rules below match this project's existing conventions: import order,
// jsx-sort-props, padding lines, and automatic removal of unused imports.
//
// ⚠ **No `prettier/prettier` rule, deliberately**: `pnpm format:check` gates the same bytes and
// more, so running prettier from inside eslint only paid for it twice — `pnpm lint` measured 16.9s
// with the rule against 8.1s without, 4 cores (#468). `eslint-config-prettier` stays, so eslint's
// own stylistic rules keep out of prettier's way.

// Vite rewrites this expression under the WEB transform, which vitest picks for every jsdom
// spec, so `fileURLToPath` throws AT IMPORT and the file dies before one assertion.
// `src/test-support/repo-source.ts` owns the root instead (#302).
//
// ⚠ **Shared by two blocks**, because flat config REPLACES a rule's options rather than merging
// them, so each block listing `no-restricted-syntax` has to carry every selector that applies
// in its scope.
const NO_URL_FROM_IMPORT_META = {
  selector:
    'NewExpression[callee.name="URL"][arguments.1.object.type="MetaProperty"][arguments.1.property.name="url"]',
  message:
    'Read a repo file with readRepoSource (src/test-support/repo-source.ts), or, in a .mjs that cannot import it, dirname(fileURLToPath(import.meta.url)) (#302).',
}

// A predicate re-implements a parser zod already ships, and the reviewer has replaced these by
// hand (#677). `docs/stack.md` carries the same rule for the jobs no selector can hold.
// ⚠ The report has to land on the METHOD, not on the `CallExpression`: that node starts at the
// head of the chain, so `eslint-disable-next-line` above the `.refine` suppresses nothing and
// the directive itself then warns as unused.
const NO_ZOD_REFINE = {
  selector:
    'CallExpression > MemberExpression.callee > Identifier.property[name=/^(refine|superRefine)$/]',
  message:
    'Try a zod built-in first — .regex(), .min(), z.email(), z.url(), z.iso.date(). Where none fits, disable this line with the reason after `--` (docs/stack.md).',
}

export default [
  {
    ignores: [
      'dist/**',
      'dist-browser/**', // the browser lane's own build (pnpm build:browser)
      'build/**', // Ladle's static build output (pnpm ladle:build)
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
    // One walk of `src/`, in `src/test-support/source-tree.ts` (#286). Nine specs grew their own
    // because prose was the only gate. `importNames` is what leaves the single-file readers
    // alone: a spec keeping `readFileSync`, `existsSync` or `statSync` is not a walk.
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/test-support/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: ['node:fs', 'fs'].map((name) => ({
            name,
            importNames: ['readdirSync'],
            message: 'Walk src/ through src/test-support/source-tree.ts (#286).',
          })),
          // `src/styles/tv.ts` carries why, and is the one importer.
          patterns: [
            {
              group: ['tailwind-variants', 'tailwind-variants/*'],
              message:
                'Import tv from @/styles/tv: the package entry ships a second merge engine, and bare lite merges nothing.',
            },
          ],
        },
      ],
    },
  },
  {
    // framer-motion's popLayout pops the outgoing child out of flow with a `<style>` it appends
    // to `document.head` — the host's head, which cannot reach into the widget's shadow root. So
    // in an embed nothing pops, and the incoming view lands beside the outgoing one: the
    // drawer's views flickered in halfway down the panel until
    // `src/views/DrawerStack/ViewLayer.tsx` replaced it. Shipped code only, so this scope
    // overlaps neither block below.
    //
    // `motion` is refused beside it: each `motion.*` bundles every feature framer-motion has,
    // which no size budget notices at 17.5 KiB gz, where `m.*` draws the ones
    // `src/providers.tsx` loads.
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['**/*.{test,spec}.{ts,tsx}', 'src/test-support/**'],
    rules: {
      'no-restricted-syntax': [
        'error',
        NO_ZOD_REFINE,
        {
          selector: 'Literal[value="popLayout"]',
          message:
            'popLayout styles the host document, not the shadow root — overlap the layers absolutely instead (src/views/DrawerStack/ViewLayer.tsx).',
        },
        {
          selector:
            'ImportDeclaration[source.value="framer-motion"] > ImportSpecifier[imported.name="motion"]',
          message:
            'Import `m`, not `motion`: `motion` bundles every framer-motion feature into the eager graph (src/providers.tsx).',
        },
      ],
    },
  },
  {
    // The non-spec half of the lane's module graph: `source-tree.ts` is what the defect actually
    // killed and it is no spec, and every `scripts/*.mjs` a spec imports is in the graph one
    // directory over, with the helpers those import. Shipped code and the build configs are out —
    // `src/styles/fonts.ts` and `.ladle/` write the same form as the Vite asset-URL idiom, which
    // is what the form is for.
    //
    // A `test-support/` spec matches the block below as well, and flat config hands a
    // doubly-matched file that block's options whole — so the two never stack, and this scope
    // is what would still ban the URL form in one if that block ever went.
    files: ['src/test-support/**/*.ts', 'scripts/**/*.mjs'],
    rules: {
      'no-restricted-syntax': ['error', NO_URL_FROM_IMPORT_META, NO_ZOD_REFINE],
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
        NO_ZOD_REFINE,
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
]
