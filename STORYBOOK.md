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

| Piece                         | What it does                                                                                                                                                   |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `.storybook/main.ts`          | The sidebar sections, each read from one folder. The Storybook version is pinned exactly, to `storybook.version` in claude-workflow's `loop-config.json`.      |
| `.storybook/vite.config.ts`   | Storybook's own Vite config: the `@/` alias, the flags, the Turnstile challenge page, and SahajCloud's origin pointed at Storybook's own.                      |
| `.storybook/preview.tsx`      | The decorator (the widget's root around every example), the Theme and Brand palette toolbar menus, the host-page backgrounds, and the reference-page template. |
| `.storybook/clock.ts`         | Every example starts from one fixed moment and the clock runs on from it, so dates are the same on any day and nothing that ticks is frozen.                   |
| `.storybook/backend.ts`       | Answers every SahajCloud read from the browser lane's fixtures (`src/mocks/sahajcloud.ts`). The library talks to no API.                                       |
| `.storybook/i18n.ts`          | Self-contained i18next over the declared English and the screen-reader strings.                                                                                |
| `.storybook/static/`          | The library's own `robots.txt` and `_headers`. ⚠ Never `public/`: that is the app's deploy directory.                                                          |
| `src/storybook/`              | The few helpers a story file may need: `VariantGrid`, `SeedSearchParams`, `StoryAddress`, `NeedsToken`.                                                        |
| `src/views/story-harness.tsx` | What a view story needs around the view: seeded data, the surface it is drawn in, the drawer's own fences.                                                     |

## The sidebar follows the folders

`Foundations`, `Atoms`, `Molecules`, `Organisms`, `Views`. A component's place is where its file
lives: **no story file declares a `title`**. A `Proposals` section (`src/proposals/`) is read only
when `STORYBOOK_PROPOSALS` is set, so mock-ups never reach the published sidebar or what agents read.

## Writing a component's stories (atoms, molecules, organisms)

The library's first job is to tell an agent what exists and how the app uses it. A story is one
named state of a component, and everything else is generated from the stories: the sidebar, the
Docs page (description, the first story with its settings, then every other story with its code)
and what `storybook tools docs show` returns (the first three stories as code; the rest by id).

One file beside the component, `<Name>.stories.tsx`:

1. **`Default`**, first — the component at its most common real settings (a primary Button reading
   "Register"), set in the meta's `args`. It is the adjustable example on the Docs page and the
   first snippet an agent copies. `export const Default: Story = {}`.
2. **Named states, most used first, about six at most.** A state earns a story only when
   - the app really uses that configuration and an agent would need to reproduce it (Button:
     `IconOnly`, `Loading`, `AsLink`, `Floating`), or
   - the settings cannot reach it (an open menu, a sent form, a failed read).

   **Never one story per value of a setting** (`Small`, `Medium`, `Large`): the settings table
   lists the values. A form or a list may pass six, because each outcome is a distinct state.
   Lead each with a JSDoc saying when the app is in that state; skip it when the name says it all.

3. **`Matrix`**, last, only where two settings truly cross into a look (colour by style on Button,
   Chip, Alert, Link, Spinner). Hand-written with `VariantGrid`, no settings, hidden from agents.

```tsx
import type { Meta, StoryObj } from '@storybook/react-vite'

import { Chip } from '@/components/atoms/Chip'
import { MATRIX_SHEET } from '@/storybook'

const meta = {
  component: Chip,
  args: { children: 'Weekly class', color: 'primary', variant: 'flat', size: 'sm' },
} satisfies Meta<typeof Chip>

export default meta

type Story = StoryObj<typeof meta>

export const Default: Story = {}

/** A filter the visitor chose, with its own way to drop it. */
export const Dismissible: Story = { args: { onClose: fn(), closeLabel: 'Remove' } }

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
  - The meta's `args` name each setting that has a default (`variant: 'solid'`, `size: 'md'`),
    because a control shows a value only when the story sets one. Leave a `false` boolean out.
  - A story whose `render` ignores an arg, or that sets `children` to an element, turns that
    control off: `argTypes: { children: { control: false } }`.
  - A story never passes a prop that draws nothing on the surface it shows. If its name promises
    something (`Today`), that thing is on screen.
- **Storybook picks each control from the TypeScript type.** Fix a wrong control in the
  component's types first (a prop the app only ever gives text is `string`, not `ReactNode`).
  `argTypes` is for the two cases types cannot fix, on the meta: a `ReactNode` that takes text
  (`title: { control: 'text' }`) and a slot that takes an element (`icon: { control: false }`).
  Untouched, both get an object editor that crashes the story. No `options`, no `description`.
- Attributes nobody can see (`className`, `id`, `name`, `autoComplete`, `aria-*`, `data-*`) have
  no control anywhere (`.storybook/preview.tsx`). A story still passes the ones real use needs.
- **A state a prop can reach is `args`, never a script.** `defaultOpen: true` opens a Disclosure;
  a `play` that clicks it open is a second story of the same thing.
- **Defaults live in the component's signature** (`size = 'md'`), where the Docs page reads
  them, and are passed on to the `tv()` recipe. Remove the recipe's `defaultVariants` entry where
  the component is the recipe's only caller; a shared recipe keeps its own, and the signature
  repeats it with a `⚠` saying so. Never write `@default`.
- **`Matrix` writes `tags: ['!manifest']` out in full.** Storybook reads tags from the source
  text and follows neither a spread nor an import.
- **No frames, no headings, no wrappers.** Storybook lays an example out. A component that fills
  its container (a form, a panel) sets `parameters: { layout: 'padded' }` on its meta, since
  centring shrinks it to its content; a decorator may give it the width its parent would.
- **Links go to real in-widget addresses** (`/world`, `/gb/england/cambridge`). `Link` refuses
  `#`, and draws plain text in its place.
- Fixtures come from `@/mocks/*`. A story that needs the router at an address wraps in
  `StoryAddress`; one that needs URL filters seeds them with `SeedSearchParams` (a **stable**
  `params` value — it seeds once per identity).

### The writing a Docs page reads

The page and the agent entry are built from the component's own code, so the writing lives there.

- **The component's description is the JSDoc directly above its declaration** (`export function
Chip`), not above its props type, and never on the story file's default export. One to four
  sentences: what it is for, when to use it, and what to use instead when it is the wrong choice.
- **Every prop we declare has a one-line JSDoc: what it decides, in about a dozen words.**
  It never lists the prop's values or its default, which the control beside it already shows,
  and never says when to pick each value: that guidance goes once in the component's
  description. Add a second sentence only for a trap (`Needs an aria-label`). `className`,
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
  the case's own `path`: the not-found ladder walks it.
- A view's own fallbacks are stories of that view — `Loading`, `Empty`, its not-found flavour. The
  fetch failures every view shares (offline, server, config, unknown) are shown once, on
  `Molecules/Fallbacks`, not per view.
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

- `pnpm lint` runs Storybook's own rules over every story file.
- `pnpm test:a11y` audits every story of the build on a phone: axe, the 44px tap floor, the
  keyboard walk. A story it cannot hold still goes in `SKIPPED_STORIES` with its reason.
- `pnpm check:docs` reads the build's record of each component and refuses one, or a setting of
  ours, with no description. A `tv()` variant read through `VariantProps` carries none, so the
  props type declares it again with its JSDoc (`Button.tsx` shows the form).
- `Foundations` (`src/storybook/foundations/`) draws the live tokens of `globals.css`, so it has
  nothing to regenerate.
