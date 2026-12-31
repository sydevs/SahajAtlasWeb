# The component library (Storybook)

The components are previewed and documented in **[Storybook](https://storybook.js.org/)**, published
at `design.sahajatlas.com`. People browse it; coding agents read it through Storybook's own command
line. Companion doc: [`DESIGN_SYSTEM.md`](DESIGN_SYSTEM.md), the component taxonomy.

```bash
pnpm storybook        # dev server (the workflow plugin's `dev-server.sh start library` picks the port)
pnpm storybook:build  # static build into build/ (also a CI gate: a broken story fails it)
pnpm exec storybook tools docs list              # what an agent reads: every component, one line each
pnpm exec storybook tools docs show --id atoms-button   # one component: description, props, first stories
```

**Look a component up before you use it**, and never pass a setting its entry does not list.

## How it is wired

| Piece                         | What it does                                                                                                                                                                                                                         |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `.storybook/main.ts`          | The sidebar sections, each read from one folder. The Storybook version is pinned exactly, to `storybook.version` in claude-workflow's `loop-config.json`.                                                                            |
| `.storybook/vite.config.ts`   | Storybook's own Vite config: the `@/` alias, the flags, the Turnstile challenge page, and SahajCloud's origin pointed at Storybook's own.                                                                                            |
| `.storybook/preview.tsx`      | The decorators (the widget's root around every example, and the one that keeps a controlled setting and its control in step), the Theme and Brand palette toolbar menus, the host-page backgrounds, and the reference-page template. |
| `.storybook/clock.ts`         | Every example starts from one fixed moment and the clock runs on from it, so dates are the same on any day and nothing that ticks is frozen.                                                                                         |
| `.storybook/backend.ts`       | Answers every SahajCloud read from the browser lane's fixtures (`src/mocks/sahajcloud.ts`). The library talks to no API.                                                                                                             |
| `.storybook/i18n.ts`          | Self-contained i18next over the declared English and the screen-reader strings.                                                                                                                                                      |
| `.storybook/static/`          | The library's own `robots.txt` and `_headers`. ⚠ Never `public/`: that is the app's deploy directory.                                                                                                                                |
| `src/storybook/`              | The few helpers a story file may need: `VariantGrid`, `SeedSearchParams`, `StoryAddress`, `NeedsToken`.                                                                                                                              |
| `src/views/story-harness.tsx` | What a view story needs around the view: seeded data, the surface it is drawn in, the drawer's own fences.                                                                                                                           |

## The sidebar follows the folders

`Foundations`, `Atoms`, `Molecules`, `Organisms`, `Views`. A component's place is where its file
lives: **no story file declares a `title`**. A `Proposals` section (`src/proposals/`) is read only
when `STORYBOOK_PROPOSALS` is set, so mock-ups never reach the published sidebar or what agents read.

A page of prose is an `.mdx` file in `src/storybook/`, placed by its own `<Meta title>`:
`WhichComponent.mdx` is Foundations → Which component, and draws `docs/which-component.md`, the
table of which component does which job.

An organism folder that holds several components lists them side by side (`GROUPS` in
`.storybook/main.ts`), each from its own `<Name>.stories.tsx`: in a group of its own where they are
one family (`Organisms/Map`), else straight among the organisms (`Fallbacks/`'s two). ⚠ The group is never named like the folder: Storybook folds a
file named like its group into the group and nests the folder's other components under it. One
component's story file never holds another component's stories.

## Writing a component's stories (atoms, molecules, organisms)

The library's first job is to tell an agent what exists and how the app uses it. A story is one
named state of a component, and everything else is generated from the stories: the sidebar, the
Docs page (description, the first story with its settings, then every other story with its code)
and what `storybook tools docs show` returns (the first three stories as code; the rest by id).

**The rules are [`docs/component-rules.md`](docs/component-rules.md)**, written to be shared
with WeMeditateWeb, which adopts them under sydevs/WeMeditateWeb#183. This section is how this
repo's kit applies them.

One file beside the component, `<Name>.stories.tsx`:

1. **`Default`**, first — the component at its most common real use (a Button reading
   "Register"), set in the meta's `args`. It is the adjustable example on the Docs page and the
   first snippet an agent copies. `export const Default: Story = {}`.
2. **Named states, most used first.** A state earns a story only when
   - the app really uses that configuration and an agent would need to reproduce it (Button:
     `IconOnly`, `Loading`, `AsLink`, `Floating`), or
   - the settings cannot reach it (an open menu, a sent form, a failed read).

   **Never one story per value of a setting** (`Small`, `Medium`, `Large`): the settings table
   lists the values. Lead each with a JSDoc saying when the app is in that state; skip it when the name says it all.

3. **`Matrix`**, last, only where two settings truly cross into a look (colour by style on Button,
   Chip and Alert). Hand-written with `VariantGrid`, no settings, hidden from agents.

```tsx
import type { Meta, StoryObj } from '@storybook/react-vite'

import { Chip } from '@/components/atoms/Chip'
import { MATRIX_SHEET } from '@/storybook'

const meta = {
  component: Chip,
  args: { children: 'Weekly class' },
} satisfies Meta<typeof Chip>

export default meta

type Story = StoryObj<typeof meta>

export const Default: Story = {}

/** A filter the visitor chose, with its own way to drop it. */
export const Dismissible: Story = { args: { color: 'neutral', onClose: fn() } }

export const Matrix: Story = {
  tags: ['!manifest'],
  parameters: MATRIX_SHEET,
  render: () => <>…</>,
}
```

Rules:

- **A state is `args` first.** Write `args` and let the component render; write a `render` only
  to compose (a row of icon buttons) or to hold state a controlled component needs. An `args`
  story keeps its settings adjustable and gives an agent the shortest true snippet.
- **A state the settings cannot reach is scripted, not faked.** Give the story a `play` function
  that does what a visitor does (`storybook/test`: `userEvent`, `within`, `expect`, `fn`), and end
  it on an `expect` for what should now be on screen. Never add a prop to a component so a story
  can show a state. Query by role and name, the way a visitor finds a control; an overlay
  portals to the theme root, so search `within(canvasElement.ownerDocument.body)` for it.
- **Import the component by its `@/` path**, never `./Chip`: the import an agent is shown is the
  one the story file wrote.
- **Every control on a story changes what is drawn, and shows the value it starts at.**
  - **A story names only what it changes.** Each control starts at the component's own default,
    read from its signature when the library is built (`.storybook/prop-table.ts`), and an
    optional flag starts at off. Never repeat a default in `args`.
  - A story never passes a prop that draws nothing on the surface it shows. If its name promises
    something (`Today`), that thing is on screen.
- **No `argTypes` in a story file.** Storybook picks each control from the TypeScript type, so a
  wrong control is fixed in the component's types: a prop the app only ever gives text is
  `string`, not `ReactNode`, and an optional prop is left out, never `| null`, which turns a text
  box or a list of choices into a JSON editor. A control neither that nor the shared code can fix
  takes `// eslint-disable-next-line no-restricted-syntax -- <why>` above its `argTypes`; no
  story has one today. These are set up once for every story, in `.storybook/prop-controls.ts`:
  - a control starts at the component's default;
  - `icon` is a list of the icons the app uses (`@/storybook/icons`). A story writes
    `icon: Check`;
  - an optional `onClose` is an on/off switch. A story writes `onClose: fn()`;
  - an optional choice with no starting value offers `none`, which leaves it out;
  - a setting nobody can type has no control: content (`ReactNode`) unless the story gives it
    text, a DOM node, a `Date`, an `Error`, a record that holds a handler (an Alert's `actions`);
  - a required prop the story leaves out has no control: its harness supplies it, so the
    story's type leaves it out too (`StoryObj<Omit<SearchFiltersProps, 'onChange'>>`);
  - a prop that takes two kinds of value (`ToggleGroup`'s `value`: text or a list) gets the
    control for the kind the story starts with, and none where the story gives it nothing;
  - a unit spec's way into a state (`initialSubmitted`) has no control and no row
    (`.storybook/preview.tsx`).

  These apply to stories of a component declared in its own `<Name>.tsx` beside the story file,
  and read `<Name>Props` and `<Name>`'s signature there.

- **A controlled setting follows its component with no code in the story.** Where a story sets
  `value`, `checked` or `open`, the preview writes what the component reports back to that setting
  (`withBoundControls`, `.storybook/preview.tsx`). A `render` that holds the state itself sends it
  back with `useArgs` (`Modal`, `SearchFilters`). Where a harness holds several pieces a visitor
  types into, key it on the settings that seed them, so a changed setting starts it over
  (`MapSearch`). A flow that reads its own store has no
  controls: each state is a named story that seeds the store before it renders
  (`EventSubmissionForm`).
- A story that draws parts and reads no setting turns its controls off:
  `parameters: { controls: { disable: true } }`.
- Attributes nobody can see (`className`, `id`, `name`, `autoComplete`, `aria-*`, `data-*`) have
  no control anywhere (`.storybook/preview.tsx`). A story still passes the ones real use needs.
- **A state a prop can reach is `args`, never a script.** `defaultOpen: true` opens a Disclosure;
  a `play` that clicks it open is a second story of the same thing.
- **Defaults live in the component's signature** (`size = 'md'`), where the Docs page reads
  them, and are passed on to the `tv()` recipe. Lint refuses a recipe's `defaultVariants`; a
  recipe several components share keeps its own under an exemption that says so, and the
  signature repeats it. No flag defaults to `true`. Never write `@default`.
- **`Matrix` writes `tags: ['!manifest']` out in full.** Storybook reads tags from the source
  text and follows neither a spread nor an import.
- **No frames, no headings, no wrappers.** Storybook centres an example. A component that fills
  its container (an input, an alert, a form) sets `parameters: { frame: 'panel' }` on its meta,
  which draws it at the side panel's width, since centring would shrink it to its content. A
  `Matrix` takes the whole canvas either way (`MATRIX_SHEET` sets `frame: 'canvas'`). A live
  map sets `layout: 'fullscreen'`, because a block with no width of its own collapses when centred.
- **Every input has the same three stories**, `Default`, `Disabled` and `Invalid`,
  and is listed under `Atoms/Inputs` (`INPUTS` in `.storybook/main.ts`); its folder stays in
  `atoms/`. A choice input draws a `ChoiceOption` through
  `atoms/choice-option.tsx`, so a story that shows an icon, hint or count shows it the same way in
  every one. A story that opens an overlay, that uses `refuseSubmissions` or `blockSecurityCheck`,
  or that seeds a store, spreads `OWN_FRAME_STORY` — a frame of its own, so none of the three
  reaches another example. A story needing a taller one spreads `OWN_FRAME_STORY.docs.story` and
  gives its own `height`.
- **The full-width rows are listed together under `Molecules/Lists`** (`LISTS` in
  `.storybook/main.ts`: `List`, `ListItem`, `EventCard`), the way inputs are, and their folders stay
  in `molecules/`. Their stories set `frame: 'panel'`.
- **Links go to real in-widget addresses** (`/world`, `/gb/england/cambridge`). `Link` refuses
  `#`, and draws plain text in its place.
- Fixtures come from `@/mocks/*`. A story that needs the router at an address wraps in
  `StoryAddress`; one that needs URL filters seeds them with `SeedSearchParams` (a **stable**
  `params` value — it seeds once per identity).
- **A view story for a state the page address carries** (`?feedback=confirmed`) sets that address
  in `beforeEach`, because the view reads the real URL. The view removes the answer once read, so
  nothing is left for the next story.

### The writing a Docs page reads

The page and the agent entry are built from the component's own code, so the writing lives there.

- **The component's description is the JSDoc directly above its declaration** (`export function
Chip`), not above its props type, and never on the story file's default export. One to four
  sentences: what it is for, when to use it, and what to use instead when it is the wrong choice.
- **Every prop we declare has a one-line JSDoc: what it decides, in about a dozen words.**
  It never lists the prop's values or its default, which the control beside it already shows,
  and never says when to pick each value: that guidance goes once in the component's
  description. Add a second sentence only for a trap (`The label becomes its tooltip`). `className`,
  `children`, `disabled`, `value`, `id`, `name` and the `on…` handlers need none. A description that only
  repeats the name is refused (`docs/rules/code-comments.md`). Props that React or the DOM
  define are never ours to describe.
- A `//` comment is invisible to the page. Internal notes stay `//`; what a user of the component
  needs moves into the JSDoc.

## Writing a view's stories

A view is a whole screen, so **each case worth seeing is a named story** and there are no case
settings: one way to reach a state, and a link for each. No limit on how many.

```tsx
const meta = { component: EventView, ...VIEW_META, tags: ['!manifest'] } satisfies Meta

export default meta

type Story = StoryObj<ViewArgs>

const eventCase = (event: Event, state: StoryFallbackArg = NO_ERROR): Story => ({
  render: (args) => <EventCase {...args} event={event} state={state} />,
})

export const InPerson = eventCase(mockEvent)

/** Meeting today: the when line says "Today". */
export const Today = eventCase(mockEventToday)
```

- `VIEW_META` (`story-harness.tsx`) gives every view its one setting, **`surface`** — `inline` in a
  host's page, `expanded` in the expanded map's panel, `no-map` for a `map=false` embed — and
  hands it to `ViewStory`. It is the same value `App` takes (`config/mode.ts`).
- `tags: ['!manifest']`, written out: a view is a screen, not a part to build with, so it stays out
  of the component list agents read.
- Wrap the view in `<ViewStory example={…} path={…} seed={…} state={…} surface={surface}>`. Pass
  the case's own `path`: the not-found ladder walks it. `seed` is handed `(client, locale)` — key
  every locale-keyed entry on that locale, never on a hook the case reads for itself.
- A view's own fallbacks are stories of that view — `Loading`, `Empty`, its not-found flavour. The
  fetch failures every view shares (offline, server, config, unknown) are shown once, on
  `Organisms/Fallbacks`, not per view.
- A JSDoc on a case says what is different about it. A case whose name says it all has none.
- The host page is Storybook's own **backgrounds** menu (`HOST_BACKGROUNDS`).
- The map needs `VITE_MAPBOX_ACCESSTOKEN`; without one every view renders map-less.

## The Docs page

A component's Docs page is Storybook's own layout (`.storybook/ComponentPage.tsx`): its name, its
description, `Default` with the settings table, then every other story with its code. Nothing is
written for it; the file exists only to keep `Default` from being listed a second time.

A view's is `ViewPage` (`src/storybook/`): the description and the first case, drawn in a window of
its own. Storybook's page would replay every case, each a whole widget. Change `surface` on a
case's own canvas, not on this page.

## Theme, brand and host page

- **Theme** (toolbar): light or dark, through the same `applyTheme` seam the app uses. Route
  colours through semantic tokens so both read.
- **Direction** (toolbar): left to right or right to left, as the page language sets it in an
  embed. The words stay English.
- **Brand palette** (toolbar): tenant presets through the production `applyPalette`.
- **Backgrounds** (Storybook's own menu): the host pages a widget may sit on. With none chosen a
  component sits on the widget's own background.

## Offline and on any date

Every example draws without SahajCloud and shows the same dates on any day.

- Pictures are placeholders from `picsum.photos`, seeded (`/seed/<name>/<w>/<h>`) so each stays the
  same picture. They are the one thing an example fetches from another site (owner decision).
- Dates are derived from the clock (`src/mocks/events.ts`), which `.storybook/clock.ts` starts at
  one fixed moment. Never write a date into a fixture, and never freeze the clock.
- The exceptions are the examples that draw a Mapbox map: the four under `Organisms/Mapbox`, and a
  view on the `inline` or `expanded` surface. Each shows `NeedsToken`, or falls back to `no-map`,
  without a token, which is how CI builds the library.

## Checks

- `pnpm lint` runs Storybook's own rules over every story file, and the component rules
  (`eslint.components.js`): prop names and types, flags that default to off, the shared shapes,
  no `argTypes`, and the prop order, which `pnpm lint:fix` sorts. `scripts/eslint-config.test.ts`
  holds each one.
- `pnpm test:a11y` audits every story of the build on a phone: axe, the 44px tap floor, the
  keyboard walk. A story it cannot hold still goes in `SKIPPED_STORIES` with its reason.
- `pnpm check:docs` reads the build's record of each component and refuses one, or a setting of
  ours, with no description. A `tv()` variant read through `VariantProps` carries none, so the
  props type declares it again with its JSDoc (`Button.tsx` shows the form). The same read refuses
  a `color` or `size` outside the shared sets, a component whose first story is not `Default`, and
  an input without `Default`, `Disabled` and `Invalid`.
- `pnpm check:usage` reads the TypeScript program and refuses a component nobody draws, a prop
  or a choice no app file passes, and a spec's `initial…` seam an app file passes. A shared prop
  (`atoms/props.ts`, and the looks `color` and `size`) is kept whole. A case judged legitimate is
  an `ALLOWED` entry with its reason, and a stale entry is refused.
- `Foundations` (`src/storybook/foundations/`) draws the live tokens of `globals.css`, so it has
  nothing to regenerate.
