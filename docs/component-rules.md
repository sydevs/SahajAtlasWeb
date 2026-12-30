# Component and story rules

One rule set for every sydevs component library. **SahajAtlasWeb owns this file and
`eslint.components.js`**, and a rule changes here first. What is a repo's own stays in that repo:
its components, its "Which component" page and its sidebar groups.

⚠ **Nothing copies these two anywhere yet.** WeMeditateWeb still reads its own
`docs/rules/design-system.md`, and sydevs/claude-workflow#410 reverted the `contractSync` edge
that would have carried them: only the PR that adopts them there can say which of its rule files
they replace and where `eslint.config.js` imports the lint from. sydevs/WeMeditateWeb#183 is that
PR. Until it lands, a WeMeditateWeb edit to its own copy is refused by nothing.

Each rule ends with what holds it: **lint** (`eslint.components.js`, through `pnpm lint`), a
**check** (a script CI runs), or **review** where nothing mechanical can judge it.

## Props

1. **Everything public has a caller in the app.** A component, a prop and a value of a choice
   each have a use outside stories and specs. A look one call site needs is a `className` there.
   A part one component draws is private to it. The one exception is rule 5: a prop or a set of
   values that comes from a shared type is kept whole. _Check: `pnpm check:usage`._
2. **Names come from the platform.** Use the DOM's name, then Radix's: `disabled`, `checked`,
   `open`, `required`, `value`, `href`. A boolean is a bare adjective (`invalid`, `loading`,
   `external`), with no `is`, `has` or `show` prefix. A callback is `on` plus what happened, and
   reports the value, never a DOM event: `onChange(value)`, `onOpenChange(open)`, `onClose()`,
   `onClick()`. A native field (`Input`, `Textarea`) is the DOM element and keeps its props.
   _Lint._
3. **A flag left out is off.** No boolean defaults to `true`: name the flag for the uncommon
   state (`silent`, `unmarked`). Every other default is written in the function signature and
   nowhere else, which is where the library reads it. _Lint._
4. **One prop per decision, and none for what can be worked out.** Three tests:
   - Can it be read from another prop, from the data or from the container? Drop it. An Alert
     given `onClose` is dismissible; a card prints the distance its record carries; alignment
     that follows the container is CSS.
   - Do two props only make sense together? Make them one, named by its outcomes
     (`layout: 'stack' | 'fit' | 'collapse'`), or one that carries all of it (`external` is the
     new tab, the safe `rel` and the arrow).
   - Is it optional? It is left out, never `| null`.

   _Review. Lint refuses `| null` on a prop and a raw `target="_blank"`._

5. **A shape two components share is declared once**, with the same name, type and meaning
   everywhere: the value, checked and open groups, the field state, a list of choices
   (`options: ChoiceOption[]`), and the looks `color`, `variant` and `size`. A component takes
   the shared type whole. _Lint, and a spec over the library's prop table for the values._
6. **Text is a `string`**: `title`, `description`, `label`, `placeholder`, `help`, `error`.
   Anything richer is `children`. _Lint, on components._
7. **An icon is passed as a component**, `icon={Check}`, and the component draws it. It has no
   size, stroke or colour prop of its own. _Lint._
8. **A component supplies any word that is the same at every call site** ("Close", "Loading",
   "Remove {x}"). A word that varies is a prop. _Lint._
9. **Pick a component by what it does, never by how it looks.** Each look is available on the
   right one: a link can look like a button, and a button like a link. The repo's "Which
   component" page in the library lists them. _Types, and review._
10. **A component is named for its job, and its tier follows what it reads.** Atoms and
    molecules draw from their props and from a wrapper's context. An organism takes the record
    and may read its own store; a value every caller would compute the same way is computed
    inside. _Lint._
11. **Props are declared in one order**, which is the order of the controls: content and data,
    then the looks, the value group (`value`, its default, `onChange`, `onBlur`), flags, other
    callbacks, identity and accessibility, `className`, `ref`. _Lint sorts it: `pnpm lint:fix`._
12. **A component and each prop of its own carry a one-line comment.** A prop's says what it is
    for and never lists the values the control shows. A component's says what it is for, which
    neighbour to use instead, and any pattern its callers must follow. _Check: `pnpm check:docs`._

## Stories

1. **The first story is the most common real use**: `Default` on a component, the most common
   case on a screen. A story sets only what differs from the component's own defaults.
   _Check: `pnpm check:docs`._
2. **A story is a use the app has, or a state the settings cannot reach.** Never one story per
   value of a setting. A screen's or a flow's cases are each a story. `Matrix` only where two
   settings really cross. _Review._
3. **No `argTypes` in a story file.** A wrong control is fixed in the component's props, or once
   for every component in the shared control code. One that neither can fix takes a lint
   exemption on that line, with the reason after `--`. _Lint._
4. **A state the settings cannot reach comes from a `play` script or from the mock**, never from
   a prop. A prop only a unit spec needs is named `initial…`, and no story or app file passes
   one. _Check: `pnpm check:usage`._
5. **Every input has `Default`, `Disabled` and `Invalid`.** _Check: `pnpm check:docs`._
6. **A story file holds one component's stories.** A private part is shown in its owner's. No
   screenshot and no other site's picture is committed. _Review._

## What the kit does

These are properties of the shared Storybook setup, not choices a story author makes.

- **Controls are generated.** Each starts at the component's own default, read from its
  signature at build time. An `icon` is a dropdown of the icons the app uses, an optional
  `onClose` is a switch, and a setting nobody can type has no control. A `value`, `checked` or
  `open` that a story sets follows what the component reports, so no story wraps one in state.
- **The Docs page** is the description, the first story with its settings, then every other
  story once. A screen gets its description and first case only.
- **Framing.** A component that fills its container is shown in a panel-width frame, and
  everything else is centred. A `Matrix` takes the whole canvas.
- **Snippets show the import path the app uses**, and pictures come from a placeholder service.

Two things stay with the author: a story that opens an overlay is tagged, so it draws in its own
frame on the Docs page, and a new family of components is added to the sidebar groups in
`.storybook/main.ts`.

## What each repo keeps

- Its components, and the pattern each one's comment states.
- Its "Which component" page (`docs/which-component.md`), read by agents as a file and shown to
  people in the library through a `WhichComponent.mdx` page.
- Its sidebar groups, and which files each lint list covers (`eslint.config.js`).
