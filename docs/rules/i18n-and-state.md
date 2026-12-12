---
description: i18next localization and zustand state-store conventions.
paths:
  - 'src/config/i18n.ts'
  - 'src/config/store.ts'
  - 'src/config/theme/brand-palette.ts'
  - 'src/hooks/use-filters.ts'
  - 'src/hooks/use-locale.ts'
  - 'src/hooks/use-reveal.ts'
  - 'src/config/translations/**'
  - 'src/config/a11y/**'
  - 'src/config/locale.ts'
  - 'src/hooks/use-available-locales.ts'
  - 'src/lib/ownership.ts'
  - 'src/lib/locate-machine.ts'
  - 'src/lib/challenge-machine.ts'
  - 'src/views/DrawerStack/sheet-machine.ts'
  - 'src/hooks/use-actor-selector.ts'
---

# i18n & State

## i18next (`src/config/i18n.ts`) — the CMS owns every string (#198)

- **Three words, three meanings. Do not mix them.**
  - **Locale** is a BCP-47 tag the widget can render in (`en`, `pt-BR`). It is the
    unit of everything on this path: `?locale=`, the loader script's `locale=`,
    `availableLocales`, a query key, i18next's active language. Every symbol that
    handles one is named for it — `applyLocale`, `bootLocale`, `preferredLocale`,
    `useAvailableLocales`.
    ⚠ `useLocale().formatLocale` is not one: it is the active locale written the way the
    visitor's browser region writes it (`en-CZ`, `en-GB-u-hc-h12`), for formatting dates and
    times only. Never fetch, store or key a query on it. ⚠ Its region is a date-order choice,
    not the visitor's, so a format reads `useLocale().formatRegion` instead — `src/AGENTS.md`
    § Dates and times owns that split, and loads for the files it constrains.
  - **Language** is a human language as CONTENT — an event's spoken language in a
    filter, or a display name for one (`languageLabel`), plus
    `useLocale().languageCode`, the base subtag a font subset keys on.
  - **Translations** are the strings themselves: one bundle per locale
    (`TranslationTree`, `translationsQuery`, `config/translations/`).

  The rename that established this is only worth keeping if it holds. A new symbol
  that resolves, narrows, stores or fetches a tag says `locale`, never `language`.

- **Screen-reader strings are this repo's** (`src/config/a11y/`). A string that is only ever
  spoken lives in `<locale>.json`, mounted at `<group>.a11y.<key>`, machine-translated by whoever
  adds it; translators never see it. English is mounted into the boot resource
  (`config/i18n-options.ts`); every other locale's file is a lazy chunk, mounted onto its SahajCloud
  bundle inside `translationsQuery`, so the cache, the warm-up and `applyLocale` hold one tree. A
  key a file lacks falls back to English through `fallbackLng`. A string that is both seen and
  spoken stays in SahajCloud.
