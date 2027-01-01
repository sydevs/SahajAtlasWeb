# Code Style

## Formatting (Prettier)

PostToolUse hooks run Prettier and `eslint --fix` after every edit. ⚠ **That hook skips `.md`, `.yml` and `.jsonc` on purpose**, while `pnpm format:check` gates them in CI (#468) — so run `pnpm format` yourself before committing a doc, a workflow or a wrangler config, or the required check reds on a file nothing formatted. `pnpm lint:fix` formats nothing: eslint carries no `prettier/prettier` rule, so `pnpm format` is the only formatter you can run by hand.

**Tailwind class order is automatic**: `prettier-plugin-tailwindcss` sorts every class list, so never reorder one by hand. `tailwindStylesheet` in `.prettierrc` points it at `src/styles/globals.css`, because v4 has no config file for it to find — without that it cannot see our own `@utility` names and sorts them as unknown.

**Tailwind 4 is configured CSS-first.** There is no `tailwind.config.js` — the theme is the `@theme` block in `src/styles/globals.css`, and a token is a CSS variable (`--text-sm`, `--radius-lg`, `--color-primary-9`). An ungenerated class still fails SILENTLY: it stays in the DOM with no CSS behind it, and lint, typecheck and the unit lane all stay green while the style does nothing. **Write every arbitrary length in px, never `rem`.** A `rem` resolves against the host document's root font size from inside the shadow root too, so a host that sets `html { font-size: 62.5% }` rescales every `rem` we ship — it once shrank the side panel to 220px (#238). The `@theme` block re-pins every scale in px for that reason, each namespace cleared with `*: initial` first, and `pnpm build` fails on a `rem` declaration in any sheet. Two consequences worth knowing: the `--text-*` scale deliberately stops at `2xl`, so `text-3xl` generates nothing; and **this sheet can never ship a cascade layer** — an author layer loses to a host page's unlayered rules (#156), so Tailwind's parts are imported without a `layer()` clause and `scripts/postcss-scope-widget.mjs` flattens what remains. After you add a utility class that nothing else in the repo already uses, check the element's **computed** style. Do not assume the class works.

**A hand-written `var()` fails silently in the same way, and worse.** A name nothing declares voids its whole declaration at computed-value time, so an inherited property falls back to the HOST page's value — `host-reset.css` restated `color: hsl(var(--foreground))`, a property declared nowhere, and handed every host control of the widget's text colour for as long as the file existed (#262). `pnpm build` now gates this: check 5 in `scripts/assert-css-scoped.mjs` fails on any fallbackless `var()` in the emitted CSS naming a property no sheet in the build declares. ⚠ **Do not reach for a source-level check instead** — Tailwind tree-shakes `@theme`, so a token you can see in `globals.css` ships only while some utility still retains it, and `--color-foreground` survives today only because `text-foreground` has a call site. Give a `var()` a fallback, or declare the property. Only a pinned library whose own JS sets the value belongs in that gate's allowlist.

## Imports

- Use the **`@/` alias** (`@/components/...`, `@/config/...`, `@/types`), not deep relative paths. It maps to `src/` in both Vite and `tsconfig.json`.
- **`unused-imports/no-unused-imports` strips dead imports on every fix, and the PostToolUse hook runs that fix after every edit**. An import added in a separate edit from its first use gets stripped before the use lands. Typecheck then fails with "Cannot find name." Add the import and its usage together, in one edit — never the import alone, first.

## Naming

- Components export as PascalCase. Hooks export as camelCase `useX`. Zustand stores are `useX` hooks too — `State` is not a suffix convention.
- **Export style**: components and hooks use **named** exports. Pages, layouts, and entry/singleton modules (`App`, `Widget`, `providers`, `config/api/*`, `config/i18n`) use default exports.
- **Props types**: name them `<Component>Props` (e.g. `EventCardProps`). On a name clash with an imported type, alias the **import**, not ours — the exported type keeps its name (see `DESIGN_SYSTEM.md`).
- **Say `SahajCloud`, never `CMS`** — in type names and identifiers, and in prose where you mean the API itself. The API has a name, and `CMS` reads as a category; prose may still say "the CMS" for the category (the root `AGENTS.md` i18n bullet: "the live wording is the CMS's"). A type pinning a schema to the synced types is `PinnedToSahajCloud`, and its helpers are `SahajCloudFormField` and `SahajCloudBlock` (see `src/types/report.ts` and `docs/rules/data-layer.md`). ⚠ A helper that names no SahajCloud type is named for its function instead — `PartialZodShape<T>` (`src/types/zod-shape.ts`) takes any `T`.

## TypeScript

- Run `pnpm typecheck` before you open a PR. No hook type-checks an edit: per-file errors come from the TypeScript language server, if one is attached, and cross-file breakage needs the full run.

## Hook dependencies

- **`react-hooks/exhaustive-deps` is on, and `pnpm lint` fails on it.** Correct the array where every value it would add is stable. Where the array is the design — a mount-only effect, a dependency listed purely to re-run a read, a key standing in for a fresh array — keep it and say why on a narrow `// eslint-disable-next-line react-hooks/exhaustive-deps -- <reason>`. ⚠ Adding the "missing" dependency to one of those changes when the effect runs: `useFrameOnTop` would re-frame the camera on every render.

## Copy and locale

- **A function that reads the locale takes `t` from `useLocale()`; one that needs only copy calls `useTranslation()`. Never both**, which doubles its i18next subscription. Neither suspends, so either may run in the loading and error chrome.

## Dates and times

- **Every date, time and distance on screen is formatted through `@/lib/time`** (distances through `formatDistance`), given `useLocale().formatLocale`. ⚠ **A FORMAT's region takes `useLocale().formatRegion` beside it** — `formatLocale`'s own region is picked for date order and reads `en-GB` for a pt-BR visitor, so `formatDistance` and `firstWeekday` each take the visitor's region as well. Where the viewer is _standing_ stays `useViewerCountry()`, which answers the IP country first and that same browser region after it. Never assemble a time, a day period or a date by hand, and never force `hour12`. A machine format (a form value, an ICS stamp, a calendar entry's wall-clock strings) is data and stays a `toFormat`.

## Environment variables

Client code reads env vars through `import.meta.env.VITE_*`. See `docs/environment.md` for the canonical reference: which prefix reaches the bundle, and where secrets belong.

## Icons and emojis

- Do not use emojis as UI icons. Interface glyphs come from **`lucide-react`**, imported at the call site: one 24px grid, 2px stroke, round caps and joins, outline only. Radix primitives and our atoms accept icon slots.
- **`src/components/atoms/Icons/` holds the icons that are ours**, beside the Icons story and its usage spec: `MeditateFigure`, the We Meditate app's meditating figure, which Lucide lacks, and the mirroring chevrons `ChevronBack` and `ChevronForward`. Lucide ships no brand icons, and redrawing a third party's is a trademark problem, so no other brand mark belongs here.
- **An atom draws its `icon` through `Glyph`** (`atoms/Icons`): 1em square, with a default font size the atom picks from its own `size`, so a glyph's size is a font size. A call site changes one glyph with the `icon:` variant on the atom's `className` (`icon:text-[16px]`, `icon:stroke-3`; `@custom-variant icon` in `globals.css`). Our own glyphs draw at 1em and take a class (`size-6`, `text-[24px]`); none takes a `size` prop. `SpinnerGlyph` is the one spinning ring: `Spinner` wraps it in a live region, and a control that already says it is busy draws it bare.
- **A directional glyph passed as an `icon` comes from `atoms/Icons`** (`ChevronBack`, `ChevronForward`), which mirrors it in RTL. Lucide has no mirroring prop, so a glyph drawn directly at a call site declares `rtl:-scale-x-100` itself. **A list row is the one exception**: its chevron is `ListRow`'s own (`molecules/List/List.tsx`), which carries the size and the flip for both row kinds, so a class row and a place row cannot drift apart. `ListItem` takes its `icon` as a component like any other and draws it through `Glyph` in its own slot (20px, 18px in an `action` row); a call site changes one with `icon:text-[Npx]` on the row's `className`. Symmetric glyphs (globe, calendar, pin, share) never mirror, and neither does an arrow pointing up and to the side — the external-link arrow, or Directions' `Navigation` arrow.
- **The Icons story's gallery shows real USAGE, not a catalogue**: `Icons.usage.test.tsx` fails the lane when a newly used glyph is unlisted, or a listed one loses its last call site. The story links to lucide.dev for every other icon.
