# Components (Radix + Tailwind)

> **Taxonomy and conventions live in [`DESIGN_SYSTEM.md`](../../DESIGN_SYSTEM.md)**
> (atoms / molecules / organisms, named exports + per-tier barrels, props typing,
> `tailwind-variants`, when to wrap a primitive). Story and preview conventions live in
> [`STORYBOOK.md`](../../STORYBOOK.md) (Storybook). Read those before adding a component.

## Prefer the existing atoms, then Radix

**There is no NextUI in this repo.** We removed it in favor of
[Radix UI](https://www.radix-ui.com) primitives plus `tailwind-variants`. Do not
reach for `@nextui-org/react` — it is not a dependency.

Before hand-rolling UI, check in this order:

1. **`src/components/atoms/`** — its atoms already exist and carry the app's tokens
   and focus behavior. Drawer (vaul) is the surface for anything that is a _place_ in
   the URL-driven stack. Modal (Radix Dialog) is the ephemeral surface that never
   touches the URL or history. `Select` is the list picker. Every form-control atom
   shares one error interface: **`invalid`** (danger visual plus `aria-invalid`, with
   `aria-describedby` for the error text), which an enclosing `InputField` supplies. The
   active-filter tint is no atom's prop: `InputField` takes `highlight` and hands it to the
   control through the field context, and only the filters pass it. See `DESIGN_SYSTEM.md`.
2. **Radix** for an unstyled primitive to build on. Radix owns the interaction and
   ARIA. We own the Tailwind skin.
3. Only then write something new, in the right atomic tier per `DESIGN_SYSTEM.md`.

**Every form is one kit**: `InputField` around one form atom, which reads its `id`, label,
description and error from the field through context (`atoms/field-context.tsx`), so a call site
spreads nothing. A group is named by `aria-labelledby` the label, never a `<fieldset>`. A
hand-rolled control reads the same through `useField`, and ends the field for what it holds with
`FieldEnd`. Don't hand-roll a radio, a segmented control or a field shell. `DESIGN_SYSTEM.md`
§ One form kit lists the set.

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
  document sheet cannot reach into the shadow root. Lint refuses `document.head` outside its
  owners (`eslint.config.js`).

**The CSS-scoping invariant is "the element a rule PAINTS is inside the widget," not
"the selector string starts with the scope prefix."** The minifier runs after scoping
and can fold the prefix into the middle of a selector, so a head-anchored check would
wrongly flag sound CSS as a leak (issue #104). Read this before touching the scoping
pipeline or its check.

- **The scoping pass is mechanical, not a rule you follow** (issue #91). The embed's sheet is
  adopted by a shadow root since #236 and the standalone build puts it on the document root, so
  the prefix confines nothing in either. What the pass is for is the collapse onto `.sy-atlas`,
  the only thing that defines the theme tokens inside the shadow root;
  `scripts/postcss-scope-widget.mjs` owns that argument, runs last in the PostCSS chain, and
  rewrites every emitted selector — Preflight, generated utilities and the third-party sheets we
  `@import` included. `scripts/assert-css-scoped.mjs` reads the CSS back out of the built bundle
  and fails `pnpm build` if anything escapes, so write plain selectors in `globals.css` and do
  not hand-scope. Three namespaces are document-global and carry no selector to scope:
  `@keyframes`, which the pass renames, plus `@font-face` families and `@property` names, which
  it cannot — Tailwind writes the `var()` refs itself — so the gate allowlists those two by
  name. Registering one of our own fails the build.
- **The check walks left from the subject instead of anchoring the head** (issue #104);
  `isSelectorScoped`'s docblock says why. Two results: we are **not** the last stage to rewrite a
  selector, so do not assume the emitted form matches what the pass wrote; and a red gate can
  mean "not confined" rather than "leaks" — the message says which.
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
  ancestor. `src/Widget.tsx` (embedded), `index.html` (standalone), and the Storybook
  decorator all apply it. `src/lib/scope.ts` owns the name, and
  `scripts/postcss-scope-widget.test.ts` fails if the four drift apart.
- **An overlay that portals to `document.body` renders unstyled.** Everything must portal to
  `overlayContainer()` (`src/lib/overlay.ts`), which targets the overlay layer inside the theme root.
  **While the inline embed's map is expanded, that call returns the expanded dialog instead**
  (issue #161). This is not tidiness: the surface is a MODAL Radix Dialog, so it hides its
  siblings from assistive technology and a drawer portaled beside it would be unreachable by
  keyboard. The surface itself must NOT see the override — a portal cannot render into its own
  subtree — so it reads `widgetOverlayContainer()`. `overlayContainer()` is a module singleton
  for the same reason the theme root is: it is called from render bodies inside third-party
  portals no context of ours can reach.
- **Host-authored rich text is sanitized by an allowlist, and the allowlist must be
  load-bearing.** `sanitizeDescription` (`organisms/EventDetails/sanitize.ts`) is the only
  DOMPurify call in the repo. Two ways it went silently inert before: an option that _replaces_
  rather than intersects `ALLOWED_TAGS` (`USE_PROFILES` did exactly that), and options
  independent of `ALLOWED_ATTR` entirely — `ALLOW_DATA_ATTR` / `ALLOW_ARIA_ATTR` default to
  **true** and must be turned off by name. This markup lands on a HOST page, so the stakes are
  `style` overlays, `img src` beacons and `form` credential prompts. Assert on the sanitizer's
  output whenever you change its config — nothing else will catch a regression (issue #101).
- **Host-authored rich text carries the `.colored-links` utility**, which owns the
  whole treatment for that content: link color AND `break-words`. One unbreakable run
  (a pasted URL, or the U+2800 braille blanks some authors use for spacing) otherwise
  widens the scroll container and gives the drawer a horizontal scrollbar. The
  Drawer's body slot is `overflow-x-hidden` as a backstop, not the fix.

## Widget and embedding constraints

This app ships as the `<sahaj-atlas>` custom element (`src/Widget.tsx`) embedded in
host pages, and it also runs standalone in dev. Because of that:

- **Routing is a query parameter on the host's URL** — `?atlas=/gb/london` (#154).
  `AtlasRouter` (`src/router.tsx`) runs over a hand-written `History`, and the mount decision is
  `mountDecision` (`src/lib/shape/routing.ts`), made once at mount. Build links with
  react-router's `<Link>` / `useNavigate`, and never hand-build the parameter — `hrefFor` owns
  its encoding, including the characters it restores so a shared link stays readable. The widget
  has no opinion about the host's `#anchor`, bar its own pre-#154 links, which
  `src/lib/atlas-history.ts` moves into today's URL at boot (`LEGACY_FRAGMENT`).
  Links to the retired `<syatlas-map>` atlas are `src/legacy-links.tsx`, whose header says how to
  drop them.
  **`memory` mode is a degradation**, taken only where the document refuses `replaceState`.
  ⚠ It is NOT the same as a sandboxed iframe: a real `sandbox="allow-scripts"` frame has an
  opaque origin but still permits `replaceState` and `pushState`. A sandbox blocks
  `window.open`, not history writes.
  **`routing=path` takes its prefix from the script's own `base`** (#666), checked by `pageBase`:
  the host owns the page, so the host is who knows where its part of the pathname ends. The route
  is then the pathname under that prefix, and `?atlas=` carries whatever the path does not: one
  claimed parameter, one encoder, in both modes. Every unhonorable path config falls back to
  query and reports why.
  ⚠ **A path script with no `base` falls back to the client record's `canonical.embed` and WAITS
  for it before it builds a router** (`PathBoot`, `src/Widget.tsx`) — deprecated since #666, and
  it warns. Query mode never reaches that code. Remove the branch once every path embed sends
  `base`.
  **`file://` is explicitly not supported, and nothing may be built to accommodate it.** Such a
  document has no origin the API will accept and no CORS, so the widget fails before its router
  does. A branch whose only case is a configuration we do not support is never exercised, and it
  is never right — apply the same reasoning to any other unsupported host.
  ⚠ **The trap the history exists to avoid**: `Router` defaults `location.key` to a constant, so
  a history that does not mint one per entry collapses every `rememberCamera` snapshot into a
  single bucket, and back-navigation restores the wrong viewport. `routing.router.test.tsx`
  asserts distinct keys.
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
- **The one thing the widget writes onto the host's own `<html>` is the readiness marker**
  (`src/lib/embed-report/marker.ts`, issue #153). SahajCloud verifies an embed by loading the host page
  through Cloudflare Browser Rendering and reading the DOM back, so the evidence has to sit at
  the top of the document. Two properties keep it honest: it publishes **only after React
  commits**, because a marker written on script load could attest to a page whose widget never
  rendered, and it is **removed with page-global ownership**, so it cannot outlive the widget it
  vouches for on a host SPA that unmounted it. It attests the routing the router _actually_
  uses, not the `routing` parameter somebody configured.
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

| Behavior                                                                        | Signal                                                                | Why                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| ------------------------------------------------------------------------------- | --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Drawer direction — left panel vs. bottom sheet (`DrawerStack`)                  | container (the inline column, or the frame)                           | A fit question: does a side panel leave usable space beside it? The expanded map's frame is its dialog.                                                                                                                                                                                                                                                                                                                                                       |
| Drag handle, swipe-dismiss, `handleOnly`, the snap ladder                       | container (follows direction)                                         | The handle exists only for a bottom sheet, so it never advertises a drag that is not there.                                                                                                                                                                                                                                                                                                                                                                   |
| Filter-overlay direction (right vs. bottom)                                     | container                                                             | Same panel-vs-sheet question, same answer.                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Filter buttons vs. the Filters button (`useFilterButtonsShown`)                 | container (follows direction), or the inline mode                     | The buttons show wherever the panel sits beside the map, and always in the inline toolbar. The full-width calendar carries them in its header.                                                                                                                                                                                                                                                                                                                |
| Sticky Register bar (`EventView`)                                               | container                                                             | A snap sheet can scroll the CTA out of sight. This is a property of the sheet.                                                                                                                                                                                                                                                                                                                                                                                |
| Map camera padding (`use-map-controller`)                                       | container (the frame)                                                 | Padding must agree with whatever picked the panel it pads around. `null` frame falls through to the viewport.                                                                                                                                                                                                                                                                                                                                                 |
| Anchored-panel geometry — float, rounding, the content-height cap (Drawer atom) | viewport (accepted residue)                                           | #169 broke "viewport equals container". What survives is cosmetic, plus a panel as tall as its view.                                                                                                                                                                                                                                                                                                                                                          |
| Month's layout, and the drawer's width for it (`MonthView`, `DrawerStack`)      | container (via `useIsWideWidget`)                                     | A fit question like the drawer's: a 7-column grid of named boxes needs the wide panel. A viewport read would draw boxes in a narrow embed.                                                                                                                                                                                                                                                                                                                    |
| Modal box sizing                                                                | container (the frame), and the viewport's width under `sm`            | Portals through `overlayContainer()`, so a frame contains and clips it on both axes. Under `sm` it fills that box: a `max-sm:` width is the box's own, since the frame spans the window's width.                                                                                                                                                                                                                                                              |
| `EventHeader`'s top padding                                                     | viewport (accepted residue)                                           | The only variant that fires wrongly in a narrow map-less embed. Cosmetic — fix it if you are already there.                                                                                                                                                                                                                                                                                                                                                   |
| Form-field font size — the 16px floor (the `field-size` utility)                | **input, then viewport** — one `@utility`, not one of the three hooks | iOS Safari zooms the host's page in on a focused field under 16px, and the trigger is the engine, not the box: a landscape iPhone is wider than any `md:` breakpoint, so the floor needs a wide screen **and** a fine pointer. A narrow desktop iframe therefore renders 16px fields, which is accepted. `src/styles/mobile-zoom.test.ts` holds the floor, refuses a bare `md:`, and refuses a caller `text-*`, which a custom utility cannot outrank (#322). |
| Inline columns vs. a map strip above the list (`InlineEmbedView`)               | container, in CSS (`@container`, `@min-sy-cols:`)                     | The same fit question, asked of the widget's own width, with no JS. The crossing is its own token, not `WIDE_MIN_PX`.                                                                                                                                                                                                                                                                                                                                         |
| Inline vs. map-first (`App`)                                                    | the entry, once                                                       | Not a size question: every embed and every frame is inline, and only the standalone page opened directly is map-first.                                                                                                                                                                                                                                                                                                                                        |
| Reduced motion, color scheme                                                    | preference                                                            | Not a size question at all — see the accessibility motion seams below.                                                                                                                                                                                                                                                                                                                                                                                        |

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

**There is one embedded form, `InlineEmbedView`** (`src/views/`), and the entry picks it once:
every `<sahaj-atlas>`, and the standalone build when framed. Only the standalone page opened
directly — and a SahajCloud live-preview session — renders the map-first `FullInterface`, and
only with a map: `App` makes every map-less atlas inline, so no drawer ever renders without a map
behind it. Both are lazy chunks, so `react-map-gl` stays out of the eager graph, and both run
`useInterfaceBoot` once. The expanded map is `MapInterface`, the same interface without that boot.

- **The content column is the same `DrawerStack`, `inline`**, with no vaul root: the body does not
  scroll, a sticky footer is static, there is no snap ladder, peek strip or cross-fade — two
  layers in flow would stack rather than overlap.
- **The map column is its own map**, and is deliberately NOT published with `setFrame`: a dialog
  opened from the content must not be confined to the map. The two maps never coexist, because
  both write the one camera-settled flag.
- **The inline map's controls sit in a toolbar above it** (`InlineColumns`), not on it, so the
  map's own corner keeps the credits alone. A view renders its own Calendar or List control,
  since it needs the drawer's `dismiss`, and `InlineTools` portals it into that toolbar; where
  the toolbar is not on screen the control stays in the view's own row. **The toolbar never
  wraps**: where the filter row would, it gives way to one Filters button opening every question
  in a `Modal`. That is **measured, not a breakpoint**, since the row's width follows its answers
  — a hidden copy at its natural width is held against the room the toolbar leaves it
  (`FilterMenus layout="fit"`, and its story shows it).
- **Inline, the box is capped in width and centred**, and side by side the map's square is
  capped to fit one screen under everything above it (`--sy-map-cap`, CSS only, so a widget far
  down a page can still meet the fold).
  ⚠ **A class's aside caps the map's HEIGHT and never its track** (`--sy-aside-h`): the aside
  arrives with the class, and a track reading it would widen the content column under the reader
  as the class loaded. The map gives that height up from its own, so no column moves either.
- **Under the host's header, the widget paints its own background once it has scrolled up there**
  (`HeaderBackdrop`, whose JSDoc holds the mechanism). Two things the code cannot say: the bands
  keep their place, because following the header live made them jump; and the strip sits behind
  any header that sets a z-index, which the widget's `isolate` box cannot outrank.
- **Inline, the widget keeps clear of what is above and below it**, a host header included, from
  outside the box so its container queries still measure the box. Not where `boxed`, and not in a
  frame, which has no page around it to clear.
- **Inline, the widget has no padding of its own and, by default, no background**, so the text
  lines up with the host's — except where the host pads nothing, its element running to the
  window's edge as Wix and wemeditate.com's own page did, and the box keeps its own gutter
  (`useHostGutter`). The host's background shows through only where it is a gentle step from our
  own, measured in ΔE2000; past that step the box takes the theme's own background, rounded and
  padded to sit apart from the page. `hostBackground` (`config/theme/host-background.ts`) reads
  what the page paints under the box with `elementsFromPoint`, so it reaches the sibling layer a
  site builder paints into, such as Wix's `<wix-bg-image>`; `hostRamps` rebuilds the colour ramps
  on it so fills still stand off it while text stays our own black or white; and
  `watchHostBackground` re-reads both when the host restyles an ancestor or the OS colour scheme
  flips, which the embed's `auto` theme reads by too, so the two cannot drift.
- **A host page can trap `position: sticky`, so the inline column holds its sticky parts itself
  there** (`useStickyFallback`, `InlineEmbedView/sticky-fallback.ts`), and does nothing anywhere
  else. ⚠ The move runs on the window's scroll timeline: set from a scroll listener the parts land
  a frame late and stutter. `overflow-trap.html` in `pnpm review:embed` is that host.
- **The widget is its own stacking context inline** (`isolate` on `InlineLayout`'s box), so no
  z-index inside it paints over the host's sticky header. Keep in-flow z-indexes to the few levels
  they need; dialogs and menus portal to the overlay layer, outside that box: a `popover` child of
  the theme root, kept open so it draws in the browser's top layer, because an ancestor of the
  host's caps any z-index we could give them (`publishLayer`, `lib/overlay.ts`). Inside it they
  take `z-50`, above the drawers.
- **The inline map is a still picture** (`MapLayer onTap`): every gesture handler off, no pin
  hover, no tab stop, and a tap anywhere does what "Expand map" does, on every device.
  ⚠ Through react-map-gl's reconciled handler props, never `interactive={false}`, which is
  construction-only: `reuseMaps` hands the same instance to the expanded map.
- **Back sits above the page heading on every inline view**, labelled in full: `BackButton`
  renders into `InlineAbove` wherever a view puts it, and `NavRow` keeps only the view's own
  controls.
- **In one column the place search comes before the map, in the DOM as on screen** (`InlineLead`):
  a view on a `hasSearchChrome` route renders the bands above its list through a portal, into a
  host `InlineColumns` keeps ahead of the map in one column, and into one at the content column's
  start beside the map, so Tab meets them in the order they are drawn. ⚠ Crossing the two layouts
  remounts the bands, and text typed but not yet searched goes with it. One box moved across would
  keep the text, but it reconnects the geocoder's element, which leaves one more live region in
  the host's `<body>` per crossing (`tests/browser/tab-order.spec.ts`). One `InlineLead` per
  view, so its bands stay adjacent siblings, which the near-me offer's rule against the location
  line reads (`globals.css`).
- **The add-a-class flow is the inline column's view** (#147): it asks for a sheet to keep the
  page in, and the column has none, so it takes the page's place with Back to it. The inline map
  carries no **Add a class** button (owner decision) — its way in is the list's row, and the
  expanded map's own control.
- **`collapse=true` cuts a long list with "Show more"** (`ListClamp`): the open flag sits above
  `DrawerStack`, which remounts each view, so one press holds for the visit. ⚠ Search results are
  outside the cut and are NOT bounded by it: `DynamicEventsList` passes `auto` to `LoadMore`, so
  the near segment reveals its next page on a scroll, with no press.
- **Layout is measured on the widget, in CSS** — `@container` with `@min-sy-cols:`, never a
  viewport variant (#107).
- **The host's page is `host-page.ts`'s business, and every read there is guarded** — hosts patch
  `getBoundingClientRect` and friends, and a throw would take the embed down with it. It answers
  where the host's header ends, whether an ancestor clips what grows (`boxed`, which WeMeditate's
  `/map` shell exists for), and whether the box is too small to browse in (`useTooSmall`), which
  goes on the readiness marker for SahajCloud's verifier. `hostHeading` makes the page heading an
  `h2` under a host `h1` — one hidden from everyone does not count, one hidden only visually
  keeps ours an `h2` — and leaves it out on the view the HOST opened the widget on
  (`useLandingView`), which `backStep` treats as a root, so Back is left out there too.
- **The expanded dialog is module-private in `InlineEmbedView`.** It publishes itself as the app's
  portal target, needs `contain: layout`, and has one caller, so it is not an atom; `Modal` stays
  the generic dialog. Its visible exit is "Close map" in the map's corner, which the filter
  buttons keep clear for it, and closing focuses its opener or the page heading where that is
  gone. Behind it the inline column sits in a hidden `<Activity>`: its effects would otherwise
  frame a map that is not there and write the stores the expanded map reads, and Radix's
  `hideOthers` skips any subtree holding a live region.

### The expanded map is contained by its FRAME (issue #169)

**The frame is `contain: layout`, and that one property does all of it.** It makes
the element the containing block for every fixed descendant, so the canvas and the
drawers are identical to the map-first page — containment is NOT a
`fixed`-to-`absolute` swap. It also makes the frame a **stacking context**, which
answers "what is our z-index relative to the host's": nothing inside the frame competes with
the host's CSS. `lib/overlay.ts` holds the one reference
(`setFrame` / `frameElement`) — there is only ever one.

⚠ **For layout, that one property does all of it. WebKit's compositor needs a second one,
`transform: translateZ(0)` — the `transform-gpu` utility — on a box that scrolls with the page**
(#424). WebKit computes the clip of a composited layer under a `position: fixed` ancestor in
viewport coordinates when its compositing root is the page, and never refreshes it on scroll;
Mapbox's WebGL canvas is such a layer, and on a real host's embed iOS Safari showed the map
lagging its box, then vanishing, while the page scrolled. **Layout was correct the whole time**,
so neither `getBoundingClientRect` nor a Playwright WebKit screenshot shows the bug — only a real
touch scroll on a device does. So the inline map's box carries it; the dialog is itself `fixed`,
so the clip under it cannot go stale. The inline map's own layer is `absolute`, not `fixed`
(`MapLayer inBox`), because with the canvas fixed its controls still vanished as the page
scrolled: no fixed ancestor is left in a box that scrolls.

⚠ **`contain: layout` must never go on the scope root, and this rule does not
change.** Same mechanism, opposite direction: on the root it would re-parent the
fixed layer onto the HOST's element, a box a map-less embed shares with the host's
page. On the dialog and the inline map's box, re-parenting is the entire point.

⚠ **Every box the fixed layer resolves against clips with `overflow-clip`, never
`overflow-hidden`** (#326). `hidden` is still a scroll container, so the browser scrolls
such a box to reach a focused field — and a clipped box offers no scrollbar and no wheel
to scroll back. Measured on a phone, focusing a registration field carried the widget hundreds
of pixels out of its dialog.

Two mechanisms produce the overflow, and both are ours to clip: a **snap-translated sheet**
contributes its own translate to the dialog that holds it, and the **panel itself** carries
vaul's `::after` background filler (`styles/vaul.css`), which no view creates and none can
decline — so the Drawer atom's `content` slot clips too. `lib/overlay.clip.test.ts` names the
boxes and `Drawer.scroll.test.tsx` holds the panel, because this is a rule that gets applied in
one place and missed in the other.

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

- **`@radix-ui/react-focus-scope@1.3.4`** asks `container.contains(event.target)` for a
  `document`-level `focusin`/`focusout`. Inside a shadow root that target retargets to the
  container's own _ancestor_, so the test is always false. Three consequences, not one: a
  **modal** dialog does not trap, the `Tab` edges never cycle, and the **mount auto-focus**
  instead focuses every non-link tabbable in turn, `select()`ing each text input. The patch takes
  the target from `composedPath()[0]`, resolves every `activeElement` read through the boundary,
  and exempts a `relatedTarget` that is the container's own shadow host, which is how focus coming
  **back in** from the host's page reads. Without that exemption, closing a popup the host opened
  over our modal sends focus to the wrong control.
  ⚠ **Focus moving between two of our own controls never reaches `document`.** Seen from outside,
  the event's target and its `relatedTarget` are one host, so it stops at the shadow root. The trap
  therefore holds `Tab`, but never pulls back focus our own code moves behind an open modal. It
  pulls back focus a host's script takes only once focus has entered from the host's page, which
  is when the scope first records a control.
- **`@radix-ui/utils@0.0.5`** (what Radix calls for `hideOthers`) does **not** walk
  `host.children`, as an earlier version of this file claimed: it rewrites the target to the
  host, keeps it, and stops there. The conclusion was right and the mechanism was not, which
  matters because a later author reasons from the mechanism. The patch keeps the real target,
  crosses the boundary through `ShadowRoot.host`, and descends into a kept shadow root — which
  also puts the widget's own live regions in the sweep's reach, so the library's issue-10
  exemption is collected from the target's root as well.
  ⚠ **A patch follows the CODE, not the package name.** This one was keyed to `aria-hidden`
  until Radix vendored the fork, and nothing failed meanwhile: the patch kept applying to a
  package the runtime graph no longer loaded. `shadow-patches.test.ts` holds that history, and
  the fifth defect this patch leaves unfixed because nothing calls it yet.
  ⚠ **Unlike focus-scope, `@radix-ui/utils` carries no `pnpm.overrides` pin**, deliberately: an
  override would force a consumer that pinned a newer fork onto our patched 0.0.5 without the
  patch having been re-cut against it. A second copy instead reds
  `shadow-patches.test.ts`'s consumer pin and reaches a person.

`src/lib/shadow-patches.test.ts` drives both through a real root in jsdom, and
`tests/browser/modal-focus.spec.ts` drives the focus-scope one on a host page in Chromium: the
`Tab` cycle, and the `focusout` exemption.

**What needed no patch, so nobody re-derives it:** the dismissable layer decides "inside" from a
React `onPointerDownCapture` on its own content, so click-outside and Escape are unaffected; and
close-focus is ref-based in dialog, dropdown and popover. `react-remove-scroll`, Radix's modal
scroll lock, is shadow-aware for the element it wraps, and no further: a dialog's content beside
its overlay is a shard, asked about the shadow host every event retargets to, so each wheel and
touch over it is cancelled. ⚠ So every modal dialog's `Content` sits inside its `Overlay`
(`Modal`, `ImageGallery`, the expanded map); `tests/browser/scroll-lock.spec.ts` holds two.

**No library replaces either patch, so nobody repeats the search.** `focus-trap` is
shadow-correct in exactly the two ways the patch is, but cannot be reached from here:
`@radix-ui/react-dialog` hard-codes `trapFocus` on its `FocusScope` with no prop to decline it,
and four primitives mount that one component — so the choice is three patched reads covering all
four, or replacing all four. `focus-lock` holds the deep-active-element read verbatim and does
not export it.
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
`@radix-ui/utils` and search-js-web by the spec above. Every row is pinned in `src/lib/shadow-patches.test.ts` — a
behavioural spec wherever jsdom can show the defect, plus a drift pin on the built files — and
that spec fails if `pnpm.patchedDependencies` gains a patch it does not pin. Check this table
whenever a patched package has a release.

| Patch                               | Fixes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | Upstream                                                                                                                                                                                                                                                   | Remove when                                                                  |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| `vaul@1.1.2`                        | Stops vaul injecting its unscoped `<style>` (global `@keyframes`) into the host's `<head>`; forwards `modal` to Radix so `modal={false}` is really non-modal (#30, #91). ⚠ The `modal` hunk is in `dist/index.mjs` alone — the build every consumer loads; the `require` build has only the CSS hunk                                                                                                                                                                                                                                 | [vaul#497](https://github.com/emilkowalski/vaul/issues/497), [vaul#192](https://github.com/emilkowalski/vaul/issues/192). **Unmaintained**: the upstream README says so. Re-check with `npm view vaul version time.modified` and the note atop that README | A vaul release forwards `modal` and stops injecting CSS, or we move off vaul |
| `@radix-ui/react-focus-scope@1.3.4` | `focusin`/`focusout`/`activeElement` retarget to the shadow host, so the modal trap, Tab cycle and mount auto-focus break (#236)                                                                                                                                                                                                                                                                                                                                                                                                     | [primitives#3353](https://github.com/radix-ui/primitives/issues/3353) (open)                                                                                                                                                                               | FocusScope resolves `composedPath()` and the deep active element itself      |
| `@radix-ui/utils@0.0.5`             | `hideOthers` cannot cross a shadow boundary, so a modal never hides the background (#236). ⚠ Radix's own fork of `aria-hidden`, which dialog 1.3.4 and select 2.4.4 moved to — the patch followed it there                                                                                                                                                                                                                                                                                                                           | [aria-hidden#14](https://github.com/theKashey/aria-hidden/issues/14) is the related closed report against the library the fork came from                                                                                                                   | A release that climbs `ShadowRoot.host` and descends into kept roots         |
| `@mapbox/search-js-web@1.6.0`       | `MapboxEventManager.remove()` re-armed its own telemetry timer, so every place-search field the widget unmounted left one running for as long as the host kept the page open (#487). ⚠ The hunk is in `dist/index-esm.js` alone, and nothing of ours declares the package. **shortcut:** an element React builds in a pass that never commits runs no `disconnectedCallback`, so its timer outlives the page — measured at one, not growing; if that count is ever seen growing, arm the timer on push instead of in the constructor | None: Mapbox's search-js repository is not public. 1.6.0 is the newest release — re-check with `npm view @mapbox/search-js-web version time.modified`                                                                                                      | `remove()` clears its own timer, or the timer becomes reachable              |

**`pnpm.overrides` also holds `undici` and `ws`, which pin no patch.** Each is a security floor
for build tooling: `wrangler`'s `miniflare` pins both to one exact version that carries known
advisories, and no patch release can lift an exact pin — miniflare's newest release still pins
`ws` at 8.23.1, inside the range of four high DoS advisories. `pnpm audit` reports them the
moment the override goes. Nothing here ships either to a browser. Remove one once `pnpm audit`
stays clean with it gone.

⚠ **Nothing inside the dialog may size itself off the viewport.**
Every drawer and sheet is `position: fixed`, so `100dvh` is only right
while nothing has taken the containing block — and the dialog takes it, short of the
window by the host's header. The fix is one token, `--sy-frame-h`: `100dvh` on `.sy-atlas`,
`100%` on `[data-sy-frame]` (which the dialog carries), so one value is right
in both places. `--sy-sheet-top` needed the matching correction, since the dialog's
own top must be subtracted from its viewport-coordinate source.

**vaul is handled by its own API, not a patch.** It measures `container` when given
one and `window.innerHeight` otherwise, so the Drawer atom hands `Vaul.Root` the `frameElement()`
itself, when there is a frame. ⚠ That box is **not** the portal target:
conflating the two inverts the sheet, and the note on `rootProps` in `Drawer.tsx` says
why.

⚠ **Without the Popover API, a host ancestor carrying `transform`, `filter`, `perspective`,
`contain`, or a `will-change` naming one of them confines the surface to that element**; the
overlay layer's top layer escapes it everywhere else — re-measure this against the table below
for any change. `container-type` is **not** on that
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
§ "The expanded map is contained by its FRAME" above owns why.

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
  exactly what a caller outside the folder imports.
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
- **A row in a growing list should not subscribe to the URL.** `EventCard` is the
  repo's one `React.memo`, since the search results list pages to hundreds of rows.
  `memo` only holds because the card reads the searched place from a prop, not
  `useSearchParams` — router context bypasses `memo` entirely.

## Rendering an anchor

**Do not render a bare `<a href={…}>`.** Use the `Link` atom. If a component
genuinely must emit its own anchor, its href must go through **`isSafeHref`**
(`src/lib/shape/href.ts`) first — `safePath`-clean, or an allowed scheme — and a
refusal reports via `reportInternalError` and degrades to inert content. Only
`Link` renders a JSX anchor (`Button` is always a `<button>`), and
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
  leaves the class in the DOM saying nothing. Put `truncate` on an inner span (`Button` and a `Link` with a `variant` wrap a string label in one themselves).
- **An `<input>` renders no pseudo-element at all**, so a field takes a drawn height instead.
- **Two such areas that meet take each other's pixels**, the later element winning every shared
  one, so both controls measure short. Controls that sit flush are drawn at 44px instead, and
  rows that sit close get `pointer-coarse:` spacing. The gate measures by hit test, so neither
  fix can be assumed from the class list.
- **A scrolling box's edge clips it too**, so the first and last control in a scrolled body lose
  the `::after`'s overhang. Pad the body `pointer-coarse:` (FilterMenus' `FilterPanel`, #645).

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

**Motion needs a way out** (WCAG 2.2.2, issue #104). Anything that moves on its own for more
than five seconds needs a visible, keyboard-operable control to stop it, and must not move at all
under `prefers-reduced-motion: reduce` — read live via **`usePrefersReducedMotion`**, not a
one-shot read at mount.

**The rest of the app's motion is off under that preference too, through four
seams — one per animation technology** (issue #102):

- **framer-motion** — `MotionConfig` in `src/providers.tsx`, driven by
  `usePrefersReducedMotion()`, NOT framer's own `reducedMotion="user"`, which reads the media
  query once at mount and misses a mid-session change.
  ⚠ **Write `m.*`, never `motion.*`** — lint refuses the import and says why. ⚠ An `m.*`
  rendered outside `Providers` never leaves its `initial` values, so a spec or story that
  mounts one goes through `Providers`.
- **vaul's drawers** animate in CSS, so an additive
  `@media (prefers-reduced-motion: reduce)` block at the foot of `src/styles/vaul.css` kills both
  `animation` and `transition` — vaul's own hook covers only the first.
- **The Web Animations API** — the Drawer atom's height ease reads `usePrefersReducedMotion`
  itself: neither `MotionConfig` nor the vaul media query reaches an `element.animate()` call.
- **The map camera needs nothing.** mapbox-gl short-circuits its own camera calls and reads the
  media query live — see the comment in `src/hooks/use-mapbox.ts` for the two ways to break
  this (`respectPrefersReducedMotion: false`, or `essential: true` on a camera call).

**Forms announce their errors, once** (WCAG 4.1.3 / 3.3.1, issue #102). `InputField`'s error span
defaults to `role="alert"` for the fields a viewer is not focused on; `aria-describedby` covers
the one they are. Focus moves to the first invalid field via react-hook-form's
`shouldFocusError`, so a custom form control must **forward a ref** to something focusable, or
RHF skips it silently. Set `silent` on a form that checks validity as the viewer
types.

**Atoms supply their own words.** `Spinner` says "Loading", `Alert`'s dismiss button "Close" and
`Chip`'s "Remove {x}", each through `useTranslation` from `react-i18next` (`common.a11y.loading`,
`common.chrome.close`, `filters.chrome.remove`), so a call site never passes a `closeLabel` or
`srLabel`. The dismiss buttons are `iconOnly` `Button`s, whose label is also their visible hint, so
those two keys are declared in `schema.json`; only a string that is spoken and never shown lives
under `a11y`. A visible word is still a prop (`title`, `description`, `label`).

**A control on the drawer needs `data-vaul-no-drag`.** vaul reads a tap carrying any
micro-movement as a drag and swallows the click, so a control without this attribute
fires only intermittently on touch. The `Button` atom sets it for you. Anything
hand-rolled (the image gallery's tiles) must carry it itself.
