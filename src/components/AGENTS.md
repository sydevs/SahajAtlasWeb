# Components (Radix + Tailwind)

> **Taxonomy and conventions live in [`DESIGN_SYSTEM.md`](../../DESIGN_SYSTEM.md)**
> (atoms / molecules / organisms, named exports + per-tier barrels, props typing,
> `tailwind-variants`, when to wrap a primitive). Story and preview conventions live in
> [`STORYBOOK.md`](../../STORYBOOK.md) (Ladle). Read those before adding a component.

## Prefer the existing atoms, then Radix

**There is no NextUI in this repo.** We removed it in favor of
[Radix UI](https://www.radix-ui.com) primitives plus `tailwind-variants`. Do not
reach for `@nextui-org/react` — it is not a dependency.

Before hand-rolling UI, check in this order:

1. **`src/components/atoms/`** — its atoms already exist and carry the app's tokens
   and focus behavior. Drawer (vaul) is the surface for anything that is a _place_ in
   the URL-driven stack. Modal (Radix Dialog) is the ephemeral surface that never
   touches the URL or history. `Select` is the list picker. Every form-control atom
   shares one error and active-state interface: **`isInvalid`**
   (danger visual plus `aria-invalid`, with `aria-describedby` for the error text)
   and **`highlight`** (tints the _unselected_ state, no layout shift, to flag an
   active filter). See `DESIGN_SYSTEM.md`.
2. **Radix** for an unstyled primitive to build on. Radix owns the interaction and
   ARIA. We own the Tailwind skin.
3. Only then write something new, in the right atomic tier per `DESIGN_SYSTEM.md`.

**Every form is one kit**: `FormField` around the form atoms, wired through its render prop.
Don't hand-roll a radio, a segmented control or a field shell. `DESIGN_SYSTEM.md` § One form kit
lists the set, and the FormField story's "Form atoms" section shows it.

## Styling

- Tailwind 4 utility classes are the default. For components with variants
  (size, color, state), use **`tailwind-variants`** (`tv(...)`, imported from
  `@/styles/tv`) instead of ad-hoc `clsx` string concatenation — it is already a dependency
  and matches the Radix + Tailwind styling model. See `src/components/atoms/Chip/Chip.tsx`
  for the reference.
- `clsx` is fine for simple conditional class joins.
- Global styles and Tailwind layers live in `src/styles/globals.css`. The build hands
  every CSS chunk to `src/styles/sheet.ts`, and each entry adopts it into the root that
  owns it — the embed's shadow root, or the standalone shell's document (#236). Do not rely on a
  separate stylesheet `<link>`, and do not append a `<style>` to `document.head`: a
  document sheet cannot reach into the shadow root.

**The CSS-scoping invariant is "the element a rule PAINTS is inside the widget," not
"the selector string starts with the scope prefix."** The minifier runs after scoping
and can fold the prefix into the middle of a selector, so a head-anchored check would
wrongly flag sound CSS as a leak (issue #104). Read this before touching the scoping
pipeline or its check.

- **The scoping pass is mechanical, not a rule you follow** (issue #91). The embed's
  sheet is adopted by a shadow root since #236, so it no longer lands in the host
  document — and the STANDALONE build and Ladle put it on `<html class="sy-atlas">`,
  the document root, so the prefix confines nothing there either. What the pass is for
  is the collapse onto `.sy-atlas`, the only thing that defines the theme tokens inside
  the shadow root; `scripts/postcss-scope-widget.mjs` owns that argument. It runs
  last in the PostCSS chain and rewrites every emitted selector to `:where(.sy-atlas)`
  — Preflight, generated utilities, and the third-party sheets we `@import` (mapbox-gl,
  vaul, Radix Colors) included — and it namespaces every `@keyframes`.
  `scripts/assert-css-scoped.mjs` reads the CSS back out of the built bundle and
  fails `pnpm build` if anything escapes. Write plain selectors in `globals.css`.
  Hand-scoping is not required. Three namespaces are document-global and carry no
  selector to scope: `@keyframes`, which the pass renames, plus `@font-face` families
  and `@property` names, which it cannot — Tailwind writes the `var()` refs itself — so
  the gate allowlists those two by name. Registering one of our own fails the build.
- **The check walks left from the subject instead of anchoring the head** (issue #104);
  `isSelectorScoped`'s docblock in `scripts/postcss-scope-widget.mjs` says why. Two
  results: we are **not** the last stage to rewrite a selector, so do not assume the
  emitted form matches what the pass wrote; and a red gate can mean "not confined"
  rather than "leaks" — the message says which.
- **Three things the pass does NOT cover:**
  - A selector you write against `.sy-atlas` yourself passes through untouched. Use
    this to address the theme ROOT (also where the light/dark class lives), not
    something inside it.
  - CSS a library injects at RUNTIME never reaches the pass. vaul did this and leaked
    a bare `@keyframes fadeIn` into host pages until we patched it out
    (`patches/vaul@1.1.2.patch`). A new dependency that injects its own `<style>`
    needs its own scoping fix.
  - The prefix is `:where()` on purpose. Never simplify it to a bare class: `:where()`
    contributes zero specificity, so the cascade inside the widget stays unchanged. A
    bare `.sy-atlas` lifts every rule by one class, which then outranks runtime-injected
    third-party CSS — it once broke the Mapbox geocoder's input padding and put the
    search icon on top of the placeholder.
- **The scope class must stay on the theme root**, the same element as the light/dark
  class and `dir` — the scoped `dark:` and `rtl:` variants resolve both against one
  ancestor. `src/Widget.tsx` (embedded), `index.html` (standalone), and the Ladle
  decorator all apply it. `src/lib/scope.ts` owns the name, and
  `scripts/postcss-scope-widget.test.ts` fails if the four drift apart.
- **An overlay that portals to `document.body` renders unstyled.** Everything must
  portal to `overlayContainer()` (`src/lib/overlay.ts`), which targets the theme root
  — inside the scope, unlike `document.body`.
  **While the inline embed's map is expanded, that call returns the expanded
  dialog instead** (issue #161). This is not tidiness: the surface is a MODAL Radix Dialog,
  so it traps focus in its own content and hides its siblings from assistive
  technology, and a drawer portaled beside it would be unreachable by keyboard. The
  surface is the one caller that must NOT see the override — a portal cannot render
  into its own subtree — so it reads `widgetOverlayContainer()` instead. It is a
  module singleton for the same reason the theme root is: `overlayContainer()` is
  called from render bodies inside third-party portals (vaul, Floating UI) that no
  context of ours can reach.
- **Host-authored rich text is sanitized by an allowlist, and the allowlist must be
  load-bearing.** `sanitizeDescription` (`organisms/EventDetails/sanitize.ts`) is the
  only DOMPurify call in the repo. Two ways it went silently inert before: an option
  that _replaces_ rather than intersects `ALLOWED_TAGS` (`USE_PROFILES` did exactly
  that, so the real policy became the full HTML profile), and options independent of
  `ALLOWED_ATTR` entirely — `ALLOW_DATA_ATTR` / `ALLOW_ARIA_ATTR` default to **true**
  and must be turned off by name. This markup lands on a HOST page, so the stakes are
  `style` overlays, `img src` beacons, `form` credential prompts, and live
  `data-vaul-*` hooks. Assert on the sanitizer's output whenever you change its
  config — nothing else will catch a regression (issue #101).
- **Host-authored rich text carries the `.colored-links` utility**, which owns the
  whole treatment for that content: link color AND `break-words`. One unbreakable run
  (a pasted URL, or the U+2800 braille blanks some authors use for spacing) otherwise
  widens the scroll container and gives the drawer a horizontal scrollbar. The
  Drawer's body slot is `overflow-x-hidden` as a backstop, not the fix.

## Widget and embedding constraints

This app ships as the `<sahaj-atlas>` custom element (`src/Widget.tsx`) embedded in
host pages, and it also runs standalone in dev. Because of that:

- **Routing is a query parameter on the host's URL** — `?atlas=/gb/london` (#154).
  `AtlasRouter` (`src/router.tsx`) runs over a hand-written `History`
  (`src/lib/atlas-history.ts`). The mount decision is `mountDecision`
  (`src/lib/shape/routing.ts`), made once at mount. Build links with react-router's
  `<Link>` / `useNavigate`, and never hand-build the parameter — `hrefFor` owns its
  encoding, including the `/` and `,` it restores so a shared link stays readable.
  The widget has no opinion about the host's `#anchor`: it never reads or writes the
  fragment, bar its own pre-#154 `#!/…` and `#/!/…` links, which `createQueryHistory` moves
  into today's URL at boot (`LEGACY_FRAGMENT`).
  **`memory` mode is a degradation**, taken only where the document refuses
  `replaceState`. ⚠ It is NOT the same as a sandboxed iframe: in Chrome 151 a real
  `sandbox="allow-scripts"` frame has an opaque origin (`localStorage` throws) but
  still permits `replaceState` and `pushState`. A sandbox blocks `window.open`, not
  history writes.
  **`routing=path` takes its prefix from the client record's `canonical.embed`**,
  never from a script parameter — that is the same value SahajCloud composes
  canonical URLs from, and two independent copies could disagree. The route is then
  the pathname under that prefix, and `?atlas=` carries whatever the path does not:
  one claimed parameter, one encoder, in both modes.
  ⚠ **That prefix arrives over the network, so path mode WAITS for the client record
  before it builds a router** (`AtlasBoot`, `src/Widget.tsx`). Query mode never
  reaches that code. Every unhonorable path config falls back to query and reports
  why — no prefix on the record, or a page served outside it.
  **`file://` is explicitly not supported, and nothing may be built to accommodate
  it.** A `file://` document has no origin the API will accept and no CORS, so the
  widget fails before its router does. A branch whose only case is a configuration we
  do not support is never exercised, and it is never right — apply the same
  reasoning before adding insurance for any other unsupported host.
  ⚠ **The trap the history exists to avoid**: `Router` defaults `location.key` to a
  constant, so a history that does not mint one per entry collapses every
  `rememberCamera(location.key)` snapshot into a single bucket, and back-navigation
  restores the wrong viewport. `routing.router.test.tsx` asserts distinct keys.
- **Ask, don't infer** — never `window.location`. **"Can this route be handed to
  somebody?"** is `useHrefFor()` (`src/config/routing.tsx`), `undefined` in memory
  mode. **"Is the route on screen in the URL?"** is `linkable` on `WidgetMode`
  (`src/config/mode.ts`).
  **Never put `window.location.href` in front of a viewer.** For an event, ask
  `useShareUrl(event.webUrl, event.path)`: on a host page that can carry the route
  (`canonicalViable`, what the loader measured) the event's URL there wins, even over a
  canonical on another site; elsewhere the canonical wins, and either stands in for the other. `undefined` means render no share block — not the host
  page's own address, which names their article, not the meditation.
- **One `<sahaj-atlas>` per page.** `connectedCallback` refuses a second element,
  since the API key and the theme root are page-global singletons it
  would silently share. A second copy of the embed script is also a no-op
  (`customElements.get` guard). Both report via `reportIntegrationWarning`.
- Do not assume control of `<head>`, global CSS, or the full viewport — the host
  page owns those. Scope styles to the widget's own DOM.
- **The one thing the widget writes onto the host's own `<html>` is the readiness
  marker** (`data-sahaj-atlas-ready`, `src/lib/readiness.ts`, issue #153).
  SahajCloud verifies an embed by loading the host page through Cloudflare Browser
  Rendering and reading the DOM back, so the evidence has to sit at the top of the
  document. Two properties keep it honest. It publishes **only after React commits**
  (a mount effect in `Widget.tsx`), because a marker written on script load could
  attest to a page whose widget never rendered. And it is **removed with
  page-global ownership** (`releaseAnnouncement`), so it cannot outlive the widget it
  vouches for on a host SPA that unmounted it. It attests the routing the router
  _actually_ uses (`MountDecision.routing`), not the `routing` parameter somebody
  configured.
- **What a host can observe is documented in `docs/embedding.md`** — its
  `## Parameters` table, the CSP contract, sizing, the URL shape, the style-tag
  ids. It is the only doc an embedding site reads, so a change here that a host
  could notice is not finished until that guide (and `CHANGELOG.md`) says so, in
  the same PR. See the root `AGENTS.md` for the full rule.
- Provider stack lives in `src/providers.tsx`; `BrandTheme` mounts in `App`. Add new context
  providers to `providers.tsx`, not scattered across the tree.

## Responsive: which signal answers which question (issue #107)

The widget is embedded in layouts we do not own, so **"how big is the screen" and
"how big are we" are different questions** — and most of the app wants the second.
**Every responsive decision measures its own box through a ResizeObserver, not the
browser window.** Every decision names one of three signals
(`src/config/responsive.ts`):

- **container** — `useIsWide(element)`, measured once: on a map by `MapboxControllerProvider`
  (the frame), map-less by `DrawerStack` (its own box). Everything else reads it back off
  `WidgetWidthContext` with `useIsWideWidget()`.
- **viewport** — `useIsWideViewport()`. Only where the screen genuinely is the
  question.
- **input** — `useCoarsePointer()`. For affordances that depend on the device.

**Reaching for the wrong signal fails silently**, so `src/config/responsive.test.ts`
asserts the viewport call sites as a closed list, the way `href.test.ts` pins the
app's JSX anchors. A fourth call site turns the unit lane red instead of
shipping a narrow embed that quietly behaves like a desktop.

| Behavior                                                                                                                                                        | Signal                                                                                 | Why                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Drawer direction — left panel vs. bottom sheet (`DrawerStack`)                                                                                                  | container (the inline column, or the frame)                                            | A fit question: does a 384px side panel leave usable space beside it? The expanded map's frame is its dialog.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Drag handle, swipe-dismiss, `handleOnly`, the snap ladder                                                                                                       | container (follows direction)                                                          | The handle exists only for a bottom sheet, which is the Drawer atom's own default. Every drawer sits over a map and is dismissible, so the handle never advertises a drag that is not there.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Filter-overlay direction (right vs. bottom)                                                                                                                     | container                                                                              | Same panel-vs-sheet question, same answer.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Filter buttons vs. the Filters button (`useFilterButtonsShown`)                                                                                                 | container (follows direction), or the inline mode                                      | The buttons show over the map wherever the panel sits beside it, wrapping where the map is narrow, and always in the inline embed's toolbar above its map. The full-width calendar carries them in its header instead (`isCalendarFullWidth`), except inline.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Sticky Register bar (`EventView`)                                                                                                                               | container                                                                              | A snap sheet can scroll the CTA out of sight. This is a property of the sheet.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Map camera padding (`use-map-controller`)                                                                                                                       | container (the frame)                                                                  | Camera padding must agree with whatever picked the panel it pads around. Reads `frameElement()` — `null`, and so the viewport, wherever no frame exists.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Anchored-panel geometry — `lg:top-4`, the content-height cap, `lg:rounded-2xl` (Drawer atom)                                                                    | viewport (accepted residue)                                                            | #169 broke "viewport equals container". The expanded dialog is shorter than the window by the host's header. What survives is cosmetic float, rounding, and a panel as tall as its view.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Month's layout — day boxes or the dot grid (`MonthView`), and the drawer's width (`DrawerStack`: the Month takes the wide panel, the Week keeps the side panel) | container (via `useIsWideWidget`)                                                      | A fit question like the drawer's: a 7-column grid of named boxes needs the wide panel, and a 320px column gets the dot grid. A viewport read would draw boxes in a narrow embed.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Modal box sizing                                                                                                                                                | container (the frame)                                                                  | Portals through `overlayContainer()`, so a frame contains and clips it on both axes.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `EventHeader`'s `md:pt-4`                                                                                                                                       | viewport (accepted residue)                                                            | The only variant that fires wrongly in a narrow map-less embed. It is cosmetic — fix it if you are already there.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| Form-field font size — the 16px floor (the `field-size` utility, on `fieldChrome` and both search fields)                                                       | **input, then viewport** — one `@utility` in `globals.css`, not one of the three hooks | iOS Safari scales the whole page in when a focused field computes under 16px, and embedded that zoom lands on the host's page. The trigger is the engine, not the box: an iPhone is 932px wide in landscape, so a `md:`-only floor handed it the 14px size back and zoomed exactly as before (measured). So 14px needs a wide screen **and** a fine pointer — the same hardware question the `tel:` row asks, in CSS rather than `useCoarsePointer()`. A 400px iframe on a desktop therefore does render 16px fields, which is cosmetic and accepted. One utility rather than a class pair also lets `[&_input]:field-size` reach the geocoder's own input in a single arm. `src/styles/mobile-zoom.test.ts` holds the floor, refuses a bare `md:`, and refuses a caller `text-*`, which a custom utility cannot outrank (#322). |
| Inline columns vs. a map strip above the list (`InlineEmbedView`)                                                                                               | container, in CSS (`@container`, `@min-sy-cols:`)                                      | The same fit question, asked of the widget's own width, with no JS. `--container-sy-cols` in `globals.css` is the crossing, and it is not `WIDE_MIN_PX`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Inline vs. map-first (`App`)                                                                                                                                    | the entry, once                                                                        | Not a size question: every embed and every frame is inline, and only the standalone page opened directly is map-first.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Reduced motion, color scheme                                                                                                                                    | preference                                                                             | Not a size question at all — see the accessibility motion seams below.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |

Two properties of the mechanism are load-bearing:

- **The container signal is a strict generalization, not a behavior change.** In map
  mode there is nothing to measure — the theme root is `display: contents`, the
  canvas is `position: fixed; inset: 0`, every drawer is `fixed` — so `useIsWide`
  falls through to the viewport and returns exactly what the old `useIsDesktop` did.
  ⚠ The expanded map is the exception: its dialog takes the containing block (#169), so
  inside it the fit question is measured like any other box.
- **The first measurement is not damped. Every later one is.** The seed runs in a
  layout effect, so the right model is on screen from the first frame. Damping it too
  would paint a frame of the viewport's answer and then remount the drawer — the
  exact thrash the delay exists to prevent.

### Every embed opens inline; the map opens over the page on request

**There is one embedded form, `InlineEmbedView`** (`src/views/`), and the entry picks it
once: every `<sahaj-atlas>`, and the standalone build when framed. Only the standalone page
opened directly — and a SahajCloud live-preview session — renders the map-first
`FullInterface`, and only with a map: `App` makes every map-less atlas inline, so no drawer
ever renders without a map behind it. Both are lazy chunks, so `react-map-gl` stays out of the eager graph, and both
run `useInterfaceBoot` (the pageview, the captcha guard, the cache warm)
once. The expanded map is `MapInterface`, the same interface without that boot.

- **The content column is the same `DrawerStack`, `inline`.** It renders the top view inside
  `DrawerSlotsProvider mode="inline"` with no vaul root: the body does not scroll, a sticky
  footer is static, there is no snap ladder or peek strip, and no cross-fade — two layers
  in flow would stack rather than overlap. `DrawerTitle`'s `isPlace` gives a region's title
  way to the page heading inline (`heading-place.ts` names the place, skipping venues).
- **The map column is its own map**, in a box that takes the containing block with `contain:
layout` plus `transform-gpu` (below), and is deliberately NOT published with `setFrame`: a
  dialog opened from the content must not be confined to the map. The two maps never coexist:
  the inline one unmounts while the dialog's is open, because both write the one camera-settled
  flag, and remounts on collapse, re-framing as its controller arrives. They share the padding
  store: `MapboxControllerProvider inline` writes nothing, since the store's margin-only default
  is its padding, and the expanded map's provider gives that default back when it unmounts.
- **The inline map's controls sit in a toolbar above it** (`InlineColumns`), not on it, so the
  map's own corner (`MapCorner`) holds the credits alone: a list's Calendar or the calendar's List,
  then the filter buttons in their inline look. Only on the views whose results it filters — a
  class, its sign-up and the filters' own view have none, and their map starts level with the
  content. The page heading runs across the top; side by side, the toolbar starts level with the
  content under it, and sticks with the map. "Find my location" is the place search's, offered
  when its field is focused. A map-less embed has no toolbar. With the buttons there, the root
  view's header would hold nothing, so it draws none (`useRootHeader`). The toolbar never wraps:
  where the filter row would, it gives way to one Filters button opening every question in a
  `Modal`. That is measured, not a breakpoint, since the row's width follows its answers: a hidden
  copy of the row at its natural width is held against the room the toolbar leaves it
  (`FilterMenus fit`, its story shows it). In one column (under `@min-sy-cols:`, the crossing that
  stacks the map over the list, read off `InlineColumns`' grid) it is always the Filters button, fit
  or not (`FilterMenus collapse`). Stacked (under `@min-sy-cols:`), the toolbar sits under
  the map strip, next to the list it narrows, and starts at the left edge, Clear ending the row;
  beside a list, it sits above the map, the buttons over the map's right.
- **A list's Calendar leads the inline toolbar, and the calendar's List takes its place.** The
  view renders the control, since it needs the drawer's `dismiss`, and `InlineTools` portals it
  into the toolbar's start (`hooks/use-inline-aside.tsx`). Where that row is not on screen — the
  side filters at full width, a map-less embed — Calendar stays in the view's own row, and the
  calendar's way back is Back, its switch holding Month and Week alone. A place page, the
  search results and the online classes offer Calendar inline (`CalendarButton inlineOnly` for the
  last two); outside the inline embed only a place page does, in its header. List steps back to
  the list the calendar was opened from, or else replaces it with the place's own page.
- **The place search sticks inline** (`sticky-search`, `globals.css`): on every list, the band
  holding the field stays at the top of the screen, below the host's header, while the list
  scrolls. Only the field: the guessed town's line under it (`LocationLine`) is a band of its own
  that scrolls away with the list. The calendar's switch and dates stick the same way
  (`data-sy-sticky`), and its day headings stick under them (`DayHeadingTop`, measured off the
  band by `CalendarView`).
- **Inline, the box is at most 1280px wide, centred**, for a host that leaves the element
  unconstrained across a wide screen. Side by side, the map's square is capped to fit one screen
  under the host's header, the heading, the toolbar and a framed box's
  padding, between 240px and 75vh (`--sy-map-cap`, CSS only, so a widget that starts far down a
  page can still meet the fold before it sticks). The map's track stops at that cap on a list and
  on a class alike, and the content takes what it leaves. ⚠ **A class's aside caps the map's
  HEIGHT and never its track** (`--sy-aside-h`): the aside arrives with the class, and a track
  reading it would widen the content column under the reader as the class loaded.
- **Under the host's header, the widget paints its own background once it has scrolled up there**
  (`HeaderBackdrop`, `InlineEmbedView`, whose own JSDoc holds the mechanism). Two things the code
  cannot say: the bands keep their place, because following the header live made them jump; and the
  strip sits behind any header that sets a z-index, which the widget's `isolate` box cannot
  outrank.
- **Inline, the widget keeps 24px clear of what is above it**, a host header included, and 16px
  of what follows, which the map's foot would otherwise meet edge to edge; outside the box so its
  container queries still measure the box. Not where `boxed`, and not in a frame (no host
  element), which has no page around it to clear.
- **Inline, the widget has no padding of its own and, by default, no background.** The host pads
  its own content, so `--spacing-gutter` is 0 inside the inline box and the text lines up with the
  host's; the columns keep their own gap. **Where the host pads nothing** — its element's content
  runs to the window's left or right edge, as Wix and wemeditate.com's own page did — the box keeps 16px off
  the window's sides on a phone and 24px on a wider page (`useHostGutter`). The host's background shows through only where it is
  a gentle step from our own white in light mode, or our black in dark: within ΔE2000 10 of our
  step 1 (`nearOwnBackground`; `hostBackground`, `config/theme/host-background.ts`, reading what the page paints
  under the box's top with `elementsFromPoint`, which reaches the sibling layer a site builder paints
  its background in — Wix's `<wix-bg-image>` — and every ancestor out through the shadow root
  while the box is off screen). Warm grey shows through on the light theme; teal, and
  warm grey on the dark theme, are framed. There the colour ramps are rebuilt on the page
  (`hostRamps`, `config/theme/host-ramps.ts`, written as `--color-*` on the box), so the fills
  still stand off it while text stays our own black or white; past that step, rebuilt fills grow
  too strong. What must cover scrolling rows, the sticky bands and footer, paints in that color
  (`--sy-surface`). Anywhere else, or where the page
  paints an image or gradient behind it, the box takes the theme's own background, rounded, with
  24px of padding to sit apart from the page. It is read again when the host restyles any element
  the widget sits in (an observer on each ancestor's class, style and theme attributes) or the OS
  colour scheme flips: `watchHostBackground`, which the embed's `auto` theme reads by too, so the
  two cannot drift. `useInlineBox` is that box, for `InlineLayout` and the view
  stories alike.
- **The widget is its own stacking context inline** (`isolate` on `InlineLayout`'s box), so no
  z-index inside it — a sticky band, a pressed toggle — paints over the host's sticky header.
  Keep in-flow z-indexes to the few levels they need (`z-[1]`, `z-[2]`); overlays portal to the
  theme root, outside that box, and keep theirs.
- **A calendar's page heading names its place** ("Upcoming free meditation classes in London",
  `calendar.place_title`, off the `region` filter), and the view's own title gives way to it, as
  a place page's does. An inline header band left holding only such a title is hidden with it
  (`place-only-hidden`), so the band under it starts level with the toolbar.
- **`filters=panel` puts every filter question open on the inline map's right**
  (`FilterSidePanel`, through `SideFilters` in `InlineColumns`), from `@min-sy-panel:` (960px of
  widget), where the toolbar's buttons step aside in CSS and the list column narrows to
  `clamp(288px,30%,400px)` (the calendar keeps its share). The panel is mounted only where the
  toolbar's row has gone (its measured height is 0), so its live counts are never taken off
  screen. It shares the collapsed toolbar's modal
  form (`FilterPanel`) with no "Show N classes", since the list it narrows is beside it. While it
  shows, it adds its 256px to the camera's right padding, which the inline controller leaves at
  the store default, and `--sy-map-end` moves Mapbox's right-hand corners in beside it, so the
  credits and the wordmark stay in view. Read from `embed.config.filters`, set once by the loader.
- **"Show map" floats over a list in one column** (`ShowMapButton`), on the views that filter
  (not a class, its sign-up, the filters or the add-a-class flow). Inline it shows once the map
  strip has scrolled out of view above the list (`useMapScrolledAway`, an IntersectionObserver
  under the host's header), and stays until the column's foot comes on screen; a list that ends
  within a screen of its map, a flick away, never shows it. It is sticky at the column's foot, so
  it stops where the widget ends and takes its own room there. Pressing it scrolls the page to the
  widget's top, then opens the expanded map. Over a phone sheet, see the expanded dialog below.
- **The inline map is a still picture** (`MapLayer onTap`): every gesture handler off, no pin
  hover, no tab stop, a `zoom-in` cursor, and a tap anywhere does what "Expand map" does, on every
  device. ⚠ Through
  react-map-gl's reconciled handler props, never `interactive={false}`, which is
  construction-only: `reuseMaps` hands the same instance to the expanded map.
- **Whatever a view leads with starts level with the toolbar.** The heading spans the grid's
  first row, and the inline Drawer bands drop their top padding when first (`drawer-style.ts`),
  so the first band's top is the toolbar's top. No gap between the columns: the content's own
  gutter spaces it from the map.
- **Back sits above the page heading on every inline view**, labelled in full: `BackButton`
  renders into `InlineAbove` (`hooks/use-inline-aside.tsx`) wherever a view puts it, and
  `NavRow` keeps only the view's own controls. A class's page is headed by the class in its
  town (`PlaceHeading`, `event.display.title_in_place`), and `EventView` draws no header of its
  own. Beside the map, its facts and description take `EventFacts`' `detailed` treatment: each
  fact under a small label, and a Cost row (every class is free). Under Register there,
  `EventShareAndReport` shows the share targets themselves (`ShareRow`, so Share leaves the
  action row) and "Report incorrect class details" (`ReportDetailsLink`), the class page's one
  way into the correction flow, which `EventView` draws under the poster code everywhere else.
  The inline map's toolbar offers no filters on a class.
- **The add-a-class flow is the inline column's view** (#147): `isSubmitOverlay` asks for a sheet
  to keep the page in, and the column has none, so the flow takes the page's place, with Back to
  it. Over the expanded map it is the panel of its own `submit-panel.ts` docks. The inline map
  carries no **Add a class** button (`addClass={false}`, owner decision): its way in is the list's
  row, and the expanded map's button (`AddClassControl`).
- **Beside the inline map, a class's Register and actions sit under it**, in `InlineColumns`'
  aside: `EventDetails` portals them there through `InlineAside` (`hooks/use-inline-aside.tsx`),
  and the map keeps its track and loses the aside's height from its own, so both stay in view
  while they stick and no column moves as the class arrives.
  Stacked, there is no aside: the page reads as the phone sheet, Register in a `sticky` footer
  that sticks to the screen's bottom in the page's flow, the actions after the details.
- **Layout is measured on the widget, in CSS** — `@container` with `@min-sy-cols:`, never a
  viewport variant (#107).
- **The host's page is `host-page.ts`'s business, and every read there is guarded** — hosts patch
  `getBoundingClientRect` and friends, and a throw would take the embed down with it.
  `useGrowHost` overrides the element's height rule and gives it back; `boxed` is its answer where
  an ancestor clips what grows, and WeMeditate's `/map` shell is the case that exists for.
  `headerOffset` says where the host's header ends, and `hostHeading` makes the page heading an
  `h2` under a host `h1`, left out on the view the HOST opened the widget on (`useLandingView`,
  the landing route L the bare page shows, followed through the router's adoption of the home
  region and a lone class's replace; null for a visitor's link, which is any first route but L,
  and the root where no L is known: beside one the world list is `/world`, a link) but on a class
  or a calendar. `backStep`
  treats that view as a root, so Back is left out there too. A
  host `h1` hidden from everyone (Wix hides one with `visibility: hidden`) does not count; one
  hidden only visually (`sr-only`) keeps ours an `h2`, but never left out. `useTooSmall` answers whether the box is too small to browse in (`fit.ts`
  holds the floor): then the view shows its heading and "Expand map" alone, and the box goes on
  the readiness marker for SahajCloud's verifier. A frame counts as a box that cannot grow.
- **The expanded dialog is module-private in `InlineEmbedView`.** It publishes itself as the
  app's portal target, needs `contain: layout`, and has one caller, so it is not an atom;
  `Modal` stays the generic dialog. It starts below the host's header rather than over it, and
  its visible exit is "Close map", a round × in the map's top-right corner above the credits
  (`CornerControls` in `FullInterface`), the corner kept for it by the filter buttons sitting
  across the top middle of the map (`TopFilters`); it hides with that corner while the phone
  sheet stands tall over the map (`cornerHidden`), where "Show map" lowers the sheet to its peek
  and its list to its top instead, handing keyboard focus to "Close map" (`useFocusOnHide`).
  Closing the dialog focuses its opener, or the page heading where that is gone
  (`fallbackFocus`), as "Show map" is. Behind it, the inline column sits in a hidden `<Activity>`: its effects would otherwise frame a map
  that is not there and write the stores the expanded map reads, and Radix's `hideOthers` skips
  any subtree holding a live region. The content keeps its height while hidden, so the page
  does not move under the modal.

### The expanded map is contained by its FRAME (issue #169)

**The frame is `contain: layout`, and that one property does all of it.** It makes
the element the containing block for every fixed descendant, so the canvas and the
drawers are identical to the map-first page — containment is NOT a
`fixed`-to-`absolute` swap. It also makes the frame a **stacking context**, which
answers "what is our z-index relative to the host's": the widget's `z-30`…`z-50` stop
competing with the host's CSS. `lib/overlay.ts` holds the one reference
(`setFrame` / `frameElement`) — there is only ever one.

⚠ **For layout, that one property does all of it. WebKit's compositor needs a second one,
`transform: translateZ(0)` — the `transform-gpu` utility — on a box that scrolls with the page**
(#424). WebKit computes the clip of a composited layer under a `position: fixed` ancestor in
viewport coordinates when its compositing root is the page, and never refreshes it on scroll.
Mapbox's WebGL canvas is such a layer. On sahajayoga.bg's 640px embed, iOS Safari showed the map
lagging its box, then vanishing, while the page scrolled. Layout was correct the whole time, so
neither `getBoundingClientRect` nor a Playwright WebKit screenshot shows the bug. Only a real
touch scroll on a device does. So the inline map's box carries it; the dialog is itself `fixed`,
so the clip under it cannot go stale. The inline map's own layer is also `absolute`, not `fixed`
(`MapLayer inBox`): with the canvas fixed, the map's controls still vanished top first as
sahajayoga.ca's page scrolled — the credits, then "Expand map" and the wordmark — so no fixed
ancestor is left in a box that scrolls.

⚠ **`contain: layout` must never go on the scope root, and this rule does not
change.** Same mechanism, opposite direction: on the root it would re-parent the
fixed layer onto the HOST's element, a box a map-less embed shares with the host's
page. On the dialog and the inline map's box, re-parenting is the entire point.

⚠ **Every box the fixed layer resolves against clips with `overflow-clip`, never
`overflow-hidden`** (#326). `hidden` is still a scroll container, so the browser scrolls
such a box to reach a focused field — and a clipped box offers no scrollbar and no wheel
to scroll back. Measured at 390×844: focusing a registration field carried the widget
528px out of the then compact card's dialog.

Two mechanisms produce the overflow, and both are ours to clip. A **snap-translated
sheet** contributes its own translate to whatever holds it, the dialog. And the **panel
itself** carries vaul's `::after` background filler (`styles/vaul.css`, `top: 100%; height: 200%`), ~1688px on a
phone sheet, which no view creates and none can decline — so the Drawer atom's `content` slot
clips too. `lib/overlay.clip.test.ts` names the boxes and `Drawer.scroll.test.tsx` holds the
panel, because this is a rule that gets applied in one place and missed in the other.

**Two things about the dialog were found in a browser, and could not have been
found any other way.**

- Escape never reaches the surface's own dialog on its own: the drawer stack inside
  is vaul over Radix Dialog, so Radix delivers the key to the topmost dismissable
  layer. So `DrawerStack`'s `onEscapeKeyDown` calls `useExpansion().collapse()` itself:
  inside the expanded map, Escape is "Close map" whatever the stack holds (owner,
  2026-12-01), and a host could otherwise hide, confine, or scroll away the only exit.
- Radix's focus restore targets a `Dialog.Trigger` that does not exist here
  (expansion is requested through the seam), so the surface records the opener
  itself, scoped to the widget root rather than `document` — Safari and Firefox on
  macOS do not focus a `<button>` on click, and a document-wide recorder would let
  collapse steal focus from whatever the HOST had focused earlier.

⚠ **Two dependencies read the DOM in ways the shadow boundary defeats, and both are
patched rather than worked around (#236).** `patches/` holds them, under
`pnpm.patchedDependencies` beside the vaul and search-js-web patches. Patching stays the LAST resort, and
these two earn it because neither failure is reachable from our own code: the reads are
inside the libraries, and every call site we own already passes the right arguments.
Where our own code can reach the failure it fixes it itself, as `Mapbox/geocoder-dom.ts` does.

- **`@radix-ui/react-focus-scope@1.3.1`** listens for `focusin`/`focusout` on
  `document` and asks `container.contains(event.target)`. Inside a shadow root that
  target retargets to `<sahaj-atlas>`, the container's own _ancestor_, so the test is
  always false. Three consequences, not one: `lastFocusedElementRef` is never set and
  the yank-back focuses nothing, so a **modal** dialog does not trap; the `Tab`
  handler's `document.activeElement` can never equal the container's first or last
  tabbable, so the edges never cycle; and the **mount auto-focus** breaks the same way
  — `focusFirst` exits on `document.activeElement !== previouslyFocusedElement`, which
  inside a root compares `<sahaj-atlas>` with itself, so it never exits and instead
  focuses every non-link tabbable in turn, `select()`ing each text input, before the
  caller's identical check parks focus on the container. The patch takes the target
  from `composedPath()[0]`, resolves every `activeElement` read through the boundary,
  and exempts a `relatedTarget` that is the container's own shadow host — a `focusout`
  between two of our own controls retargets too, and would otherwise read as an escape.
- **`aria-hidden@1.2.6`** (what Radix calls for `hideOthers`) does **not** walk
  `host.children`, as an earlier version of this file claimed. `correctTargets`
  rewrites the target to `<sahaj-atlas>`, `keep()` puts the host in `elementsToKeep`,
  and `elementsToStop` holds it too, so `deep()` reaches the host and returns at once.
  The conclusion was right and the mechanism was not, which matters because a later
  author reasons from the mechanism. The patch keeps the real target, lets `keep()`
  cross the boundary through `ShadowRoot.host`, and lets `deep()` descend into a kept
  shadow root. Descending also puts the widget's own live regions in the sweep's reach,
  so the library's issue-10 exemption is collected from the target's root as well.

`src/lib/shadow-patches.test.ts` drives both through a real root in jsdom. ⚠ **The
`focusout` half has no behavioural spec and the file says why**: its symptom needs the
browser's real ordering, which jsdom does not reproduce, and a vacuous pass is worse
than none. A drift pin on the installed bundles stands in for it, and the attended
browser pass `docs/embedding.md` already owes is what settles it.

**What needed no patch, so nobody re-derives it:** the dismissable layer decides
"inside" from a React `onPointerDownCapture` on its own content, not from
`event.target`, so click-outside and Escape are unaffected. `react-remove-scroll@2.7.2`
is shadow-aware by design — it records `getOutermostShadowParent(target)` and matches a
document-level event against that, and `handleScroll` bubbles through hosts explicitly
— so wheel and touch scrolling inside a modal drawer work untouched. Close-focus is
ref-based in dialog, dropdown and popover, so focus return works.

**No library replaces either patch, so nobody repeats the search.** `focus-trap@8.2.2`
is shadow-correct in exactly the two ways the patch is — the target comes from
`composedPath()[0]`, and `activeElement` resolves recursively through each root — but it
cannot be reached from here: `@radix-ui/react-dialog` hard-codes `trapFocus:
context.open` on its `FocusScope` with no prop to decline it, and dialog, popover,
dropdown-menu and select all mount that one component. So the choice is three patched
reads covering all four primitives, or replacing all four. `focus-lock@1.3.6` holds
`deepActiveElement` verbatim and does not export it — only a path inside its `dist/`.
`aria-hidden@1.2.6` is still the newest published, so that patch waits on no upstream
release.
⚠ **The focus-scope patch is keyed to one exact version, and the pin is deliberate.** Every
Radix primitive declares its own `^` range on focus-scope, so a bump of any of them can
resolve a second, UNPATCHED copy underneath all four while the patched one stays in the
tree as our direct devDependency. Nothing fails at runtime: the shadow-boundary defects
above come back silently. `pnpm.overrides` holds focus-scope at the patched version for
every consumer, and `shadow-patches.test.ts` ("the patched copy each consumer resolves")
fails if any package resolves a different or unpatched copy. ⚠ The override is a pin, not a
refusal — pnpm violates a primitive's own range silently — so moving focus-scope forward
means re-basing the patch, the `patchedDependencies` key and the override in one change.
`shadow-dom-utils` scopes itself to tests in its own README.

### Patch register

`pnpm install` already fails hard (`ERR_PNPM_PATCH_FAILED`, `ERR_PNPM_PATCH_NOT_APPLIED`)
when a patch does not apply or its keyed version is no longer installed, so no extra guard
exists for that. The one silent case, a second unpatched copy, is covered for focus-scope,
aria-hidden and search-js-web by the spec above. Every row is pinned in `src/lib/shadow-patches.test.ts` — a
behavioural spec wherever jsdom can show the defect, plus a drift pin on the built files — and
that spec fails if `pnpm.patchedDependencies` gains a patch it does not pin. Check this table
whenever a patched package has a release.

| Patch                               | Fixes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | Upstream                                                                                                                                                                                                                                                                                                                                                     | Remove when                                                                  |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------- |
| `vaul@1.1.2`                        | Stops vaul injecting its unscoped `<style>` (global `@keyframes`) into the host's `<head>`; forwards `modal` to Radix so `modal={false}` is really non-modal (#30, #91). ⚠ The `modal` hunk is in `dist/index.mjs` alone — the build every consumer loads (bundle, dev pre-bundle, Ladle, both lane environments); the `require` build has only the CSS hunk                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | [vaul#497](https://github.com/emilkowalski/vaul/issues/497), [vaul#192](https://github.com/emilkowalski/vaul/issues/192). **Unmaintained**: the upstream README says so, and 1.1.2 (2024-12-14) was still the newest release on 2026-11-19. Re-check with `npm view vaul version time.modified` and the note atop the README at github.com/emilkowalski/vaul | A vaul release forwards `modal` and stops injecting CSS, or we move off vaul |
| `@radix-ui/react-focus-scope@1.3.1` | `focusin`/`focusout`/`activeElement` retarget to the shadow host, so the modal trap, Tab cycle and mount auto-focus break (#236)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | [primitives#3353](https://github.com/radix-ui/primitives/issues/3353) (open)                                                                                                                                                                                                                                                                                 | FocusScope resolves `composedPath()` and the deep active element itself      |
| `aria-hidden@1.2.6`                 | `hideOthers` cannot cross a shadow boundary, so a modal never hides the background (#236)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | [aria-hidden#14](https://github.com/theKashey/aria-hidden/issues/14) is the related closed report; 1.2.6 is the newest release                                                                                                                                                                                                                               | A release that climbs `ShadowRoot.host` and descends into kept roots         |
| `@mapbox/search-js-web@1.6.0`       | `MapboxEventManager.remove()` was its own `#flush`, which re-arms the 1s telemetry timer unconditionally — so every place-search field the widget unmounted left one running, for as long as a host page kept the widget open (#487). `remove()` now clears what that flush re-armed, which keeps the queue's last send and leaves nothing scheduled. ⚠ The hunk is in `dist/index-esm.js` alone, and nothing of ours declares the package — `shadow-patches.test.ts` owns which build it drives and why the consumer pin stands alone here. **shortcut:** an element React builds in a render pass that never commits runs no `disconnectedCallback`, so its timer outlives the page — measured at one, not growing, holding only the manager and sending nothing; if that count is ever seen growing, arm the timer in `#push` instead of the constructor | None: Mapbox's search-js repository is not public. 1.6.0 (checked 2026-11-29) is the newest release — re-check with `npm view @mapbox/search-js-web version time.modified`                                                                                                                                                                                   | `remove()` clears its own timer, or `#timer` becomes reachable               |

**`pnpm.overrides` also holds `undici`, which pins no patch.** It is a security floor for
build tooling: `wrangler`'s `miniflare` pins `undici` to one exact version that carries known
advisories, and no patch release can lift an exact pin. `pnpm audit` reports them the moment
the override goes. Nothing here ships `undici` to a browser. Remove it once `pnpm audit` stays
clean with the override gone.

⚠ **Nothing inside the dialog may size itself off the viewport.**
Every drawer and sheet is `position: fixed`, so `100dvh` is only right
while nothing has taken the containing block — and the dialog takes it, short of the
window by the host's header. The fix is one token, `--sy-frame-h`: `100dvh` on `.sy-atlas`,
`100%` on `[data-sy-frame]` (which the dialog carries), so one value is right
in both places. `--sy-sheet-top` needed the matching correction, since the dialog's
own top must be subtracted from its viewport-coordinate source.

**vaul is handled by its own API, not a patch.** It measures `container` when given
one and `window.innerHeight` otherwise, so the Drawer atom forwards its `measureAgainst`
prop to `Vaul.Root` inside a frame. ⚠ That box is **not** the portal target:
conflating the two inverts the sheet, and `measureAgainst`'s docblock in `Drawer.tsx` says
why.

⚠ **A host ancestor carrying `transform`, `filter`, `perspective`, `contain`, or a
`will-change` naming one of them confines the surface to that element** — re-measure
this against the table below for any change. `container-type` is **not** on that
list, however often it is claimed to be.

**Nothing detects this at runtime any more, and that is the settled answer, not an
omission.** An earlier ~80-line `getComputedStyle` walk and an earlier
`ResizeObserver` (`surfaceCoversPage`) are both **removed** and are not coming back —
the margin retired both, since clicking outside and Escape are two exits Radix already
maintains for free, so a confined dialog is a cosmetic problem, not a trap.

⚠ If you find yourself citing `SURFACE_CONFINED_MESSAGE` or `surfaceCoversPage`,
neither exists any more — grep before relying on either.

### Why there is no `@tailwindcss/container-queries`

It was evaluated and rejected for one reason: **there is no CSS-side case for it to
serve.** Every layout-critical Tailwind variant in the app is either in the map-mode
anchored path, where viewport equals container, or in the inline embed, which already
measures itself with Tailwind 4's own `@container` (`@min-sy-cols:`) and needs no plugin.

**A caution against a plausible-sounding claim that is FALSE.** It is widely
repeated that `container-type: inline-size` makes an element a containing block for
`position: fixed` descendants — which would matter enormously here, since the map
canvas and every drawer are fixed. Measured in
Chrome 151:

| host style                    | fixed child resolves against                  |
| ----------------------------- | --------------------------------------------- |
| `container-type: inline-size` | the **viewport** (1440×900) — no re-parenting |
| `container-type: size`        | the **viewport** (1440×900) — no re-parenting |
| `contain: layout`             | the **host** (400×200)                        |
| `transform: translateZ(0)`    | the **host** (400×200)                        |

So `container-type` is _not_ the hazard. `contain` and `transform` are. Do not "fix"
code to match the common assumption — it is the assumption that is wrong. If a
genuine CSS-side case ever appears, this table does not block adopting the plugin —
but keep `contain: layout` and any transform off every ancestor of the fixed layer
**above the frame**, the scope root included, and re-measure rather than trust either
this table or the folklore it fixes. On the frame itself both are deliberate, and
§ "Map mode is contained by a FRAME" above owns why.

## Structure

- Components are grouped by atomic tier — `src/components/{atoms,molecules,organisms}/`
  — each in its own **PascalCase folder** (`Chip/Chip.tsx` + stories + `index.ts`),
  with a barrel `index.ts` per tier that has callers (the `Icons/` and `Mapbox/`
  sub-modules group several files). `src/views/` holds the route screens. App code
  imports from the tier barrels, except for an atom, which it takes by folder path —
  atoms carry no tier barrel. Components import each other by component-folder path.
  See `DESIGN_SYSTEM.md`.
  ⚠ **The eager shell imports by component-folder path too** — `DESIGN_SYSTEM.md`,
  "Eager-shell exception", says which modules and why, and `Widget.standalone.test.ts`
  fails on a barrel import there.
- **Explicit named exports — no `export *`.** Every component and tier barrel lists
  exactly what it surfaces: the primary component(s) plus the `<Name>Props` type.
  Keep single-use internals (private modals, row primitives, helper sub-cards)
  module-private. See the export rules in `DESIGN_SYSTEM.md`.
- **Atoms stay primitive.** Put pure domain helpers (e.g. `isSoon`) in `src/lib/`,
  not in an atom, and keep single-use compositions inlined in their one parent.
- Keep components presentational where possible. Pull data via hooks
  (`src/hooks/`) and React Query (`src/config/api`), and read shared state from
  zustand selectors. See `docs/rules/data-layer.md` and
  `docs/rules/i18n-and-state.md`.
- **Never derive a visitor-facing string a second surface already derives.**
  `DESIGN_SYSTEM.md` § Derived display strings holds the convention and the inventory;
  `src/lib/shape/place-naming.test.ts` refuses a new one (#565, #572).
- **A row in a growing list should not subscribe to the URL.** `EventListItem` is the
  repo's one `React.memo`, since the search results list pages to hundreds of rows.
  `memo` only holds because the card reads the searched place from a prop, not
  `useSearchParams` — router context bypasses `memo` entirely.

## Rendering an anchor

**Do not render a bare `<a href={…}>`.** Use the `Link` atom. If a component
genuinely must emit its own anchor, its href must go through **`isSafeHref`**
(`src/lib/shape/href.ts`) first — `safePath`-clean, or an allowed scheme — and a
refusal reports via `reportInternalError` and degrades to inert content. Only
`Link` and `Button`'s href form render a JSX anchor, and
`src/lib/shape/href.test.ts` **asserts** that inventory, so another
turns the unit lane red until it is gated.

For why this is a shared predicate rather than a per-component check, and why
"site-relative" must mean `safePath` rather than `startsWith('/')`, see
`docs/rules/data-layer.md` → "Server-provided routes are untrusted until
`safePath`." That rule is path-scoped and does not auto-load here — read it before
touching an anchor.

## Accessibility

Never silence a `jsx-a11y` warning on an interactive element.

**`pnpm test:a11y` is the gate, and it runs in a browser** — `scripts/AGENTS.md` says what it
checks and how to run it (#432). ⚠ It measures the tap area by hit test, so **never read a 44px
claim off a class list** — the `sm` Button draws 43px wide for a two-letter label, and only the
probe says so. `pnpm lint`'s `jsx-a11y` rules are the static half of the same question; neither
replaces the other.

**The 44px tap floor is met by growing an invisible area, not by redrawing the control.**
`touch-target` (`globals.css`) puts a 44px `::after` on a smaller control, under
`TOUCH_ONLY_QUERY` (`config/responsive.ts`), so a touchscreen laptop's mouse meets no area it
cannot see and nothing moves on a desktop. A drawn `pointer-coarse:` size asks the same query:
`globals.css` redefines Tailwind's variant, whose built-in asks `(pointer: coarse)` alone (#512),
and `focus-ring.test.ts` holds the two together. `touch-target` needs `relative` beside it, and
four things defeat it:

- **`overflow: hidden` clips it**, so a `truncate` on the control itself takes the area away and
  leaves the class in the DOM saying nothing. Put `truncate` on an inner span.
- **An `<input>` renders no pseudo-element at all**, so a field takes a drawn
  `pointer-coarse:h-11` instead — `fieldChrome` (through the `field-height` utility) and the
  geocoder's own input both do.
- **Two such areas that meet take each other's pixels**, the later element winning every shared
  one, so both controls measure short. Controls that sit flush — the toggle group's items — are
  drawn at 44px instead, and rows that sit close get `pointer-coarse:` spacing. The gate
  measures the result by hit test, so neither fix can be assumed from the class list.
- **A scrolling box's edge clips it too**, so the first control in a scrolled body loses the
  `::after`'s overhang above it ((44 − its height) / 2) and the last loses it below. Pad the
  body's top or bottom `pointer-coarse:` (FilterMenus' `FilterPanel`, whose Place question leads
  with a Clear, #645).

⚠ **Join the classes with `tv()`, never `clsx`, wherever a caller may pass its own position.**
`relative` is later than `absolute` and `fixed` in Tailwind's own order, so a joined list wins
the cascade and unpins the caller's control (#432).

**Keyboard focus is one outline: a control takes `focus-ring`, never its own `ring-*`.** A box
whose focus lands on a hidden control inside it takes `focus-outline` behind its own state, as the
choice card does. `src/styles/focus-ring.test.ts` holds both. ⚠ The geocoder field's box restates
the drawing in `Mapbox/themes.ts`: its class names are seeded per instance, so no utility can be
put on it.

⚠ **Radix restores focus to a `Dialog.Trigger`, and neither of this app's dialogs has one**, so
closing dropped the viewer on `<body>` (#432). `useOpenerRestore` (`src/hooks/`) is the one
implementation for both — the `Modal` atom and `InlineEmbedView`'s expanded map — and its docblock
owns the three measured properties that make it work. Read it before changing either dialog.
⚠ It cannot see an opener that unmounts before the dialog mounts, and no dialog here has one, so
a caller needs `onCloseAutoFocus` in front of it only once one does.

**An accessible name must contain the control's own visible text** (WCAG 2.5.3): a speech-input
viewer says what they can see. So a weekday pill reading `Mon` is named `Mon`, not `Monday`; a
value-showing trigger is named `<field>: <value>`; and a copy button whose content is a URL
carries that URL in its name. Radix's `Select` trigger is exempt by taking `role="combobox"`.

**Text colour comes from the ramp's step 11, never the bare token, which is step 9** — a solid
background colour. `text-contrast` measured 3.22:1 on the light background. ⚠ Step 11 is
guaranteed against steps 1 and 2 only, so a link on a step-3 surface (an Alert's tint, a story
section's panel) needs step 12 or a lighter surface — measure it, do not assume.

**Motion needs a way out** (WCAG 2.2.2, issue #104). Anything that moves on its own
for more than five seconds needs a visible, keyboard-operable control to stop it, and
must not move at all under `prefers-reduced-motion: reduce` — read live via
**`usePrefersReducedMotion`** (`src/hooks/use-reduced-motion.ts`), not a one-shot
read at mount. A toggle for it keeps one accessible name while `aria-pressed` carries the
state, and renders only when the thing actually moves.

**The rest of the app's motion is off under that preference too, through four
seams — one per animation technology** (issue #102):

- **framer-motion** — `MotionConfig` in `src/providers.tsx` covers every `m.*`
  in the tree, driven by `usePrefersReducedMotion()`, NOT framer's own
  `reducedMotion="user"` (which reads the media query once at mount and misses a
  mid-session change).
  ⚠ **Write `m.*`, never `motion.*`** — lint refuses the import. `motion` bundles every
  framer-motion feature into the eager graph, where `m` draws only the features the same
  file's `LazyMotion` loads. ⚠ An `m.*` rendered outside `Providers` never leaves
  its `initial` values, so a spec or story that mounts one goes through `Providers`.
- **vaul's drawers** animate in CSS, so an additive
  `@media (prefers-reduced-motion: reduce)` block at the foot of
  `src/styles/vaul.css` kills both `animation` and `transition` — vaul's own
  `[data-vaul-animate='false']` hook covers only the first.
- **The Web Animations API** — the height ease in `DrawerContent` (the Drawer atom), which
  eases the floating panel as its view resizes it, reads `usePrefersReducedMotion` itself:
  neither `MotionConfig` nor the vaul media query reaches an `element.animate()` call.
- **The map camera needs nothing.** mapbox-gl already short-circuits `flyTo` to
  `jumpTo`, zeroes `easeTo`'s duration, and reads the media query live — see the
  comment in `src/hooks/use-mapbox.ts` for the two ways to break this
  (`respectPrefersReducedMotion: false`, or `essential: true` on a camera call).

**Forms announce their errors, once** (WCAG 4.1.3 / 3.3.1, issue #102). `FormField`'s
error span defaults to `role="alert"`, telling a viewer about invalid fields they are
not focused on. `aria-describedby` covers the one they are. Focus moves to the first
invalid field via react-hook-form's `shouldFocusError`, so a custom form control must
**forward a ref** to something focusable, or RHF skips it silently (this is why
`RadioGroup` is a `forwardRef`). Set `announceError={false}` on a form that checks
validity as the viewer types.

**Copy stays a prop, even for screen-reader-only text.** No atom calls
`useTranslation` — it would pull the provider into the render path of every atom that
composes one, such as `Button`. `Spinner`'s `srLabel` defaults to English instead.

**A control on the drawer needs `data-vaul-no-drag`.** vaul reads a tap carrying any
micro-movement as a drag and swallows the click, so a control without this attribute
fires only intermittently on touch. The `Button` atom sets it for you. Anything
hand-rolled (the image gallery's tiles) must carry it itself.