- **Every other key is DECLARED here, in `src/config/translations/schema.json`** (#559), in
  SahajCloud's own schema format. A key, its English and its translator note are added, renamed
  or removed there, in the same PR as the `t()` that reads it. A bot copies the file into
  SahajCloud's `sy-atlas-translations` on every merge that changes it
  (sydevs/claude-workflow#335), and that copy is SahajCloud's whole declaration of the key
  (sydevs/SahajCloud#1377 retired the boot reconcile of #1317) — so a key change is one commit in
  one repo, where it used to be three PRs across two in a fixed order.
  - **A rename that keeps its translations carries `renamedFrom`**, naming the key it takes them
    from. Without it the new key starts from its `default` in every language. Remove the mark once
    SahajCloud has applied it: a spent mark carries nothing (sydevs/SahajCloud#1377 spent every
    mark at once).
  - **An editor's wording in SahajCloud's admin wins, in every language including English.** A
    `default` here is the English: what the widget boots with, and what SahajCloud's machine
    translations are made from. Rewording one leaves an editor's override alone, but makes the
    key's machine text owed again in every locale. SahajCloud's machine check holds the sync PR
    until an agent fills them with `pnpm translations:machine` there; sydevs/claude-workflow#356,
    still open, is what will do that as the sync PR opens. The weekly English sync turns an
    editor's English override into the `default` here.
  - **A key SahajCloud's own server reads is declared here too, carrying `reader`**
    (sydevs/SahajCloud#1324): `emails` is its registrant mail, `seo` the atlas landing page's
    `<head>`, `event.auto_title` its auto-titles, and `common.chrome.widget_label` that page's
    fallback `<title>`. One file therefore answers who may name an atlas translation key.
    ⚠ **SahajCloud's own fragment and the composer that merged it are gone**, so nothing there
    can name an atlas key: the synced copy is the whole declaration, and a contract check in
    SahajCloud's required CI refuses a hand edit to it. A key only that server reads — all 40 of
    them — is added here, marked, and arrives on this repo's next merge.
    - **The mark is read, never a list of tab names**, by `englishDefaults`, the `DeclaredTranslations`
      type, `scripts/bundle-translation-defaults.mjs` and `TRANSLATION_SELECT` — so a marked key
      reaches no bundle and types no `t()` call. Dropping a mark ships email templates to every
      host page; `translations.test.ts` pins the set and the one reader name.
      ⚠ **Only a marked TAB is left out of the select.** `TRANSLATION_SELECT` asks for `common`
      whole (`src/config/api/fetch.ts`), so `common.chrome.widget_label` comes back with it and
      reaches i18next on every host page. A mark nested inside a selected tab keeps a key out of
      the bundle and the `t()` type, not off the wire.
    - **It still needs an English `default` and a translator note**, like every other leaf: that
      English is the floor SahajCloud writes for a locale nobody has translated.
  - `src/config/translations.test.ts` holds the declaration and the call sites against each other
    in both directions, exactly: a key read and not declared, or declared and read by nothing,
    reddens the lane.
- **A top-level group is one screen a translator can open.** Each becomes a SahajCloud tab, and
  its `preview` points the admin's Live Preview panel there. So a key belongs to the group whose
  preview SHOWS it, whatever component reads it. Words used on many screens stay in `common`,
  and `correction` and `errors` are their own tabs because each is its own screen. A tab whose
  screen is a class page names `?sample=event|register|correct`, and the standalone build opens a
  real class there (`config/live-preview/sample.ts`). `emails` previews on SahajCloud's own
  `adminPage`. A description says where the words appear and what each `%{placeholder}` stands
  for, in a translator's words — never a component, a hook or an issue number.
- **A translations preview session marks every string with its key**
  (`config/live-preview/translations.ts`). An i18next post-processor appends the key in
  zero-width characters, and focusing a row in SahajCloud outlines every place that key is shown
  (both in `translation-preview.ts`). The same session merges the form's
  unsaved words over the fetched bundle as the translator types. ⚠ Standalone-only, like the rest
  of `config/live-preview/`: a mark makes an empty string non-empty, so marked copy must never
  reach a host page (`Widget.standalone.test.ts`). ⚠ `translation-preview.ts` is a
  `contractSync` copy of SahajCloud's `src/lib/livePreview/translationPreview.ts`: change it there,
  never here, and its behaviour is tested there too (sydevs/SahajCloud#1359).
- **One namespace, nested keys** (`event.display.chip_today`). i18next resolves the
  nesting natively, so there is no `common`/`events` split any more and every hook
  call is a bare `useTranslation()`.
- **Interpolation uses Ruby-style delimiters** `%{var}`, not i18next's default
  `{{var}}` — the CMS stores the copy in that form. Match it in code and in the CMS.
- **A link inside a sentence is `<link>…</link>` in the copy** (`splitInlineLink`,
  `lib/shape/inline-link.ts`), so each language places the link and words it. The code owns the
  href, and the string is never rendered as markup. A translation without the span renders as
  plain text. `registration.form.privacy_policy` is the one key that uses it today.
- **`count` is a reserved plural trigger.** Do not pass it for a plain number: `t()`
  resolves `key_one` / `key_other` instead of the base key. Pass it only for a key the
  declaration marks `plural: true`, whose `default` is then an object of plural forms.
  For a non-plural number, name the variable something else.
- **The declaration's English is the boot resource**, not a cache: `DECLARED_ENGLISH`
  (`src/config/translations/`) is built from the `default`s by a pure function, i18next
  initialises from it synchronously, `src/types/i18next.d.ts` derives every `t()` key's type from
  the same file, and Ladle and the node lane read it. It is also what a viewer sees when a CMS
  read fails, and the FLOOR under every bundle that succeeds: `applyBundle` merges deep, so a key
  the sync PR has not carried to SahajCloud yet renders English rather than its own dotted name
  (`locale.floor.test.ts`).
  ⚠ **Only the `default`s reach the bundle** (`scripts/bundle-translation-defaults.mjs`, whose
  header holds the measurements). A JSON import is one object literal, so nothing tree-shakes the
  notes and bounds out of it, and the declaration whole does not fit `pnpm size`'s headroom. So a
  leaf may gain a note, a bound or a `renamedFrom` at no cost to a host page.
- **`applyLocale` (`src/config/locale.ts`) is the ONE writer of the active
  language.** Exactly one caller: `AppShell`'s layout effect. There is no
  language picker; the language is detected, never chosen in the widget. Never call
  `i18n.changeLanguage` anywhere else — a
  language change is a fetch, a resource write and a switch in that order, and PR
  #168 found that two owners of that sequence disagree within a frame, with the
  winner decided by effect ordering. `en` goes through the same path, which is what
  lets an English copy edit in the CMS reach a live widget with no deploy.
  ⚠ **One writer is not one call at a time.** `AppShell`'s effect keys on the
  offered set, which answers `['en']` until the config lands, so a `?locale=fr`
  page has two calls in flight within a frame. A module-level generation counter
  in `locale.ts` makes the last CALL win rather than the last read to settle —
  keep any new await inside `applyLocale` behind that check.
- **The boot warm-up must fetch the key `applyLocale` will read.** Use
  `bootLocale` (`src/config/locale.ts`), never `i18n.language`: that is the
  raw detected tag, and it answers neither the loader script's `locale=` (in no
  detector) nor `preferredLocale`'s narrowing of a regional tag. Both callers —
  `App`'s mount effect and `PathBoot` — must pass the same thing, or React Query
  merges nothing and one of the two requests is read by nobody.
- **The offered set is `sy-atlas-config.availableLocales`**, read at runtime through
  `useAvailableLocales()`. SahajCloud refuses to save a locale there until its translations
  are published, so `preferredLocale` narrows against it verbatim. Anything unusable —
  a failed read, an empty array, a missing field — answers `['en']`: never switch to a
  language whose publication cannot be proven.
- **`applyRequestContext` sets `?locale=` only when it is absent**
  (`src/config/api/client.ts`). The translations read names its own locale, and it is
  the one request whose locale is deliberately not the active language.
- **Detection persists nothing** (`i18nDetectionOptions`): `order: ['querystring',
'hostHtmlLang', 'navigator']`, `caches: []`. The library's defaults would read
  cookies and localStorage, and write `i18nextLng` onto the HOST page's own origin —
  undeclared storage on a domain that is not ours (#95). Read the active locale with
  `useLocale()`, never `i18n.language` directly. `?locale=cimode` is refused
  (`convertDetectedLanguage`) — it is i18next's translator-debug pseudo-language, and
  a link carrying it would render someone's embed as raw dotted key names.
- **`preferredLocale` replaced `supportedLngs`** (`src/config/i18n-options.ts`). It
  narrows a requested tag against the runtime set, before the fetch: exact match
  case-folded, then base tag (`de-DE` → `de`), then a regional variant of that base
  (`pt` → `pt-BR`), then English.
- **A copy budget is declared beside the key**, as `maxLength` plus `strict`
  (sydevs/SahajCloud#705), and SahajCloud is what blocks a save over it. There is still no budget
  spec here — a gate in this repo could only ever see English.

## zustand stores (`src/config/store.ts`)

Eleven stores, each the single source of truth for its own slice:

- **`useViewState`** — map camera (`zoom` / `latitude` / `longitude`), current
  `selection`, `boundary`, and the outlined country or state (`focus`). Read it with a **`useShallow`** selector on the
  map's hot path, and keep that pattern for any multi-field read.
- **`useRegistrationDraft`** — in-progress RegistrationView form values, hoisted
  out of the form so the md-crossing drawer remount cannot drop a half-filled
  form.
- **`useListingDraft`** — the add-a-class or correction flow's session (#147): the draft, the
  sender's own address, the step, whether Check has been seen, a correction's answer to "What
  needs fixing?" and its report, and the classes the sender ruled out (#578). Keyed on the route
  and the history entry, so the panel can remount across the breakpoint without losing it, and a
  reopened flow starts afresh once sent.
  ⚠ **A store, not a machine, by the owner's decision** (2026-11-30): its steps can be visited in
  any order through Edit, Back and the step bar, so it is a value, not a lifecycle.
- **`useCameraHistory`** — per-`location.key` camera snapshots. Write it
  imperatively (`rememberCamera`, via the `Link` atom and `useAtlasNavigate`)
  before an in-widget push, and read it on a POP (`useFrameOnTop`) to restore the
  viewport a viewer left. Non-reactive (`getState()` only, so a write never
  re-renders the map) and FIFO-capped so a long embedded session stays bounded.
- **`useCameraTarget`** — where a camera move in flight will land, or `null` at rest.
  `useViewState` mirrors the camera only once the map STOPS, so `rememberCamera` would
  otherwise snapshot the place a fly left for the screen it is flying to. Non-reactive,
  like the history it feeds.
- **`useCalendarPosition`** — the day the calendar's Month has in view: its month, and on a
  phone the day whose classes it lists, so a filter apply or returning from a class does not
  reset the Month to today. Session-scoped. The view itself is not here: it is the route
  (`/calendar/week`, with `week` for a Week that does not start today), so a shared link opens the
  view and the week it was sent from.
- **`useReportModal`** — whether the report-issue modal is open, plus the thrown
  message when an error CTA opened it. A store, not local state, because its
  two triggers (`ErrorFallback`, `DrawerErrorFallback`) sit
  in unrelated subtrees, and both must reach a host mounted
  **outside** the ErrorBoundary rendering them. `ERROR_POLICY` decides whether
  either CTA renders at all — it suppresses `offline`, since connectivity is not
  ours to fix and the report POST needs the network that just failed (#89). It
  is **not** part of the drawer stack: it never appears in the URL, and
  opening or closing it neither pushes nor pops history. Focus returns to the control that
  opened it through the `Modal` atom's own `useOpenerRestore`, not through anything here.
- **`useResultsReveal`** — how much of the search results list is showing: the
  row count, and whether the **distant** segment has been reached. Session-scoped
  (a reload starts at the first page — paging is a reading position, not a
  destination). A store rather than component state because the drawer stack
  remounts views, and opening an event then coming back would otherwise drop the
  reader at the top of a list they had paged deep into. Read and advanced through
  `useReveal`, keyed by **`revealKey`** (built from the events query key) — reading under a
  different key simply _is_ the first page, so a new search or a filter edit resets
  the reveal **by construction**. The reveal advances inside a `useTransition` (`aria-busy`, not
  `disable`, since a disabled control unfocuses under keyboard use).
  `revealRows` splits the sorted set at the distance boundary and clamps at
  `MAX_REVEAL` — a DOM-size bound for a widget on someone else's page, not a
  performance cliff (#98 measured windowing as a likely regression here: card
  render costs, ownership does not). **The ceiling is per-segment** (#129):
  `MAX_NEARBY_REVEAL` caps the nearby segment while a distant one exists, and it
  must stay **strictly** below `MAX_REVEAL`, or one budget across two segments
  deletes a segment instead of trimming a list. The boundary itself is two
  numbers: `NEARBY_KM` (300) and `FOREIGN_NEARBY_KM` (half that) for an event
  whose country differs from the searched `?cc` — distance alone would rank
  Belgian classes over French ones for someone searching Lille. The nearby
  segment pages itself on scroll (an IntersectionObserver in `LoadMore`). The
  distant segment always needs an explicit "Show distant events" press, and
  every later page keeps that label — a bare "Show more" would misdescribe it.
  There is deliberately **no "< N km" pill** — that button is the list's only
  distance affordance.
- **`useSheetCover`** — what the phone bottom sheet covers of the map, in px, resolved
  from the sheet's active snap. A store because `DrawerStack` writes it and the map
  camera reads it, and neither renders the other's context: the real `MapController`
  provider renders `DrawerStack`, so a context would have to flow the wrong way, and
  the drawer must not import the map's hooks. It carries `null` wherever there is no
  bottom sheet, and the camera falls back to the open snap's height.
- **`useMapCorner`** — whether the map's top-right corner (its filter buttons, and the
  credits) is hidden; `store.ts`'s own docblock owns what the corner holds. `DrawerStack` sets it
  at the phone sheet's near-full stop, which covers all of the corner but a sliver of its top. A
  store for `useSheetCover`'s reason: whatever covers the map decides, `Mapbox/MapCorner` draws
  the corner, and neither renders the other's context.
- **`useBrowsedCountry`** — the ISO code of the last country page shown, which scopes
  the place search's suggestions. ⚠ **This is the one slice that looks like it belongs
  in the URL and does not.** The URL holds what a link must reproduce for whoever opens
  it, and where the reader came from is not that: a shared `/search` link would pin the
  recipient's suggestions to a country they never browsed. `?cc` answers a different
  question — the country of the place that WAS searched — and sits ahead of this one in
  `MapSearch`'s chain. `DrawerStack` writes it, since it sees every route and `/search`
  names no country.

**One store lives beside its one consumer instead**, because nothing else has
any business reading it and `store.ts` is where a slice several subtrees share
belongs:

- **`usePaddingState`** (`src/hooks/use-mapbox.ts`) — the camera padding the
  `MapController` seam writes and the camera calls read.

**The brand palette is a CONTEXT, not a store, and that is the decision rather
than the default** (#17). `useBrandPalette`
(`src/config/theme/brand-palette.ts`) carries the resolved brand roles
`BrandTheme` painted the UI from, so the map can derive its own hexes — it
paints an SVG `fill` and a Mapbox paint, which take a literal colour, so the
CSS variables `applyPalette` writes are no use to it.

A store was built first and reviewed: it is a module singleton, so the value
outlives the component that resolved it, and keeping the two in step cost an
explicit retraction on unmount plus the rule that it must not sit in the publish
effect's own cleanup. The provider ends that class of question — the value's
lifetime IS the painter's, by construction — and `src/config/` resolves three
other values this way already (`mode.ts`, `responsive.ts`, `routing.tsx`).
**Reach for a store only where the writer and the reader have no common
ancestor.** Here `BrandTheme` is above the whole tree.

⚠ **The value must stay one object while the seeds do not change** — the map
memoises on its identity and re-registers its four marker images when that
changes, so an equal-but-new object costs a re-registration on every unrelated
re-render above the map. `BrandTheme`'s `useMemo` holds that for a tenant and
`NO_BRAND_PALETTE` holds it for the context's default, which is what every
unbranded embed, story and spec reads. `markers.ts` holds the matching rule for
the colours it derives, and `markers.test.ts` asserts it.

Three slices are **URL-derived, not stores** — the URL query is their single
source of truth, so all three stay linkable and shareable:

- **Search filters** — read with `useEventFilters`, mutate with `useSetFilters`.
  Serialized by `filtersToParams` / `filtersFromParams`. The map, the results
  list, the active-filter pills, and the FilterButton badge all read the same
  URL. The filter drawer keeps no draft: each tap writes the URL with `replace`,
  so the markers behind it and its count move at once. The drawer and the filter
  buttons on a computer both edit through `useFilterEditor`; the buttons' first
  answer over a place page pushes that place's results.
- **The list's order** is not state: the search results always take the recommended order
  (`sortEvents`, `lib/shape/sort.ts`), applied client-side to the fetched list. There is no
  `?sort=`; one left in an old link is ignored.
- **The searched location** — `?q` / `?center` / `?bbox`, plus **`?cc`** (the
  searched country's ISO code). Read with a local parse helper, not a codec:
  unlike filters, these are _replaced_ by a new search, not merged —
  `preserveSearchState` re-encodes from an **empty** base, so a previous country
  can never leak into the next search. The region filter (`?region=`) is a Where
  too and goes with the old place: a new place search keeps the other filters,
  not the region. `?cc` exists because it cannot be
  re-derived: a country with no programs has no feed geometry to resolve a point
  against, so the geocoder's answer has to ride in the URL (it drives the
  `useCountrySite` offer).
  ⚠ **In `routing=path`, these slices ride in `?atlas=` instead of the host's
  real query string.** An earlier version put them on the real query behind an
  allowlist of the twelve names the widget owns, and both ways of getting that
  list wrong were silent — a missing name dropped a filter, a surplus one stole a
  host parameter. The rule now is one sentence: `?atlas=` carries whatever the
  path does not, so there is one claimed name and one encoder in both modes.

- **Navigation** — the drawer stack is a pure function of the URL
  (`resolveStack`) — of the _router's_ location, which on a host page whose
  anchor the widget declined to take is a `MemoryRouter`'s location rather than
  the address bar's (`mountDecision`). Nothing below the router can tell, which
  is the point. Back, swipe and Esc are one `dismiss`, history-aware: a
  chronological `navigate(-1)` when in-widget `atlasDepth(location) > 0`
  (restoring the prior camera), and a structural climb otherwise — never popping
  the host page's own history.
  **Back says where it goes, and the label and the press read one decision**,
  `backStep`, worked out once in DrawerStack and handed to Back as
  `DrawerControl.backTo`. Every push stamps `from` (path and query) beside
  `depth`, because history can be moved through but never read; an entry with no
  `from` climbs rather than stepping back blind. Nothing climbs out of the view the
  host opened the widget on (`useLandingView`), which the host's page names: there
  Back is absent and swipe and Esc fold the sheet as at the root, while a step back
  through in-widget history still runs. The climb follows the region
  tree's real ancestry (`placedPathname`), and passes over a venue and any place
  holding a single in-person class (`passablePlaces`): "Back to Balham Library"
  on a class there read as going nowhere, and a one-class place only opens that
  class again. A place carries that class's own address as `singleEventPath`,
  derived in `getRegion` beside the same field on each of its rows, so the row
  shortcut, the page's redirect and the climb read one answer. A climb stamps
  `climbedFrom`, so a one-class place reached by one climbs on
  (`loneClassExit`) instead of bouncing back into the class, even before the
  feed has loaded. Register and Share say "Back to class":
  the class is still on screen behind them. The filters keep an X, since they
  sit over the page they narrow (`NavHeader close`); the filter drawer over the
  calendar also marks its control `overlay`, so its loading and error chrome
  close the same way.
  **Closing the filters shows their answers, never undoes them.** Every tap
  writes the URL, so X, swipe, Esc and "Show N classes" all run the same
  `backStep`, which for a `filters` entry lands on the results: over the search
  or the calendar it steps back there, and DrawerStack rewrites the landed
  entry's query to the answers tapped since, so no stale results entry is left
  behind; over any other view, answers replace the filters' own entry with the
  search, scoped to the place they were opened over, and none close it like any
  view. A replace keeps the entry's `depth` and `from`, so Back from those
  results still names the view before the filters, and a fresh link never takes
  the host page back.
  **Nothing draws the history behind the view.** Back names where it goes, so
  the stacked edges that once stood for each panel a repeated X would pass
  through are gone, and with them the depth bookkeeping they needed.
  **Back's label is read cache-only** (`views/nav-names.ts`): names come from
  the `['regions']` tree and the `['geojson', locale]` feed, never a fetch, so a miss
  costs the name and never the control. It is a separate pure module because
  importing `DrawerStack.tsx` to test one string would drag mapbox-gl and vaul
  into the node lane.
  **The same module owns a page's header text** (`pageHeader`): the title and
  the line under it, per entry kind, read by the view itself and by the chrome
  that stands in for it while it loads, so neither can draw a line the other
  does not. What a place is CALLED sits one layer below, in `placeName`
  (`lib/shape/country.ts`), which every surface naming a region reads.

Camera control always goes through the `MapController` seam
(`src/hooks/use-map-controller.tsx`) — never a store, never the map directly.

## Lifecycles are XState machines

A store holds a value. A lifecycle — states that may only follow one another, a timer that
moves between them, an intent the next event spends — is an **XState 5 machine** instead, so
the legal states are one type and a transition table can be tested without React. Four exist:

| Machine                              | Owns                                                                 | Driven by                             |
| ------------------------------------ | -------------------------------------------------------------------- | ------------------------------------- |
| `lib/ownership.ts`                   | which `<sahaj-atlas>` owns the page, and the teardown grace window   | `Widget.tsx`'s element callbacks      |
| `lib/locate-machine.ts`              | the one position request the place search's "Find my location" makes | the locator (`hooks/use-locator.tsx`) |
| `lib/challenge-machine.ts`           | one Turnstile frame's token, click prompt and blocked state          | `hooks/use-turnstile.ts`              |
| `views/DrawerStack/sheet-machine.ts` | the phone sheet's stop and the intents a dismissal leaves            | `DrawerStack`                         |

- **The machine module is pure**: no React, no DOM. Side effects are named actions the caller
  supplies with `.provide()`, and each module has a node-lane table spec.
- **React reads an actor through `useActorSelector`** (`hooks/use-actor-selector.ts`), one
  primitive or snapshot-held value at a time. Do not add `@xstate/react`: it is a second
  dependency in the eager graph for what that hook already does.
- ⚠ **xstate is in both eager graphs** (`Widget.standalone.test.ts`), and it cost 11.6 KiB
  (`scripts/check-bundle-size.mjs`). A fifth machine adds no library weight, but it is still a
  decision: reach for one only when the state is a lifecycle, not a value.
- ⚠ **A stopped actor ignores every later event, and a throwing action stops it.** Stop an actor
  only when it owns a timer or a child, and from the same effect that created it, so StrictMode's
  remount gets a fresh one. Supply only actions that cannot throw.

## Error boundaries (issue #89)

**Where a boundary sits decides how far a failure propagates. `ERROR_POLICY`
(`components/molecules/Fallbacks`) decides what it says and offers.** Keep the
two axes separate — an inner fallback must never re-throw to escalate.

- **Never split a view to manufacture a seam.** Every view calls
  `useSuspenseQuery` at the top, then returns its header plus body — a boundary
  inside a view drops that view's header entirely. Add a body-level boundary
  only where a real seam exists: a child with its own suspense read below the
  chrome (`CalendarBody`, `DynamicEventsList`, the lazy `EventDetails` — exactly
  three places). Everywhere else, the drawer boundary catches.
- **Fallbacks render their own chrome.** `DrawerChrome` rebuilds the header from
  the URL plus already-cached data (the region tree for a name, the titles
  sliver for an event), so both a loading and an error state keep the drawer's
  identity and its Back button. A **loading** chrome (`loading`) draws the view's
  own header with placeholders where its data goes, and swaps the geocoder for
  an inert shape — mounting a real Mapbox search
  element in a freshly-mounted fallback would instantiate and tear one down on
  every cold start. The **error** chrome keeps the live field, since there it is
  the escape hatch. Below a view's own header, use `DrawerLoadingBody` /
  `DrawerErrorBody` — never the chrome-ful pair, which would draw a second
  header.
- **Body-level boundaries need `resetKeys`.** The drawer boundary keys on the
  _pathname_, but a re-search or a filter change only moves the query string —
  without a `resetKeys` entry, one failure pins its error over every later
  attempt. Search excludes `?q` (only a label; typing never writes it — the URL
  changes when a place is picked).
- **Each such site needs its own `QueryErrorResetBoundary`.**
  `useSuspenseQuery` binds to the nearest one — without it, "Try again" just
  re-throws the cached error.
- **One table covers empty states too, not only failures.** `FallbackKind` spans
  the five classified failures and the ways a screen ends up with nothing to act
  on (`empty`, `no-nearby`, `country-site`, `unavailable`) — a
  barren region and a URL that never existed leave a
  viewer in the same position, so both render `FallbackPanel` and only the
  policy row differs. A list the filters emptied is the exception: the filters
  are the explanation and the way out, so `FilterNotice` says so in one line
  with its ways out as links, the same on every list.
  - **`unavailable`** is the row whose next step is a person: a full, ended, or
    closed class still exists, so `contact` leads with a number where one
    exists, and the recovery ladder (nearby classes) takes over otherwise. It is
    the **only** row entitled to a custom `message` — a caller may vary the
    values a row uses, never the key itself.
  - **A dead link is not a malfunction.** `color` is the tell: `danger`
    (`role="alert"`) for a real failure, `neutral` (`role="status"`) for a dead
    end or an empty list.
  - **The policy says what MAY render. `visibleActions` says what does.** It
    narrows by surface (no boundary to reset, nowhere to navigate, a geocoder
    already in the chrome) and restores the report CTA if narrowing deletes
    every way out the policy promised. ⚠ `canReport` is the one limit that can
    empty a row the restore rule would have filled: an atlas whose CMS config
    names no report form has nowhere for a report to go (#216), and the
    collection refuses a submission naming no form.
  - Actions (`retry` / `clearFilters` / `report`) sit outside the alert banner.
    The onward link sits inside it, since it continues the sentence rather than
    competing with it as a button.
  - **One column, one width** — banner, action row, and geocoder all `w-full`
    inside one `max-w-xs` box, and the field's whole prompt lives in its
    placeholder rather than a separate label line.
  - **List views left-align. Everything else centers**
    (`fallbackAlign`) — a list panel stands in for content that starts
    top-left, so centering it would move the sentence away from where the
    reader is already looking.
- **The fallback degrades — it never fails.** Anything that reads data sits
  behind its own boundary and falls back to a static rung, reporting why via
  `reportInternalError` (the one call site wired to Sentry, #108), alongside
  `reportIntegrationWarning` for host-side mistakes (a doubled script, a
  duplicate element) that leave a widget rendering nothing while every gate
  stays green.
- **Telemetry hangs off the seam, never off a component.** `@sentry/browser`
  loads from exactly one place, `import()`-ed so it stays out of the eager graph
  and out of a build with no `VITE_SENTRY_DSN`. Boundaries report through
  **`ResetErrorBoundary`**'s composed `onError` (so a new boundary cannot
  forget), and `REPORTED_KINDS` withholds `offline` (the POST needs the network
  that just failed) and `not-found` (a dead link is not a malfunction). It runs
  a `BrowserClient` on a private `Scope`, **not `Sentry.init`** — `init` hooks
  the page's own global error events, and on a host page those belong to someone
  else.
- **Above all of it is `RootBoundary`** (`App.tsx`, #92) — static, untranslated,
  inline-styled. It catches failures in what the app is _built on_
  (`Providers`, `BrandTheme`, the query client, the i18n boot), so it reads
  none of them: a rung that has to consult the thing that just broke is not a
  rung. It mounts twice — in `App` (both entries) and at the widget element's
  own React root in `Widget.tsx`, where it additionally sees the mount decision,
  the theme wrapper, and the router itself.
  ⚠ **A `routing=path` boot read (a script with no `base`, deprecated) is not one
  of those failures**, and the one
  place `ErrorFallback` renders outside `App` is there (`BootFailure`,
  `Widget.tsx`): the client record is ordinary classified data, so a 5xx on it
  gets the localized screen and its retry, not the rung above. Only a refused key
  degrades to query routing. That surface passes `canReport: false`, since the
  report modal's host mounts below it.

## Conventions

- Keep stores small and slice-focused. Add a new store rather than overloading
  an existing one.
- Co-locate the `State` type, the `Action` type, and the `create<State &
Action>()` call, as the existing stores do.
- Read with selectors (`useViewState(s => s.zoom)` or `useShallow`) rather than
  pulling the whole store object into a component.
