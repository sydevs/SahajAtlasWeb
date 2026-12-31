---
description: API/data layer — typed PayloadSDK client, zod-checked fetchers, TanStack Query.
paths:
  - 'src/config/api/**/*.ts'
  - 'src/config/live-preview/request.ts'
  - 'src/types/**/*.ts'
---

# Data layer (@payloadcms/sdk + zod + TanStack Query → SahajCloud)

The widget reads **SahajCloud** (PayloadCMS v3, REST-only) as a third-party API-key
client, through **`@payloadcms/sdk`** (`PayloadSDK<Config>`) plus **zod**. The SDK's
`payload` dependency is types-only — its dist imports only `qs-esm` at runtime — so
only the SDK and `qs-esm` reach the public bundle (this replaced `axios` + `qs`, #41).

**All three `@payloadcms/*` dependencies — `live-preview`, `live-preview-react` and `sdk` — are
pinned exact, and the version they are pinned to is SahajCloud's own `payload` version, not the
newest published one.** Their semantics are the producer's rather than a standard's: live-preview
merges a message SahajCloud mints, and the SDK types every fetcher against it. A range lets a
fresh resolve carry one ahead of SahajCloud. Move all three together, to the version
SahajCloud's `package.json` carries on `main` — read it there, never from npm, since the newest
release may be ahead of the producer.

⚠ **Naming one of the three is what let `@payloadcms/sdk` keep a caret** and reach a minor ahead
of SahajCloud (#624). `src/config/api/payload-pins.test.ts` now holds the shape, reading the
names off both dependency sections so a fourth package cannot slip in with a range — dev-only
included, since `@payloadcms/typescript-plugin` generates against the same producer. It also holds
this repo's `engines.node` inside `payload`'s own range, read from the lockfile, because
`engine-strict` fails an install only once a pin NAMES a refused release and never when the
declaration merely admits one. **It holds the version too since #627**, against the one
`pnpm types:cms` records in `provenance.json` — so a pin several minors behind SahajCloud is red
rather than silent, still offline, on two file reads.

⚠ **The lockfile half of that spec is `payload`'s range alone, and a declaration can be wider
than the rest of the tree.** `scripts/ci-workflows.test.ts` holds the whole of it: every
`engines.node` the lockfile records, skipping the packages pnpm installs on another platform.
Before #626 this repo's declaration had been admitting Node 25 against seven installed packages,
which satisfiability and `engine-strict` both read as healthy. Both specs read those records
through one reader, `src/test-support/pnpm-lock.ts` — its header says what the two regexes it
replaced got wrong.

## Generated types

- Keep the zod schemas aligned with the generated types in `src/types/payload/` — they are
  the SDK's compile-time source of truth.
- **Name the producer, not the category: `SahajCloud`, never `CMS`.** The type that pins a
  schema to the generated ones is `PinnedToSahajCloud`, and its helpers are
  `SahajCloudFormField` and `SahajCloudBlock` (`src/types/report.ts` is the worked example). The
  same preference holds in identifiers and in prose that names the API itself — `src/AGENTS.md`
  carries it as a naming rule. ⚠ A helper that names no SahajCloud type is named for its function
  instead: `PartialZodShape<T>` takes any `T`, and a producer in its name would be a claim about
  where it may be used.
- **Every schema that mirrors a generated type is pinned to it at compile time, and every pin
  is `satisfies` over `keyof`, `Record` or `Pick`** — TypeScript's own operators, never a
  hand-rolled equality type. Give a new mirror the same pin.
  - **A zod shape** carries `satisfies PartialZodShape<T>` (`src/types/zod-shape.ts`), so it can
    name only fields the generated type declares: most fields are `.nullish()`, and a renamed
    one otherwise parses as `undefined`, in silence (#191). ⚠ It pins names, never value types:
    `firstDate_tz` is nullish here and required there, on purpose. `FEED_SELECT` is keyed off
    `FeedEventSchema`'s own fields instead (`FeedSelect`, `fetch.ts`), because the feed's select
    reaches `requestJson` unchecked and nothing else would refuse a field the schema dropped.
  - **A zod enum** is declared in `z.enum`'s OBJECT form and carries
    `satisfies Record<Theirs, Theirs>` on that literal, which holds its members both ways: a
    member SahajCloud adds is a missing key, and one it renames or drops is an excess property
    on a fresh literal. A strict enum refuses either at runtime, so each would fail a whole
    read. ⚠ `WeekdaySchema`'s union is carried by two separate SahajCloud option lists, so its
    pin is an intersection of two `Record`s, each keying from one field and valuing to the
    other. One `Record` alone leaves the other field free to gain a member in silence.
  - ⚠ **zod's own `satisfies z.ZodType<T>` does not do either job** — `src/types/zod-shape.ts`
    says why, beside the type.
- ⚠ **No schema widens the pin, and none should.** An intersection beside
  `satisfies PartialZodShape<T>` admits exactly the drift the pin exists to refuse, and a read
  through `requestJson`, which nothing type-checks, has no other reader of it. Fix a name the pin
  refuses; never admit it.
- **`pnpm types:cms` is `scripts/sync-cms-types.mjs`, and it fetches every file at ONE
  commit** — the generated types, and SahajCloud's own `package.json` beside them. Fetching each
  file off the branch name let a push land between two fetches. `pnpm types:cms <branch|tag|40-char-sha>`
  takes another commit, which is how a snapshot is reproduced.
- **`src/types/payload/provenance.json` records that commit**, with a hash of each
  generated file and the `payload` version SahajCloud declared there (#627). Never edit it by
  hand. ⚠ It moves when one of those facts does, and not for a branch that moved without them:
  a run that finds them unchanged leaves the record naming the older commit, where they were
  already these.
  `scripts/sync-cms-types.test.ts` fails on types that no longer match their record, and on a
  missing record.
- ⚠ **A `payload` bump opens a re-sync pull request even when no type changed** — which is most
  bumps. That cost is what `scripts/sync-cms-types.mjs`'s header weighs the rule against; it owns
  the reasoning, this owns the cross-repo consequence.
- ⚠ **The shared re-sync commits the record only because its list names it.** That job runs
  `pnpm types:cms` and stages only the paths its own list names (sydevs/claude-workflow,
  `loop-config.json`, `contractSync.consumers.SahajAtlasWeb.paths`). The record is listed
  there beside the copies, not under `generated`, so a re-sync that moves it is still approved
  unattended and the contract check refuses a hand edit to it. Drop it from that list and the
  next re-sync leaves it stale, and the spec fails that pull request. A plain run never starts
  a record: `pnpm types:cms --record` does, should one need recreating.
- Each generated file is one entry in that script's `SOURCES`. Add an entry for a new
  endpoint contract — it never appears by magic.
- ⚠ A deleted upstream file can still resolve. SahajCloud deleted `POST
/api/contact-admin` (SahajCloud#632/#653) along with its `contact-types.ts`
  export, but the old curl URL kept resolving — it just started serving unrelated
  SEO/sitemap types into a file still named after contact. Nothing here consumes
  that content any more, and we deleted its entry from `types:cms`. Check what a fetched
  URL actually serves, not only whether the fetch succeeds.

## The shared SDK client (`src/config/api/client.ts`)

- Use **one** shared `PayloadSDK<Config>` (`baseURL = ${VITE_SAHAJCLOUD_URL}/api`)
  for both `fetch.ts` and `mutate.ts`.
- `<Config>` type-checks every `find` / `findByID` `select` / `populate` / `where`
  against the generated CMS types. Add `as const` to an extracted `select` object to
  keep its `true` literals.
- Route every request through a custom `fetch` that runs **`applyRequestContext`**.
  It attaches `Authorization: clients API-Key <atlasAuth.apiKey>` and the resolved
  i18next locale to every call.
- Anything a host page may not send attaches through **`livePreview.decorateRequest`**,
  which `applyRequestContext` calls last. One field, not a list, so iteration order never
  becomes a contract. It holds exactly one decorator: the live-preview token header and
  `draft=true` (#40), from `config/live-preview/request.ts`, hung off the session by
  `config/live-preview/boot.ts` once the signature holds. It gates on `livePreview.active`
  INSIDE the decorator, never on a token being present — the stash between capture and
  verification must send nothing, and the seam must fail closed on its own rather than
  trusting who installed it.
- **The header name lives with the decorator, not in `protocol.ts`** (#217).
  `protocol.ts` is in both entry graphs, so a constant left there puts the wire name in
  every host page's bundle — and a writer needs nothing else. The session carries only a
  reference to that module's function, and the type the field is declared with is erased.
  `Widget.standalone.test.ts` scans the widget entry's graph for the literal, and pins the
  session's writer list, which is what stops widget-graph code filling the field itself.
- Never re-attach auth per call — `applyRequestContext` already does it, and the apiKey
  is **late-bound** in the fetch wrapper, not baked into `baseInit`. ⚠ **The locale is the
  exception, and a deliberate one**: a fetcher called by a locale-keyed contract names its own,
  and the interceptor fills in only the requests that name none.
- Use `sdk.find` / `sdk.findByID` for collection reads (typed). Nested `select`,
  `populate`, and `where` serialize via `qs-esm`.
- Use the **`requestJson`** helper over `sdk.request` for custom, non-CRUD
  endpoints (raw `Response` → parsed JSON).
- Call **`validateSDKResponse`** on every SDK read. It guards
  payloadcms/payload#14495 (the SDK can resolve `undefined` on error), so a failure
  still throws to the ErrorBoundary instead of returning silently.
- Set the API key once from the widget's `apiKey` prop (`auth.ts`, wired in
  `Widget.tsx`). Never hardcode a key.

## SahajCloud query rules (enforced — 400 on violation)

- Pass a **`select`** object on every client read. Build it to mirror the zod
  schema the response parses into.
- Pass an explicit **`populate`** whenever `depth > 1`. Read at `depth: 1` and
  populate only the relationships you need, rather than relying on the default
  depth.
- Pass an explicit **`limit`** at or under 2000 and a **`page`** at or under 10000
  (`MAX_CLIENT_LIMIT` / `MAX_CLIENT_PAGE`, sydevs/SahajCloud#890). Over either
  ceiling is a 400, not a truncation — and an **absent** `limit` is not an
  unbounded read either: Payload defaults it to 10, so a read that omits it
  silently returns ten rows. Walk the rest with **`readAllPages`**
  (`src/config/api/paginate.ts`), which is the only page loop in this repo.
  Never send `pagination: false` or `limit: 0`: a client gets no unbounded read
  (SahajCloud#887's answer), and sydevs/SahajCloud#889 refuses the shape outright.
  Every walked read also needs a sort whose last key is **unique** — `id`. A
  `LIMIT`/`OFFSET` walk over a non-unique key has no total order, so Postgres may
  place ties differently per page and the walk repeats and drops rows.

  **`src/config/api/reads.inventory.test.ts` asserts all four of those at every call
  site**, by parsing `src/**` through the `typescript` API: an `sdk.find` that sends no
  `limit` or `page`, sends `pagination`, `limit: 0` or a _fixed_ `page`, sits outside a
  `readAllPages` callback, or sorts without `walkSort` turns the unit lane red naming the
  file and the line.

## Fetchers: raw reads plus client-derived shaping

SahajCloud exposes only raw collection reads and a few custom endpoints (`GET /api/events/geojson`, the live-preview populate POST-as-GET). It does **not** provide `eventCount`, `bounds`, region geometry, `path`, `distance`,
or HTML descriptions — the client derives all of these:

- **`getGeojson`** → `/events/geojson`, the single source of map points, counts, and
  geometry. Each feature's `properties` is a `FeedEvent` (internal field names).
  It walks pages, so it parses each page's rows through **`GeoFeatureSchema`** and
  builds the one `Geojson` container itself. `GeojsonSchema` still defines that
  container's type and is deliberately no longer `.parse`d anywhere: re-parsing the
  merged collection would run the app's largest zod pass twice. ⚠ Read the pagination
  members off the RAW response, before any parse — every schema here is a plain
  `z.object` and strips them, so a loop reading `totalPages` after parsing fetches
  exactly one page, forever.
- **`getCountries`** (the home list) / **`getRegion`** (one fetcher for every region level)
  → raw `/api/regions` plus the geojson feed. Derive `eventCount` and `bounds` via
  `src/lib/shape` (breadcrumb ancestry) and `src/lib/geo` (`@turf`). Region taxonomy
  is `country / region / city / venue`, routed `city` → area and `venue` → venue
  (`src/lib/shape/path.ts`). ⚠ SahajCloud used to spell the leaf level `center`
  (before its #605) — nothing serves that spelling any more, and
  `RegionLevelSchema` tracks only the current one. The home list's online badge is counted in
  `CountriesView`, off the cached feed. All three count unfiltered: a filtered page
  lists the matching classes instead (`MatchingClasses`).
- **`getEvents`** → the whole matching set from the feed, sorted by
  `@turf/distance`, **uncapped** (like `getCalendarEvents`). Do not reintroduce a
  `.slice()` here: an earlier cap truncated the pool _before_ the client-side sort,
  so the order ranked only the nearest 50 and match #51 was permanently unreachable. Treat paging as a render budget, not a network one — the
  feed fetches once and the results list reveals it a page at a time
  (`revealRows`, `src/lib/shape/reveal.ts`).
- **`getEvent`** → raw `/api/events/:id` (depth 1, region plus images populated), read beside
  the cached region tree, which names the class's state and country (`ancestry`, as every feed
  row carries). A failed tree read leaves the page without them rather than failing it, and a
  writer of the `['event', …]` key passes the tree to `shapeEventDoc` the same way.
  Serialize the Lexical `description` to HTML client-side
  (`src/lib/shape/lexical.ts`) and render it through `sanitizeDescription`
  (`components/organisms/EventDetails/sanitize.ts`). Keep that allowlist a **superset** of what the
  serializer emits — its spec round-trips `lexicalToHtml`'s own output, because a
  tag the sanitizer drops keeps its text and goes missing in silence (#101).
- **`getReportForm`** → `/api/forms/:id`, the authored report-issue form
  (`reportFormQuery`). Fetched once per language by the modal host, never on
  open: the report path is mostly reached FROM a failure, so a read fired at that
  moment would be the second thing to fail.

Parse every fetcher's response through a zod schema from `src/types/` — raw
`*DocSchema` / `FeedEventSchema` / `GeoFeatureSchema` for the wire shape, derived
view-model schemas for what components consume. A walked read parses each page as it
arrives, so one bad row fails inside the page that carried it. Keep a stable `queryKey`
(`['geojson', locale]`, `['client', apiKey]`, `['country', slug]`, …), so a SahajCloud
shape change surfaces as a parse error, never a deep runtime crash.

## Server-provided routes are untrusted until `safePath`

`webPath` comes from the CMS and reaches an `<a href>` — the region cards, the
canonical link, the dead-link recovery rung. Route every one of them through
**`safePath`** (`src/lib/shape/path.ts`), which returns `undefined` for anything
that is not a site-relative path. Fall back to a route the app built itself
(`regionRoute`) — never pass a raw `webPath` to an href.

`safePath` rejects more than it looks like it needs to. Do not "simplify" it —
each case is a real bypass:

- `//evil.com` — protocol-relative.
- `/\evil.com` — a browser normalizes a leading backslash to a slash.
- `/<TAB>/evil.com`, `/<LF>…`, `/<CR>…` — the WHATWG URL parser strips ASCII tab,
  LF, and CR before parsing, so these read as `//evil.com`. A check that only
  looks at the character right after the leading slash passes all of them.

All three are live in every mode since #154 (the widget's hrefs are absolute
host-origin URLs), and in the standalone build a plain click is intercepted by
react-router, but middle-click, ctrl-click, and "copy link address" still hand the
browser the off-origin URL. `src/lib/shape/path.test.ts` pins each case.

### `isSafeHref` is the sink-level gate

**`isSafeHref` (`src/lib/shape/href.ts`) is the last check an href passes before it
reaches a JSX `<a>`.** It requires `safePath`-clean, or one of four allowed
schemes (`https:` / `mailto:` / `tel:` / `webcal:`, case-insensitive). A refusal reports
via `reportInternalError` and degrades to inert content — a `javascript:` string reaching
an anchor would run in the HOST page's realm.

The first three match `SafeUrlSchema` and `validateWebUrl` upstream. ⚠ **`webcal:` matches
neither**: it is an address the widget builds itself, by swapping the scheme on a
`calendarFeedUrl` those guards parsed as `http(s)` (`src/lib/ics.ts`), so this list is the
only thing judging the value it admits.

Only two components render a JSX anchor, and both call it (#114): the
`Link` atom and the `Button` atom's href form. Hrefs reaching them were once
safe by _provenance_ alone — a `SafeUrlSchema`-parsed `event.website`, a directions link the app builds, literal `mailto:` / `tel:`
prefixes — but provenance is not a property the next caller inherits. No live hole
was ever found here — this predicate is defense-in-depth — but the recurrence rate
justifies it: the `Link` atom's guard was lost and restored twice, and #100 found
`//evil.com` passing a `href.startsWith('/')` check that read as correct.
`ALLOWED_SCHEME` has exactly one definition now, and `src/lib/shape/href.test.ts`
pins every case.

`href.test.ts` also holds the set of JSX anchors closed: a new one, or one that stops calling
`isSafeHref`, turns the unit lane red.

⚠ That inventory covers JSX only. **`lexicalToHtml` (`src/lib/shape/lexical.ts`)
is a separate href sink**: it serializes CMS rich text into an HTML _string_
containing `<a href>`, and its safety comes from the DOMPurify pass where that
string renders, not from `isSafeHref`. Do not route a string builder through the
JSX-anchor predicate for this — it is a different sink with a different
mechanism.

Three properties of the `isSafeHref` guard are load-bearing (the first two were
each lost once, and restored):

- Decide on the href **alone**, before reading `external` or `target="_blank"`.
  Those flags say how a link should render, not whether it is safe — sharing one
  expression with the scheme test once let them short-circuit it.
- Call `safePath`, never `href.startsWith('/')`. react-router's
  `ABSOLUTE_URL_REGEX` matches a `//` prefix, so `//evil.com` would render verbatim
  and also lose react-router's click interception.
- Treat a refusal as **not** a failure. Accept a non-string safely and never
  throw — every anchor site sits inside the error fallback, where a throw would
  blank the widget on someone else's page. Report, then render the same content on
  a non-interactive `<span>` — never fall through to a `<button>`, which would
  leave a focusable control that does nothing.

`hasAllowedScheme` ships from the same module and answers a **different**
question — plain `<a>` vs. client-routed, for the `Link` atom's rendering choice.
It is not a substitute for `isSafeHref`: alone, it refuses every internal route in
the app.

Adding a fourth anchor means calling `isSafeHref` — never writing a fresh check
that looks correct for its one call site.

## Mutations (`src/config/api/mutate.ts`)

**Both public intakes are one collection.** `POST /api/user-submissions` takes
registrations, issue reports, mailing-list opt-ins and event proposals, told apart
by `type` (SahajCloud#695, #800). `POST /api/events/:id/register` and `POST
/api/user-messages` are both **deleted upstream** — do not reintroduce either.

Everything a submission carries beyond its own columns rides as
**`submissionData: [{ field, value }]`**, not an object. SahajCloud bounds those
keys _per type_ and answers a 400 naming the offending key, so a new key must
exist in its `src/collections/UserSubmissions/submissionData.ts` first. The
columns a client may write are `type`, `event`, `startingAt`, `senderEmail`,
`form` and the blob; `uuid`, `client`, `status` and `subject` are hook-composed
and refused from a client body.

- **`createRegistration`** → a `registration` row: `{ type, event, startingAt,
senderEmail }` plus `name`, `locale` and the question answers as pairs. The
  event gate is a `beforeValidate` hook, so a full, ended, closed or external
  event is still refused **synchronously**, by the request that tried to register.
  - ⚠ **A 201 means ACCEPTED, not delivered — for this one too.** The confirmation
    email was in-request best-effort; it is a delivery job now. The row and its
    `uuid` are real when the promise resolves; the email is not yet sent.
  - Every free-form value the form puts in the blob — the name and each question
    answer — carries `maxLength={USER_SUBMISSION_VALUE_MAX}`. One over-long value
    400s the whole registration as a `ValidationError`, which carries no code, so the
    registrant would lose everything they typed to the generic panel. Stop the
    viewer at the bound rather than truncating prose they wrote: truncation is for
    the values this code builds, not the ones a person did.
- **`sendReport`** → a `contact` row (SahajCloud#632, #171, #813), the captcha-gated
  intake behind the report-issue form. It **names the authored form** the operator
  set on `sy-atlas-config.reportIssueForm`, and carries that form's own answers as
  pairs under the names the operator gave them. A `contact` row naming no form is
  refused with `form: This field is required.` — a `ValidationError`, which carries
  no code, so it would reach the viewer as the generic failure.
  - Never invent or hard-code a form id. It comes off the config
    (`src/hooks/use-report-form.ts`), and where the config names none the widget
    offers no report path at all.
  - ⚠ **The `forms` read must never `select` `recipient` or `client`.**
    `recipient` is a relationship to a manager, so a populated read hands a
    person's name and address to every browser on every host page. SahajCloud locks
    the field, `getReportForm`'s `select` asks for neither, and `ReportFormSchema`
    carries neither — three guards, because delivery resolves the recipient
    server-side and the widget never needs it.
  - The authored answers are **not** clamped. They are prose a person wrote, and
    the form bounds them at the control (`reportValuesSchema`). Our own context
    keys are written last, so an operator authoring a field called `locale` cannot
    replace the locale the widget is running in.
  - Send the Turnstile token in the `x-turnstile-token` header — the same header
    `createRegistration` uses, since the write-guard plugin sits above every
    collection and cannot know one body shape from another.
  - Clamp each context value to `USER_SUBMISSION_VALUE_MAX`. An over-long value
    400s the whole report. The message is bounded at the control instead, since it is
    prose a person wrote.
  - ⚠ **A 201 means ACCEPTED, not delivered.** This narrows what the old endpoint
    promised (it sent the email inline and answered 502 rather than a false 200).
    Delivery is now a background job — a failed send reaches SahajCloud admins as
    a `failed` row and never reaches the sender. Derive the thank-you screen only
    from the resolved promise (#103), and word its copy as receipt, not arrival.
  - ⚠ Read a refusal's code from **`errors[].data.code`**, not `errors[].code`.
    Payload's own `formatErrors` nests the `APIError` payload under `data`, and
    every route the widget writes to is collection-backed now. `asRefusal` still
    reads **both** positions: the flat shape is what the hand-written register
    endpoint built before it was deleted, and dropping either one would silently
    stop recognizing a whole class of refusal, each falling through to a generic
    "try again."
- **`reportEmbed`** → `POST /api/clients/report` (SahajCloud#633, #153) — what the
  widget observed about the host page it mounted on. Send it once per page from
  `lib/embed-announce.ts`, never from a component and never through React Query:
  it renders nothing, caches nothing, and a retry would replay a write the server
  already collapses.
  - **Reporting on every page load stays** (#160). The cadence is cheap at the
    server in three independent ways, each checkable in SahajCloud: `clients` is
    excluded from the usage plugin, so nothing meters the route (SahajCloud's
    `src/collections/Clients/endpoints/report.ts`, above `embedMergeSql`);
    `req.user` is the full client doc, so a repeat reads `embedMetadata` off it and
    answers `updated: false` with no query and no write (same file, the no-op
    path); and an unchanged report collapses within 6 h, per SahajCloud's
    `EMBED_REPORT_REFRESH_MS` (`src/lib/clients/embedMetadata.ts`). Revisit only
    if Railway CPU spent on `POST /api/clients/report` becomes noticeable.
  - Keep its response schema at `{ ok: true }` only. The endpoint also returns
    `mounts`, the number it now holds for this service, and `updated: false` when
    it suppressed an unchanged report, and nothing reads either — pinning them
    would turn a harmless CMS rename into a false "could not record this embed"
    warning on every host's console.
  - Declare its request type, `EmbedReportBody`, here rather than in the loader. A
    payload is the observation joined to the thing it describes, and that join
    belongs at the transport, not scattered across two overlapping domain types.
  - ⚠ An app's map (SahajCloud#1435) reports through this too: locally, SahajCloud's
    `SAHAJATLAS_URL` must name this dev server, or the app's key is refused.

⚠ In all three mutations, run the response's `.parse()` **outside** the request's
`try`. A parse failure caught inside the `try` reaches `asRefusal`, which re-casts
anything refusal-shaped and loses the real cause. zod 3's `ZodError.errors` was
`RefusalBodySchema`'s shape exactly, so every schema drift came out as a server
refusal carrying a zod issue code; zod 4 renamed that field `issues`, which closed
the collision by luck rather than by design. Keep the parse outside regardless —
the placement is what makes the refusal path unable to see a parse failure at all.

**A form's mutation neither retries nor waits for the network, and the client says so once.**
`query-client.ts`'s `mutations` default sets `retry: 0` and `networkMode: 'always'`. Both writes
are unsafe to repeat, and React Query's default `'online'` pauses a submit fired offline: no
request, no `onError`, then a send by itself on the `online` event. Set neither per form, so a
third mutation inherits both. Each form's `*.submit.test.tsx` drives an offline submit through
the shared client.

## Consuming data — TanStack Query only

- Fetch via `useQuery` / `useSuspenseQuery`. Never call the SDK fetcher directly
  in an effect.
- Include locale in the query key wherever the endpoint keys off it, so a language
  switch refetches.
- ⚠ **A locale-keyed contract HANDS its fetcher that locale; it never leaves it to
  `applyRequestContext`.** The interceptor sends the language i18next has resolved by the time the
  request leaves, which is not necessarily the one the key was built from — `AppShell`'s boot
  switches language once by design — so an entry could answer under one language with a read made
  in another (#694). **A key may omit the locale only when nothing in its response is localized.**
  The client record is the one exception: its home region's `name` is in the boot language, and is
  read only when the region tree is missing. `reads.inventory.test.ts` refuses a fetcher that reads
  the active language.

## Caching, revalidation, and prefetch (`src/config/query-client.ts`, #97)

- **Read the hierarchy loaders as stale-while-revalidate**, not blocking.
  `loadRegions` / `loadGeojson` (`fetch.ts`) call
  `ensureQueryData({ …, revalidateIfStale: true })`: a cold cache awaits and
  throws to the ErrorBoundary, a warm cache returns immediately and revalidates in
  the background. Do not switch these to `fetchQuery` — it blocks on the stale
  refetch.
- **Memoize the region index per feed load.** `indexedFeed(regions, geojson)`
  derives the region index and per-feature ancestry once per cached feed
  reference. `getCountries`, `getRegion`, `getEvents` and `getCalendarEvents` all reuse it
  instead of rebuilding it per navigation. A background revalidation swaps the reference and the memo
  recomputes on the next read.
- **Warm the bootstrap caches in parallel with the client bootstrap.**
  `api.warmCaches(locale)` (fired from `App`'s mount effect) kicks the feed and
  region-tree reads alongside the suspended `clients/me` read, breaking
  the waterfall. It also prefetches `countriesQuery(locale)`, which
  derives from those two in the locale of its key, not the one showing, so it warms before
  i18next has moved: cold, the root drawer suspends right after the app
  boundary reveals, and React 19 holds every fallback it shows for at least
  300 ms. ⚠ **The locale is required, and `App` is the only caller.** The UI locale is
  not resolved at mount, so `App` passes the one the boot will resolve to (`bootLocale`)
  and the request names it. A second caller defaulting to `activeLocale()` would fill a
  different key, which is a whole second feed fetched for nothing.
- **Prefetch event details.** Warm `['event', id, locale]` on hover/focus
  (`useHoverPrefetch`) and a region's first few cards on idle
  (`usePrefetchEvents`), so opening an event is a cache hit. Build the key through
  the `eventQuery(id, locale)` factory so the prefetch and the view's suspense
  read cannot drift. `eventsQuery(latitude, longitude, filters, locale)` carries
  the same contract for the distance-ranked results list.
- **Query factories live in `src/config/api/index.ts`.** That module imports
  `fetch.ts`, so a factory `fetch.ts` itself consumes — spread by a loader or read by a
  warm-up there — has to be declared beside its fetcher, or the import closes a cycle.
  A factory nothing in
  `fetch.ts` calls has no such excuse. Declare it in `index.ts` with the rest,
  so every contract stays in one place.
- **A wholesale cache has one contract, and every reader spreads it.**
  The factory holds the key, the fetcher, `staleTime` and `gcTime`, and a reader adds
  only what is its own. The loader's `retry: false` is the one deliberate per-fetch
  option: a loader runs inside a query that already retries. ⚠ `gcTime` sits in the
  contract because React Query keeps the longest one any writer of a key has stated,
  so a reader that omits it leaves the retention to whoever built the entry first.
  `reads.inventory.test.ts` names the wholesale keys and fails on one written out
  anywhere but its contract.
- **Read a cache-only key through its own factory.** `geojsonQuery(locale)` is
  shared by the loader that fetches the feed and by the drawer's loading/error
  chrome, which reads it with `enabled: false` to name the event whose view
  cannot render. A read under a divergent key does not error — it silently
  misses, and the title just stops appearing while every gate stays green.
  ⚠ The feed carries `title` and the address text in the request's locale, and the region tree
  carries each region's `name` in it (sydevs/SahajCloud#1455), so both keys carry the locale and a
  language switch refetches each whole. **Every screen that OBSERVES one reads its hook** —
  `useFeed` (`src/hooks/use-feed.ts`) or `useRegions` (`src/hooks/use-regions.ts`) — which holds
  that pairing once; only an imperative reader takes the factory, since `getQueryData` observes
  nothing, and so does a suspending read, since `useSuspenseQuery` takes neither `enabled` nor
  `placeholderData`. Each contract's `keepPreviousData` is what survives the switch — `fetch.ts`
  says why. ⚠ **Two hooks, not one generic `useLocalized(factory)`:** the hook's name is the
  gate, where a generic wrapper reads the same as the divergent `useQuery(geojsonQuery(ownLocale))`
  it exists to prevent. ⚠ A region reference embedded in another cache carries no `webUrl` at all
  (`RegionRefSchema`), which is what stops a locale-free cache holding one.

Pressure knobs, tuned for an embed on pages we do not own, at whatever traffic
those pages carry:

- **Bound retries and skip them for a verdict, not a moment.** `shouldRetryQuery`
  allows one retry, never for a 4xx except 408/425, and never for the app's own
  `not-found` / `config` kinds. `retryDelayFor` caps and jitters the backoff, so a
  recovering API is not met with every client's second attempt in the same
  millisecond. Keep this list in sync with `ERROR_POLICY`'s `retry` column.
- **Never override `retry` (or any option) per-fetch on a shared key.**
  `prefetchQuery` writes the option onto the shared `Query` object, and
  `useSuspenseQuery` later calls `query.fetch()` with no arguments — inheriting
  whatever the last writer left. A `retry: false` meant for a speculative warm
  once disabled retries for EventView's own read of the same card.
- **Gate hover prefetch, never leave it free.** `useHoverPrefetch` runs every warm
  through one module-scope `createPrefetchIntent`: a 150ms dwell (so sweeping a
  list fires nothing) and a shared cap of 2 in flight (so patient hovering cannot
  become the same storm slowly). It also skips entirely while `navigator` reports
  offline, since `networkMode: 'online'` would pause the fetch and hold a slot
  forever. Leave the idle warm-up (`usePrefetchEvents`) ungated — it is already
  bounded, and it is the touch-device path.

## Errors

- Let network and parse failures bubble to the `react-error-boundary`
  `<ErrorBoundary>` in `App.tsx` (`ErrorFallback`). Suspense queries show
  a `Skeleton`, or a centred `Spinner` while the interface's own code arrives. Never swallow an error in a fetcher.
- Expect `sdk.request` to throw a `PayloadSDKError` on a non-2xx, and
  `validateSDKResponse` to throw on an undefined/null SDK result
  (payloadcms/payload#14495) — both a failed request and a silent-undefined must
  reach the boundary, preserving the old axios-era contract.
- **Throw `atlasError(kind, message)`, never `new Error(...)`**
  (`src/lib/report.ts`). Every failure a boundary renders classifies into one of
  five kinds (`offline | server | not-found | config | unknown`), and that kind
  decides both the localized sentence and which of the three buttons the fallback
  offers. Guess a kind only for a foreign failure (an HTTP `status`, a network
  `TypeError`, `navigator.onLine`) — ours carry the kind as a field. Keep a zod
  parse failure out of the kind list: it used to have its own `contract` kind,
  which only withheld the retry and made a developer string load-bearing — reword
  the message and the failure silently downgraded, with every gate still green.
  The message stays free-form and never reaches the screen, only the report
  (#89).
- **Treat a 0-event region as data, not an error.** `getRegion` resolves it
  (`eventCount: 0`, `bounds` / `center` null), and `RegionView` renders
  `EmptyEventList`. Do not throw here — a retry would fail identically, and an
  empty region is not a wrong turn. `getCountries` still hides 0-event countries
  from the home list, so a viewer reaches one only by a direct link or a region
  whose events have all ended.
