# Embedding Sahaj Atlas

**Copy one of [the two embed codes](#the-two-embed-codes) below and you are done.** Everything
after them is optional: parameters, sizing, the Content-Security-Policy contract, what the widget
touches on your page, what leaves your visitor's browser, and what to check when something looks
wrong.

**Setting the atlas up on your own site? Start from the Install tab, not from here.** Open your
client record in the Atlas admin (`https://cloud.sydevelopers.com/admin`, then **Install**) and it
walks you through WordPress, Wix, a custom site or an iframe step by step, with your key and your
page's address already in every snippet, and checks the finished install for you. This page is the
reference behind it, for when you want to know why.

This is the host-facing reference. [`AGENTS.md`](../AGENTS.md) is the developer guide.
[`CHANGELOG.md`](../CHANGELOG.md) records what changes under an embed that updates itself.

## The two embed codes

**There are exactly two ways to embed the atlas, and both are one copy-paste.** Pick by whether
your platform lets you add a `<script>` tag to a page's body.

### 1. Script — the primary embed

```html
<script type="module" src="https://sahajatlas.com/auto.js?key=YOUR_KEY"></script>
```

That is the whole snippet. Put it in the body where the widget should appear — it renders
inline, as part of your page: a heading, the classes, and a map beside them, as tall as what it
shows. "Expand map" opens the full map over your page, below your header. Nothing to size: see
[Sizing the element](#sizing-the-element).

**For the classes alone, with no map**, add `map=false`:

```html
<script type="module" src="https://sahajatlas.com/auto.js?key=YOUR_KEY&map=false"></script>
```

### 2. Iframe — when you cannot add a script

```html
<iframe
  src="https://sahajatlas.com/?key=YOUR_KEY&map=false"
  title="Find a meditation class near you"
  width="100%"
  height="640"
  loading="lazy"
  allow="geolocation; clipboard-write; web-share"
  style="border: 0"
></iframe>
```

Use this on platforms that strip `<script>` from saved content — most WordPress roles below
Administrator, and some page builders. It is a complete embed: everything below is optional.

### Which one, and what you give up

|                                                                          | Script            | Iframe          |
| ------------------------------------------------------------------------ | ----------------- | --------------- |
| Works where `<script>` is stripped                                       | no                | **yes**         |
| The route appears in **your** page's URL, and is shareable and indexable | **yes**           | no              |
| Grows to fit, and opens the full map over your page                      | **yes**, in place | opens a new tab |
| Costs before a visitor scrolls to it                                     | ~3 KiB            | the whole page  |

**Prefer the script.** The iframe cannot put the widget's route on your URL, which is the whole
mechanism by which each city and event becomes a page search engines can index on your domain.

### Both snippets, spelled out

Everything either snippet needs is in it. Specifically:

- **`key` is the only required setting** and is the same for both. Ask the Sahaj Atlas
  maintainers for one. It is **public and published** — it ships in your page's HTML, it is
  scoped to read-only atlas data, and it is not a secret.
- **Every other setting rides on that URL's query string** — see [Parameters](#parameters).
  There is no element to add and no attribute to misspell.
- **`allow=` on the iframe is not optional decoration.** Three browser features are denied to a
  cross-origin frame by default and each fails _silently_ — see
  [Permissions Policy](#permissions-policy).
- **`title` on the iframe is required for accessibility.** Without one it is announced as an
  unlabelled frame. Write it for your visitors, in your language.
- **Do not sandbox the iframe.** If your platform insists, add `allow-popups` and
  `allow-downloads` — see [Embedding in an iframe](#embedding-in-an-iframe). ⚠ No flag covers the
  calendar menu's Apple Calendar row: a sandbox may refuse the `webcal:` protocol handler it
  opens.

Two rules for the script tag specifically:

- **Put it in the body, where the widget should appear.** The element is inserted immediately
  before the script tag. A snippet in `<head>` has nowhere to render and says so in the console.
  `async` and `defer` are fine there — the loader waits for your page to finish parsing before it
  looks for its own tag — and neither rescues a snippet left in `<head>`.
- **Keep `type="module"`.** `auto.js` also runs without it — that is how Wix loads it — but a
  plain `<script>` in the body holds up the rest of your page while it downloads, and a module
  never does. Keep script optimizers from combining or inlining `auto.js` into another file: the
  loader finds its settings by that filename — see [Troubleshooting](#troubleshooting).

`auto.js` starts a ~3 KiB loader, not the widget. The loader works out what your page supports,
then fetches the widget itself only when the embed is about to come into view — so an embed
further down your page costs your visitors almost nothing until they scroll to it.

### On Wix, the script embed is a Custom Element

Wix gives you nowhere to paste a `<script>` tag, so the same loader arrives declared instead of
written. Add a **Custom Element** and give it two values:

| Field          | Value                                         |
| -------------- | --------------------------------------------- |
| **Server URL** | `https://sahajatlas.com/auto.js?key=YOUR_KEY` |
| **Tag name**   | `sahaj-atlas`                                 |

It is **Add Elements (+) → Embed Code → Custom element** in the Wix Editor, and **Add Elements
(+) → Embed & Social → Custom Element** in Wix Studio. Give it the page's full width. The widget
grows to fit where Wix lets it, and scrolls inside the element where it does not —
[Sizing the element](#sizing-the-element) has the rules. The map appears
on your published site, not in the editor.

⚠ **Not Embed HTML, and not an HTML iframe element.** Wix serves both from a sandboxed frame on an
origin of its own, so those two get you the iframe embed's trade-offs
([Which one, and what you give up](#which-one-and-what-you-give-up)) on the one platform where a
Custom Element gets you the script's.

**Wix wants two things before a Custom Element works at all:** a Premium plan and your own
connected domain. Until the site has both, use
[the iframe](#2-iframe--when-you-cannot-add-a-script).

**Search engines need one more step on Wix, and it is not a parameter.** Nothing of the atlas is
in the HTML a crawler reads until a Velo router serves the route, so the Install tab generates
that router — `backend/routers.js` and the router page's own code — filled in for your site. Add
no `routing=path` here: the router owns the addresses.

### If your page replaces the element

Some platforms re-render a page rather than navigating it — Wix's router does this on Back and
Forward — so `<sahaj-atlas>` is destroyed and a new element takes its place. (A page builder
relocating the element is the gentler case: the same element comes back, and that already kept
its data.)

⚠ **Remove the old element before you insert the new one.** `replaceWith` does, and so does a
framework re-render. Insert first and the page is left with no map at all: only one
`<sahaj-atlas>` may run, so the arriving element is turned away while the old one is still in the
document, and nothing asks it again once the old one leaves.

**The widget carries its state across either way, as long as the new element has the same `key`
and arrives within a second.** It opens at the route your page's URL now names, from the classes
and regions it has already read, so a Back press asks nothing new of the network. A replacement
under a **different** key drops everything read under the first one instead, which it must: that
data belongs to the key it was read under. An element gone for longer than a second is treated as
gone.

What a replacement costs is small and visual. React mounts fresh in the new element, so a list the
visitor had scrolled down starts at the top again. Their open panels, their place in the widget's
own Back history and a half-filled registration all come back — the first two because your page's
address and the browser's own history entry hold them, the third because it is held against the
event being registered for.

### What you can add later

Nothing below is needed to get a working embed. Reach for it when you want more:

| You want                                                              | Read                                                                    |
| --------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| A different language, no map, or a specific opening view              | [Parameters](#parameters)                                               |
| The expanded map to start below your header                           | [Sizing the element](#sizing-the-element)                               |
| Your page to send a Content-Security-Policy                           | [Content-Security-Policy](#content-security-policy)                     |
| The locate, copy-link or share buttons to work behind a policy header | [Permissions Policy](#permissions-policy)                               |
| Clean paths instead of `?atlas=`                                      | [The URL](#the-url)                                                     |
| A `<title>` and description that match the route the widget opened at | [Metadata for your page's `<head>`](#metadata-for-your-pages-head)      |
| To know what the widget touches on your page                          | [What the widget does to your page](#what-the-widget-does-to-your-page) |
| To answer a privacy question                                          | [Privacy](#privacy-storage-and-third-party-requests)                    |

## Contents

- [The two embed codes](#the-two-embed-codes)
- [Parameters](#parameters)
- [Sizing the element](#sizing-the-element)
- [Embedding in an iframe](#embedding-in-an-iframe)
- [In a mobile app](#in-a-mobile-app)
- [The URL](#the-url)
- [Metadata for your page's `<head>`](#metadata-for-your-pages-head)
- [Content-Security-Policy](#content-security-policy)
- [Permissions Policy](#permissions-policy)
- [Where to load it from](#where-to-load-it-from)
- [Browser support](#browser-support)
- [What the widget does to your page](#what-the-widget-does-to-your-page)
- [Privacy, storage and third-party requests](#privacy-storage-and-third-party-requests)
- [Updates and caching](#updates-and-caching)
- [Migrating from the old element](#migrating-from-the-old-sahaj-atlas-element)
- [Troubleshooting](#troubleshooting)

## Parameters

Eleven parameters exist on the script URL, all optional except `key`. Percent-encode reserved
characters as usual (`home=%2Fgb%2Flondon` and `home=/gb/london` are equivalent).

| Parameter    | Default                       | What it does                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ------------ | ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `key`        | —                             | **Required.** Your published SahajCloud client key. An invalid key shows the widget's configuration-error message in place of the classes, under its heading and beside the map — and the loader logs an error naming the problem.                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `locale`     | **your page's `<html lang>`** | Ask for a UI language, e.g. `fr`, or **list several**, e.g. `en,fr,de`: the atlas then speaks only those, opens in your page's `<html lang>` where it is listed (else the first listed), and shows a language button while two or more of them are ones we publish ([below](#listing-several-languages)). A language we do not offer is skipped, and English is the floor — the set is managed in SahajCloud. Without it: **`?locale=` on the page URL** → **your page's `<html lang>`** → the browser's language → English. With it, a page `?locale=` counts only where it names a listed language.                                                                                                           |
| `theme`      | `auto`                        | `light` or `dark` forces the colour scheme, in any case (`theme=Light` works). `auto`, or anything else, matches your page: the atlas reads the colour painted behind `<sahaj-atlas>` and takes the nearer of its light and dark themes, reading it again when your site restyles an element the atlas sits in. Where there is no one colour to read — an image or a gradient behind it, or a colour written in a form the atlas does not parse (it reads the `rgb()` forms a browser computes almost every colour to, plus `oklch()` and `lab()`) — and in an iframe, it follows the visitor's operating-system setting, live. There is no picker in the atlas, so this is the only override.                  |
| `map`        | `true`                        | `map=false` renders the atlas as lists and event pages with **no atlas map at all**. No map, no map token, and none of the Mapbox storage below — until a visitor opens the add-a-class or correction panel, which is the one exception and only on their own action: its address search reaches `api.mapbox.com`, and a picked address is shown on a small map carrying the pin they place on the venue. So a `map=false` host that wants visitors to add or correct a class needs the map's own directives too (`img-src data:` and `api.mapbox.com`, `worker-src blob:`, `connect-src api.mapbox.com` and `events.mapbox.com`). One column, with no atlas map to expand (see [Sizing](#sizing-the-element)). |
| `routing`    | `query`                       | Where the widget's route lives. `path` also needs `base`, and your server to serve one page for everything under it ([below](#routingpath--clean-paths-and-what-your-server-has-to-do)).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `base`       | —                             | With `routing=path`, **the path of the page the widget is on**, e.g. `/classes` or `/fr/map`; the route follows it in the address. `/` (or `base=` naming your site's root) puts the route straight after your domain. A trailing slash is ignored; a value that is not a plain path — with `?`, `#`, `..` or an empty segment — is refused, and the widget uses query routing and says so in the console. Ignored in query mode.                                                                                                                                                                                                                                                                               |
| `home`       | —                             | The embed's **home view**: the route your page's own address shows, e.g. `/gb/london`. Must be site-relative. Fixed for the embed: it never depends on the page the visitor is on. `atlas` is its deprecated alias (below).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `atlas`      | —                             | **Deprecated: use `home`.** The old name of `home`, still read, with one console warning. When both are present, `home` wins.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `intro`      | `false`                       | `intro=true` shows one line under the atlas's page heading: "Search by location or use filters to find a meditation centre near you.", in the atlas's language. Off unless asked for, the reverse of `map`: only `true` and `1` switch it on.                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `collapse`   | `false`                       | `collapse=true` starts a long list of places or classes short: half the screen's height where the map sits above it, 80% beside the map, with a "Show more" button for the rest. One press opens every list for the rest of the visit. A list only a little longer shows whole, and so does every list where you hold the element at a height of your own. Search results are the exception: that list reveals its next page as a visitor scrolls to its foot, so `collapse` does not bound it. Off unless asked for: only `true` and `1` switch it on.                                                                                                                                                         |
| `alternates` | —                             | This page's address in your other languages, as `<hreflang>\|<url>` pairs, so we can check each before anyone opens it ([below](#naming-your-pages-in-other-languages)). Only needed where your page prints no `hreflang` links of its own.                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |

**`gestures` and `filters` are no longer read.** The inline map is a still picture that a tap
opens, so there is no gesture left to share with your page, and the filter questions are always
the buttons above the map; a leftover `gestures=cooperative` or `filters=panel` is ignored.

**`map` follows one spelling rule: only the exact values `false` and `0` switch it off.**
Anything else — absent, empty, `true`, `no`, `FALSE` — leaves it **on**, so a typo can never
silently disable it. It also means `map=no` does not do what it looks like.

### `home`, and how the route is chosen

**`home` is the embed's home view, and your page's own address shows it.** The home view is your
`home` parameter, else the home region on your client record, else the world list. It is fixed
for the embed: the page address says where the visitor is, never what the home view is. With
neither a `home` nor a home region, the home view is the world list, which is the root `/`.

```
your-page                       →   shows the home view
your-page?atlas=/nl/amsterdam   →   shows /nl/amsterdam, wherever your home view is
```

The same mapping holds in every embed kind: a script embed in either routing mode, a framed page,
and the standalone page.

- **The home view is the bare address.** The widget writes nothing to the address to open on it,
  and adds no history entry. A page that opens on Dutch classes stays at the address you linked
  to (`your-page`, or `/classes` under `routing=path`).
- **If the home view is not the world list, the world list is `world`:** `your-page?atlas=/world`,
  or `/classes/world` under `routing=path`. Every link the widget draws to the world list uses it.
  When the home view is the world list, the world list is the bare address, and `world` reads as
  that. `world` is reserved, so no place can take that name.
- **A spelled-out home view folds to the bare address.** An old address that spells the home view
  out opens the same view and is replaced by your page's own address: with a home view of `/nl`,
  `?atlas=/nl` and `/classes/nl` both become the bare page, with no history entry added. So does
  `/world` when the home view is the world list. A site that redirects the old spelling itself can
  keep doing so. Nothing redirects at load.
- **Where the home region has to come from the client record**, which arrives a moment after the
  widget starts, the swap to it happens in place, before anything is drawn, and writes nothing.

⚠ **`atlas` on the script URL is deprecated.** It was the old name of `home`: it still works, and
the loader logs one console warning that names the replacement. Rename it to `home`. A page that
carries both gets `home`.

⚠ **Never pass `home` the route your page already shows.** `home` is one value for the whole
embed, so a host with one page per route (`/classes/gb/london`, with `home=/gb/london`) sets it
wrong on every page but one. Leave `home` off there and let the address name the route: under
`routing=path` the address `/classes/gb/london` is a visitor's own view of `/gb/london`. If the
embed has a home view that is not the world list, that address also becomes the bare page when it
spells the home view out.

### The widget follows your page's language

**You usually do not need the `locale` parameter.** The widget reads your page's `<html lang>`
and matches it, so a Dutch page gets a Dutch atlas whatever the visitor's browser prefers —
almost always right, since the widget is part of your content rather than a separate app. Reach
for `locale` only when your page's declared language is wrong, missing, or deliberately different
from the atlas you want shown.

**This used to be a setting on your client record, and no longer is, on purpose.** A record-level
language applies to every page you embed on and then must stay in step with a site that may not
be monolingual. `<html lang>` already says it per page, and your CMS already sets it.

**A country is named in that language wherever it appears** — a place page's heading, the
calendar's title, the country
list, and the recovery offer on a dead link. Every other place is named by the name its own CMS
record carries, in whatever language that was written in.

**Where the widget is working from a link's own region slug** — the calendar's title, the
Back button and the recovery offer —
a place it cannot name reads as its ISO code ("GB") for a country it has not loaded yet, and
otherwise as its slug made readable ("Nova Lima"). A place page's heading and the country list
are named from the record instead, so a region your CMS leaves unnamed is titled by its raw slug
on those two.

**Page translators leave the widget alone.** Its subtree carries `translate="no"`, so Google
Translate, GTranslate and the browser's own page translation skip it rather than rewriting text
the widget is still managing — which used to crash it onto its error screen. A visitor who
translates your page keeps the atlas in the language it resolved. A plugin that translates in the
browser and ignores the attribute (check Weglot's
JavaScript integration) needs `sahaj-atlas` on its list of excluded elements.

**Grammarly leaves the widget's multi-line text boxes alone** — the registration form's question
box, the report form and the add-a-class notes. Each carries Grammarly's opt-out attributes,
because its overlays, which the widget cannot style, broke a text box's layout as a visitor typed.
Single-line fields are untouched. A visitor who uses Grammarly gets no suggestions in those boxes.

#### Listing several languages

**`locale=en,fr,de` hands the visitor a choice.** The atlas opens in the first of these that
applies: a `?locale=` on your page's URL naming a listed language, your page's `<html lang>` if it
is listed, the first listed. A button with a globe and the language's code ("FR") then ends the
filter row above the map — after the filter buttons on a computer, at the row's far end from
Filters on a phone — and sits in the top-right corner of the open map, beside "Close map", or in
the calendar's own row where the calendar covers the map. An atlas with no map shows it as a globe
in the list's header, beside Filters. Its menu names each language in itself ("Deutsch").

- **Only languages we publish are offered**, in your order. A listed one we do not publish yet is
  skipped; the button shows only while two or more are left.
- **A visitor's pick lasts the page load.** Nothing is written to your URL or stored, so a reload or
  a shared link opens in the language your page would anyway.
- **Search engines see the language the page opens in**, as before. Our own checks of your page
  compare against the first language you list; until the matching server change is live a list
  reads there as one code, which can flag a page we serve correctly.
- **One language is a list of one**: `locale=fr` behaves as it always has, with no button.

#### `?locale=` on your page's URL

**A visitor's say is their browser's language, below your page's** — or the language button, where
your `locale` lists several. A link can still name one: **`?locale=<code>`** on your page's
address opens the atlas in that language, ahead of your `<html lang>`. Where the script carries a
`locale`, it counts only if it names a listed language, so a page pinned to `locale=fr` stays
French under `?locale=de`, and one listing `locale=fr,de` opens in German. The widget reads
this parameter and never writes it; `atlas` is the only parameter it writes to your URL. (It also
_reads and removes_ `feedback` — see [below](#feedback-on-a-page-the-atlas-links-to).) Nothing is
stored on your origin for language (see [Privacy](#privacy-storage-and-third-party-requests)).

An unrecognised `?locale=` is ignored rather than honoured — it falls through the precedence
chain instead of forcing English. **Case does not matter**: `?locale=PT-br` and `?locale=pt-BR`
both resolve, so a tag that has been through a CMS or a browser's own normalisation still counts.

#### `?feedback=` on a page the atlas links to

People who register for a class get a follow-up email asking whether it took place. Both answers
are recorded by SahajCloud and redirect the reader **to your site**, at the canonical URL for
that class or its region, carrying one extra parameter:

```
https://your-site.org/classes/gb/london/1204?feedback=confirmed
https://your-site.org/classes/gb/london?feedback=denied
```

The widget reads it, shows a short dismissible acknowledgement, then **removes it from the
address with `history.replaceState`** — so it does not linger in a copied link or reappear on
every reload.

- **You do not have to add the parameter to anything.** It arrives on links the CMS already
  sends. Your page just has to be reachable at its canonical URL, which it already is.
- **Your own query parameters are untouched**, including their exact encoding. Only the one pair
  is removed, byte for byte.
- **It is never treated as a page of its own.** The canonical URL the widget emits is the CMS's
  clean one, with no `feedback` on it, so the two answers cannot be indexed as duplicates.

A `feedback` value the widget does not recognise is ignored and left alone (it is presumably
yours), with no banner shown.

### What you configure in the CMS instead

Some things are **not** parameters, on purpose:

| Setting                     | Where it lives                                                                                      |
| --------------------------- | --------------------------------------------------------------------------------------------------- |
| Display name, brand colours | your client record                                                                                  |
| The domains you embed on    | your client record — the API refuses reads from anywhere else, and the captcha renders nowhere else |

**Your display name is the organizer in an event's structured data.** It is the public name on
your client record — not the internal one — and the widget names it as the `organizer` of every
event it describes to a search engine. Leave it empty and the event carries no organizer, which is
better structured data than somebody else's name.

**Your brand colours reach the map, not only the panels.** The event pins and the cluster bubbles
are drawn from the **first** of your record's three brand colours, and the pin of whichever event
is selected from the **third** — the same two your buttons and headings already use. A bubble is
one shade deeper than a pin, and its number is black or white, whichever reads better on it. Your
second colour does not reach the map. **The map paints the light-mode shades, on the dark page
too**: the basemap is mid-toned either way, so after dark the pins keep the shade the panels
around them used in daylight. A colour you leave unset, or set to `#000000` — the old
"unconfigured" value — keeps the widget's own green or coral, map included.
Nothing new is requested from the network, so your CSP and your Permissions Policy are unchanged.

**A colour you choose is never refused, and never overwritten — but it may be adjusted where it
would be unreadable.** A colour that would leave panel text, a chip or the selected class too
faint is moved until it can be read, keeping its hue: its lightness shifts, and its saturation is
held between 40% and 60%, so a muted or near-white choice still reads as the colour you picked
rather than as a grey. A grey or a white you pick stays neutral — there is no hue to show. The
selected pin's colour is also pushed away from the pin colour when the two you chose
are too close to tell apart, which can take it near black or near white. What is stored on your
record never changes — only what the widget paints does. Separately, a cluster bubble's edge is
its own translucent ring and a pin's edge is a thin black line on the light map and a white one on
the dark map, so nothing about your colour depends on what the map is showing underneath it.

Identity is the same on every page you embed on, so making it per-embed only risks two of your
pages disagreeing about what the product is called. The routing prefix is the opposite case, and
so it is a script parameter, `base`: only your page knows where its own path ends, and one site
can carry the widget on several pages — one per language, say — each with its own. SahajCloud
learns each page's `base` from the widget itself (the [readiness marker](#the-readiness-marker)),
so the canonical URLs it composes for that page restore the view.

### `routing=path` — clean paths, and what your server has to do

By default the widget's route is a parameter on your page's own URL:
`https://your-site.org/classes?atlas=/gb/london`. With `routing=path` it becomes part of the path
instead — `https://your-site.org/classes/gb/london` — the shape a search engine and a reader both
prefer.

**It asks two things of you, and the widget refuses rather than half-works if either is wrong.**

1. **Your server must serve the same page for everything under the prefix.** The widget navigates
   with the History API, so an in-page click never hits your server — but a reload, bookmark, or
   shared link does, and `/classes/gb/london` has to return the page your embed is on. On most
   platforms that is a wildcard route or catch-all rewrite. On WordPress it needs a rewrite rule,
   which the plugin sets up for you.
2. **`base` on the script URL**, naming the path of the page the widget is on —
   `routing=path&base=/classes`. A page under a language folder names its own:
   `base=/fr/classes`. The route is whatever follows it, so `/classes/gb/london` is the route
   `/gb/london`. Each page you embed on sends its own `base`, and nothing on your client record
   needs to change.

**If the page's address is not under `base`, or `base` is not a plain path, the widget uses query
routing and says so in the console**, naming which. It never silently switches modes — a host whose server config does nothing
should learn that from us, not from their analytics six months later. If your client record
cannot be read at all — SahajCloud down or erroring, rather than your key refused — it does not
fall back: the visitor gets the widget's own error screen, with a "Try again" that re-reads the
record. That is the same screen a query-mode embed shows for the same failure, so neither mode
answers an outage worse than the other. Its copy is translated like the rest of the widget, which
means an outage big enough to take the translations with it leaves this screen in English too. It
carries no "Report an issue" control: the report form mounts below this point, so there is
nothing for it to open yet.

**It does not cost you a round trip.** With `base` on the script the widget knows its prefix
before it reads anything, so path mode routes and draws at once, exactly as query mode does. Your
client record still names your home region, and the widget adopts it in place when it arrives,
in both modes, writing nothing to your address.

⚠ **`routing=path` with no `base` is deprecated, and still works for now.** The widget then reads
the prefix from the canonical embed on your client record, as it did before `base` existed: it
serves only the one page on the one host the record names, it waits for the record before drawing
anything, and it logs a console warning asking you to add `base`. That fallback will be removed;
add `base` to every path-routed script tag.

**Your other query parameters are still safe, and there is still only one of ours.** In path mode
the route's _path_ is the pathname and `?atlas=` carries whatever is left — the searched place
and the filters. The rule is the same in both modes: **we set and read exactly one parameter,
and leave every other one on your URL alone.**

⚠ **Existing `?atlas=` links do not survive the switch.** A URL you have already shared or
indexed — `your-site.org/classes?atlas=/gb/london` — opens your home view (the world list,
with none) once path routing is on, because the route is now read from the path. Plan the change
like any URL migration: old links work right up until you flip it, and not after.

**There are also no privacy opt-outs.** The flows they used to switch off are under
[Privacy](#privacy-storage-and-third-party-requests): analytics is cookieless and aggregate,
crash reports carry no cookies or session replay and reduce your page to origin and path, and the
location lookup is a keyless once-per-session city lookup. If a flow is still a problem for your
privacy notice, talk to the maintainers — the fix is a client-record setting, not something an
editor changes on a script tag.

**One widget per page.** The loader marks the element it takes charge of, so a second copy of the
snippet renders nothing and says so in the console, rather than silently adopting the first
widget's settings. This is a real constraint, not an oversight: two widgets would both write the
same `?atlas=` parameter and fight over it on every navigation.

### What the loader reports back

On each load the widget notes a few things about the page it is on — top-level or framed,
whether the URL can be written, whether a query parameter survives your router — and sends them
to `POST /api/clients/report` once it has actually rendered.

It sends the page's **origin and path only**, as two separate fields. Under `routing=path` the
path is your page's `base`, never the route under it, so every visit to one page reports one page. Your query string and
fragment are never included, the same reason crash reports strip them: they can carry a reset
token or an email address. This is how we learn which of your pages can serve as the canonical
atlas page for your region, instead of asking you and keeping the answer current by hand.

With them it sends three things about the page rather than the visit: the page's own
**language** — your `<html lang>` where your `locale` lists it, else the first language listed, and
never a visitor's `?locale=` or choice in the language button — the **`base`** its path router uses (`null` in query mode), and the script's **`home`**
(`null` where the script names none, or names the world list). SahajCloud groups your pages by
language from these, which is how it can name your French page as the canonical for French
visitors.

It also sends **the pages your site names as this one in another language**
([below](#naming-your-pages-in-other-languages)): for each, its address, reduced the same way, and
its language. A page that names none sends nothing more.

**One query parameter is the exception: `?p=<number>`.** WordPress sites on default permalinks
address every page that way, so discarding it would report every post as the same page, leaving
you unable to nominate one — a post id is not something your visitor typed. Anything else in the
query is still dropped whole, including `?p=123&utm_source=…`, rather than trimmed.

It reports on **every load**, not only when something changed — that is what makes "last seen"
mean anything: an embed that reported once and went quiet is indistinguishable from a removed
one. Repeat reports of an unchanged page collapse server-side into at most one write in any 6 h
window, so this is one small request per page view, and nothing your visitor sees depends on it.

Two things can refuse it, both configuration rather than a fault in your page, and both reported
to the console while the widget carries on working:

| Console message mentions     | What it means                                                                                                                             |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| the origin is not allowed    | your domain is not on the service's allowed-domains list in the CMS. An **empty** list allows every origin, here as on the read endpoints |
| the maximum number of mounts | the service already tracks 50 distinct pages. Pages already known keep reporting                                                          |

#### Naming your pages in other languages

If you publish the atlas in several languages, we can list and check every one of those pages
after the first visit to any of them, instead of waiting for a visitor on each. The widget learns
of them from two places, and guesses at nothing:

1. **Your page's own `<link rel="alternate" hreflang="…" href="…">` rows**, which most SEO and
   translation plugins print already. There is nothing to do. Under `routing=path` they are read
   only on the page at your `base`, since on a deep link they describe that route.
2. **`alternates` on the script URL**, where your page prints no such rows. It is one parameter: a
   space-separated list of `<hreflang>|<url>` pairs, each URL absolute or starting with `/`.
   Percent-encode the whole value once.

As you write it, two pairs — French at `/fr/cours`, Dutch at `https://site.org/nl/lessen`:

```
alternates=fr|/fr/cours nl|https://site.org/nl/lessen
```

As it goes on the script URL:

```
alternates=fr%7C%2Ffr%2Fcours%20nl%7Chttps%3A%2F%2Fsite.org%2Fnl%2Flessen
```

A page named in both is sent once. A row is skipped, and the rest still sent, when its address is
on another site (your `www.` twin counts as yours), when it names the page itself, or when its
language is `x-default` or one the atlas does not offer. At most 20 are sent, the script's first.
A page named this way counts for search engines only once our nightly check has found the atlas on
it.

**A frame changes nothing here.** A script embed inside a frame reads the framed page's own
`<head>` and sends its `alternates`, since that page is the one the report names. Rows on another
site are skipped as above.

Neither your [CSP](#content-security-policy) nor your [Permissions Policy](#permissions-policy)
changes: reading the page needs no permission, and the report goes where it already went.

### The readiness marker

Once the widget has genuinely mounted, it sets one attribute on your page's `<html>` element:

```html
<html
  data-sahaj-atlas-ready='{"v":4,"routing":"path","topLevel":true,"urlWritable":true,"locale":"fr","base":"/fr/classes","home":null,"tooSmall":null}'
></html>
```

It is written **after** the widget renders, never on script load, and removed again if the widget
unmounts. It exists so our CMS can confirm the embed works, from your own page, before treating
it as your region's canonical page — a claim the widget makes about itself is not evidence.
`tooSmall` is the element's box, `{"width":220,"height":640}`, while it is too small to browse in
([Sizing the element](#sizing-the-element)), and `null` while it fits. It appears a moment after
the rest, once the widget has measured its box, and stays absent for as long as your page gives
the element no layout at all — inside a closed tab panel, say. Nothing on your page needs
to read it.

`locale`, `base` and `home` are the same three values the report sends (above). SahajCloud reads
them from the marker, not from the report, before it lists a page in another language as one of
yours: what your page shows is evidence, and what it sent is a claim. Once a page is listed, a newer
report's language moves it, so a change to your `locale` list counts from the next page view
rather than from the next nightly check.

## Sizing the element

**You do not size it. Every embed opens inline, as part of your page, as tall as what it shows.**
With `collapse=true`, a long list starts cut to half the screen's height in one column and 80%
beside the map, with a "Show more" button for the rest, so your visitors can reach what follows
the widget; in an element you hold at a height of your own, the list runs whole. Search results
are not cut — that list reveals its next page as a visitor scrolls to its foot — so a page whose
visitors land on a search grows as they scroll whatever `collapse` says.

**Pad it as you pad your own content.** The widget draws no padding at its sides, so its text
lines up with yours — unless your page gives it none, running it to the window's edge, where it
keeps 16px off the sides, and 24px once it is 728px wide — the same width at which its columns go
side by side (below). It keeps 24px clear of what sits above it, your header included, and 16px
clear of what follows it — a frame gets neither, and nor
does an element you give a height it cannot grow past. It draws no background of its own where
your page is white or a light, muted colour such as a warm grey (black or a dark, muted colour
when the widget is dark): its own shades are adjusted to your background so everything still
stands out. On a stronger colour, or
an image, a gradient or a video behind it, it takes its own white or black background, rounded, with
padding. A background your page paints in a layer of its own behind the widget, as Wix does,
counts as much as one on an element around it. It grows no wider than 1280px, centred in
whatever room your page gives it.

| The widget is…                                             | What a visitor sees                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| ---------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 728px wide or more                                         | A heading, then two columns: the classes on the left, and a square map on the right that stays in view below your header while the visitor scrolls the list. The map takes up to 60% of the width beside a list and 40% beside a class, and never more than fits on one screen below your header and the heading and buttons above it (at most three quarters of the screen's height); the classes or the class take the rest. Beside a class it keeps that width and gives up height, so its Register and actions stay in view under it and your column does not change width as the class arrives. Neither column goes under 352px. A class's Register and actions sit under the map. Above the map, Online, When and Class language buttons filter the classes, beside the Calendar button. |
| Narrower                                                   | A heading, then the place search where the page has one, the Calendar and Filters buttons, a short map strip, and the classes. On a class, Register sticks to the bottom of the screen while the class is in view. Once the map strip scrolls away above a list that runs on for more than a screen, a "Show map" button floats at the bottom of the screen until the end of the list comes into view. It stops where the widget ends and takes its own room at the list's foot, so it never follows your visitor onto the rest of your page; pressing it takes your page back to the widget's top and opens the full map.                                                                                                                                                                     |
| Loaded with `map=false`                                    | A heading and the classes, in one column. No map, and no way to open one.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Under 280px wide, or under 360px tall where it cannot grow | The heading and "Expand map" alone, which opens the map over your page — in a new tab from a frame, or with `map=false`. See below.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |

The width is **the widget's own**, not the browser window's (issue #107): a 320px column on a large
desktop screen gets the narrow layout.

**The heading is your page's `<h1>` only when your page has none of its own.** If it does, the
widget's heading is an `<h2>`, and looks the same, and it is left out on the view you open it on
— your home view, which your own `<h1>` already titles; it shows once a visitor moves
elsewhere. A visitor's own link shows the heading where it lands, since your title does not
describe that view: a route in your page's `?atlas=`, or with `routing=path` an address under your
prefix other than your home view. An `<h1>`
hidden from everyone (`display: none`, `visibility: hidden`, as a site builder's hidden element
is) does not count. One hidden only visually, such as an `sr-only` title, still names your page,
so the widget's heading is an `<h2>` that always shows. A class or a
calendar keeps its heading, since your title does not name it. It reads "Free Meditation Classes" at the top of
the atlas, and "Free Meditation classes in London" once a visitor is in a place — the city, for a
venue or a class, whose own name follows as a smaller heading.

**The view you open the widget on has no Back button**, with or without a heading of your own: it
is the place you chose, and Back would lead out of it, to its country or the world list. Every view
a visitor reaches from there has one, and so does a view a visitor's own link opened. The home view you
set is the one that opens without it. On a phone, a swipe down on the panel there folds it to
its peek, as on the world list.

**The widget overrides your element's height.** It writes `height: auto`, `max-height: none` and
`overflow: visible` onto `<sahaj-atlas>` as inline `!important` styles — `display: block` too, if
your element is `inline` — so a height rule written for the old full-screen and contained maps
gives way, and nothing scrolls inside the widget. Your values come back if the widget is removed.

⚠ **Where your page cannot let it grow, the widget scrolls inside its box instead.** A stretched
flex or grid item takes its track's size whatever its own height says, a site builder may fix its
box from outside, and an app shell with `overflow: hidden` around a full-height `<main>` clips
whatever grows past it. The widget then keeps your element's own height — `height: 100%` of its
parent — and scrolls within it, so nothing is cut off and nothing spills over the content below.

⚠ **Too small to browse in, the widget shows only its heading and "Expand map".** That is under
280px wide anywhere, or under 360px tall where it cannot grow: a box your page clips, or an
`<iframe>`, whose height is yours alone. It writes one console warning naming the size it
measured, and records that size on [the readiness marker](#the-readiness-marker), so the Atlas
admin can tell you too. Give the element more room and the classes come back, with no reload.

⚠ **An ancestor that scrolls on its own takes the map's stickiness away** from your page's scroll:
a sticky element sticks within its nearest scrolling ancestor, so the map scrolls away with the
list. An ancestor whose `overflow` clips without ever scrolling, such as `overflow-x: hidden` on
both `<html>` and `<body>`, no longer does: the widget holds its sticky parts itself there. To hold
a wide element in without that fallback at all, clip with `overflow-x: clip`, which makes no scroll
container, so `position: sticky` keeps working by itself.

### The expanded map

**The inline map does not pan or zoom**, so your page always scrolls past it. A tap or click
anywhere on it does what "Expand map" does, on a phone and a computer alike.

**"Expand map" sits in the map's bottom-left corner and opens the full map, with the panel over it,
covering the screen below your header.** A round "Close map" button (×) in the map's top-right
corner returns the visitor to your page, showing whatever they were last looking at. On a phone it
steps aside while the list is pulled up over the whole map, and a "Show map" button there lowers
the list again. Escape and a
click outside the map — your header included — close it too.

**Say how tall your sticky header is with `--sahaj-atlas-header`.** Set it on `<sahaj-atlas>` or
any ancestor, in pixels, and the expanded map starts there, and the inline map sticks below it:

```html
<style>
  sahaj-atlas {
    --sahaj-atlas-header: 72px;
  }
</style>
```

**Without it, the widget looks for your header itself**: a fixed, sticky or
`<header>`/`role="banner"` bar across the top of the window, or, at the very top of the page, an absolutely positioned one
with a positive `z-index` (a theme that pins its header only once the page scrolls lays it out that
way until then). Until it has found a header, the inline map looks again as the page scrolls, for
one that pins itself later. If it finds none, the expanded map
covers the whole screen. (The WordPress plugin's `--sahaj-atlas-top` is a different value — where
the atlas starts on the page — and the widget does not read it.)

While the map is open it is a **modal dialog**: your page's scroll is locked, and the rest of your
page is marked `aria-hidden`, both undone on close. It starts below your header rather than over
it. It, and every menu and dialog the widget opens, draws in the browser's **top layer**, above
everything else on your page whatever its `z-index` and whatever the embed's ancestors are; on a
screen under 640px wide a dialog fills it. Only a top-layer element of your own opened after the widget loads
— a `<dialog>` opened with `showModal()`, or a popover — draws above them. (A browser without the
Popover API — Chrome and Edge before 114, Safari before 17 — draws them at `z-index: 2147483000` instead.)

**A framed embed cannot grow where it is**, so there "Expand map" opens a page that fits, in a new
tab (see [Embedding in an iframe](#embedding-in-an-iframe)).

⚠ **In a browser without the Popover API, do not put the embed inside an element with
`transform`, `filter` or `contain`.** There those make that element the containing block for
fixed-position content, confining the expanded map to it instead of the page. Not a trap if it
happens (clicking outside and Escape both still close it), but it will look wrong. Every other
browser draws the map in the top layer, which no ancestor confines.

⚠ **An embed that starts hidden loads when it is shown.** Inside a closed tab, an accordion, or
anything else with `display: none` when the page loads, the element has no size yet, so the widget
waits for it to appear before it loads, deep link or not.

⚠ **A full-screen map on a phone wants `viewport-fit=cover` in your viewport meta tag.** The
expanded map keeps its panel and the map's own controls clear of a notch or a camera cut-out,
reading `env(safe-area-inset-*)` to do it. Those values are **zero** unless your page opts in:

```html
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
```

Without it, a phone held sideways letterboxes the page away from the cut-out, which is safe but
narrower. With it, your page runs under the cut-out and the widget stays clear of it — but so must
the rest of your page, so this is your call, not ours.

Touch affordances follow the **device**, not the box: a phone number is a `tel:` link on a
touchscreen and a copyable number everywhere else, however narrow the column, since whether a dial
link reaches a dialer is hardware.

### When the slot is too small

**A short slot grows, so only a very narrow one, or one that cannot grow, is too small** — under
280px wide, or under 360px tall in a clipped box or an `<iframe>`. There the widget shows its
heading and "Expand map" alone, warns once in the console, and records the box on the readiness
marker ([Sizing the element](#sizing-the-element)). A deep link no longer opens a full-screen
overlay on load: it opens inline, on its route, and the map opens only when the visitor asks.

## Embedding in an iframe

**The script above is the primary way to embed the atlas.** An iframe is the supported
alternative for platforms that will not let you add a script tag. (`sahajatlas.com` itself is not
a destination for websites — it exists to host these assets and to be framed. A mobile app is the
one host that opens it directly: see [In a mobile app](#in-a-mobile-app).)

```html
<iframe
  src="https://sahajatlas.com/?key=YOUR_KEY&map=false"
  title="Find a meditation class near you"
  width="100%"
  height="600"
  loading="lazy"
  allow="geolocation; clipboard-write; web-share"
  style="border: 0"
></iframe>
```

Five things about that snippet are load-bearing:

- **`title` is required for accessibility.** An iframe with no title is announced as an
  unlabelled frame. Write it for your visitors, in your language.
- **`allow="geolocation; clipboard-write; web-share"`** — see [Permissions Policy](#permissions-policy).
  Without these the relevant features fail **silently**, the worst way to find out.
- **Do not sandbox the frame.** If you must, include **`allow-popups`** — without it "Expand
  map" cannot open anything, and neither can the Google Calendar, Outlook.com, Office 365
  or Yahoo row of "Add to calendar", and the browser blocks each one silently with nothing in your
  console to say why. ⚠ **No flag covers the Apple Calendar row.** It opens an address the
  operating system handles rather than a page, in the frame rather than a new tab, so
  `allow-popups` has nothing to do with it — and a sandbox is entitled to refuse a protocol
  handler regardless. Include **`allow-downloads`** too, for the
  **last** row and the QR poster's Download: each builds a file in the browser and hands it over as
  a download, which a sandbox without that flag refuses — the control does nothing a visitor can
  see. Add
  **`allow-same-origin`** as well if you want the widget to remember, for the session, that a
  visitor dismissed its guessed town, since a sandbox gives the frame an opaque origin, which
  makes storage throw. (A sandbox does
  _not_ stop the widget writing its own URL, contrary to what this guide used to say — measured
  in Chrome 151.)
- **`map=false` is usually what you want in a frame**, unless the frame is large. `theme` and
  `locale` work on the frame's URL as on the script's, a list included. A frame cannot read your
  page's `<html lang>`, so pass `locale` there if your page's language should win over the
  browser's; a framed list opens in its first language.
- **Give it a real height.** A frame cannot grow to fit what the widget shows, so the widget opens
  inline inside it and scrolls within the frame.

**A frame's "Expand map" opens the atlas in a new tab** rather than over your page — an overlay
inside a frame would only cover the frame. ⚠ **That new tab currently goes to
`wemeditate.com/map`**, a different organisation's site — per-region canonical ownership will
replace it with the owner's own domain. ⚠ Today that link lands on the map's home page rather
than the exact route the visitor was on. It will carry the route once the canonical work lands.

## In a mobile app

**An app opens the full map itself, in its own WebView, as the top-level page** — no script tag
and no frame. Opened directly, `sahajatlas.com` is the map-first view: the map fills the screen and
the panel sits over it, as "Expand map" shows it on a website. The We Meditate app is the one such
host today.

```
https://sahajatlas.com/search?center=-0.1276,51.5072&bbox=-0.51,51.28,0.33,51.69&q=London%2C+United+Kingdom&cc=GB&key=YOUR_KEY&theme=light
```

**These parameters are a stable contract.** An installed app keeps sending the URL it shipped with
until its user updates, so every parameter below keeps its meaning, and a change to one is a
breaking change under the same rules as the script's.

| Parameter        | What it does                                                                                                                                                                                                                                                                                  |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/search` (path) | The distance-ranked list of classes around a place, with the map framed on it. Online classes are included, and an empty result offers classes farther away.                                                                                                                                  |
| `center`         | `longitude,latitude` — the point the list is ranked from and the map centres on. Out-of-range or malformed values are ignored, and the list ranks from the map's own centre instead.                                                                                                          |
| `bbox`           | `west,south,east,north` — the area to frame, so a city and a country zoom differently. Without it the map zooms to a fixed distance around `center`.                                                                                                                                          |
| `q`              | Display only: the place's name in the search field and the results heading. Nothing is queried from it.                                                                                                                                                                                       |
| `cc`             | The place's ISO 3166-1 alpha-2 country, any case. Classes across a border stop ranking ahead of nearer domestic ones, and a country with no classes offers its own national website. The atlas cannot work this out itself: a country with no classes has nothing to match the point against. |
| `key`            | Your published SahajCloud client key, as on the script. Omitted, the page falls back to its own default key, and your app's traffic is not told apart from anyone else's.                                                                                                                     |
| `theme`          | `light` or `dark` forces the colour scheme. Omitted, the page follows the phone's dark-mode setting, live — wrong for an app that has only one scheme.                                                                                                                                        |

**The page moves `center`, `bbox`, `q` and `cc` into its own `?atlas=` parameter as it loads**, so
the WebView's address changes once before anything draws. Read nothing back from it. A link that
already carries `?atlas=` is left as it is.

There is no `locale`: the page follows the phone's own language, then English. `?locale=` still
works if your app has a language setting of its own.

**Opening a WebView on the page is not all an app has to do.** A browser does five things a
WebView leaves to the app:

- **Links to other sites.** Directions, the calendar services and an organiser's own site open in
  a new tab on a website. Send any navigation away from `sahajatlas.com` to the system browser.
- **`tel:`, `mailto:` and `webcal:`.** Hand them to the operating system. A WebView drops them.
- **The location button.** The map's "find my location" asks the browser for the position. On
  Android the WebView refuses it silently unless the app answers the geolocation prompt — grant it
  when the app holds location permission. iOS asks the visitor itself.
- **Back.** The widget writes each view to the page's history, so step the WebView back first,
  and leave the screen only when it has nowhere left to go.
- **The keyboard, on Android.** Shrink the WebView to the space above the keyboard (`adjustResize`,
  or the inset handled by your own layout). With the channel below injected, the panel relies on
  that and does no moving of its own, so a keyboard drawn over the WebView can cover the search
  field.

### The `SahajAtlasHost` channel

**An app announces itself with a JavaScript object, `window.SahajAtlasHost`, exposing
`postMessage(string)`, injected before the page's scripts run.** webview_flutter's
`addJavaScriptChannel('SahajAtlasHost', …)` does exactly that, and so does an Android
`addJavascriptInterface` by that name. ⚠ A bare iOS `WKScriptMessageHandler` lives at
`window.webkit.messageHandlers.SahajAtlasHost`, where the widget does not look: add a document-start
user script, `window.SahajAtlasHost = webkit.messageHandlers.SahajAtlasHost`. ⚠ **The widget
looks for the channel on its own page alone**, the URL above: a script embed runs in your page's
`window`, so a global of that name there is yours and is ignored. Its presence alone
tells the widget it is inside an app, and changes three things:

- **Share goes to the app**, which must handle it. The widget posts
  `{"type":"share","url":"…","title":"…"}` as one JSON string and expects the app to open the
  device's own share sheet: nothing else is offered once the message is delivered. An Android
  WebView has no Web Share API, so without the channel Share falls back to the networks and Copy
  link.
- **Files go to the app**, which must handle them: "Add to calendar"'s "Download .ics file" row and
  the QR poster's Download. A WebView cannot save a file the page builds, so the widget posts
  `{"type":"file","name":"…","mimeType":"…","data":"…"}`, with the bytes in `data` as base64, and
  expects the app to offer the file to the visitor, as the device's share sheet does.
- **The panel leaves the keyboard to the app**, which resizes the WebView for it, as above.

`title` may be missing. Ignore a `type` you do not know: new message types may be added, and a
shipped one never changes shape.

### What the page reports back

**With an app's own key, the page tells SahajCloud that the app opened the map**, once per load, as
`POST /api/clients/report`. It is the report every embed sends, about `sahajatlas.com` itself, and
says one thing more: whether the `SahajAtlasHost` channel was there. That is how the Atlas admin
knows your app's map works, and how we notice if it stops. The request carries nothing about the
visitor or the place they searched. A refusal is a console message, and the map works as before.

Only a key created for a mobile app reports. SahajCloud refuses that key on any website but
`sahajatlas.com`, so an app and a website each need a key of their own.

## The URL

**The widget's route lives in a query parameter on your own page's URL:**

```
https://your-site.example/classes?atlas=/gb/london
```

That is the URL your visitors see, copy, and share — and, the point of the whole thing, the URL a
search engine can index. Every event and every city is a distinct URL on **your** domain.

- **Your other query parameters survive.** We set and read exactly one, `atlas`, and leave the
  rest alone, in both routing modes. WordPress's `/?p=123` permalinks keep working.
- **Your page's `#anchor` is none of our business.** The widget never reads or writes the
  fragment, bar its own old links (next): a page loading at `#respond` scrolls where you expect, anything reading
  `location.hash` still works, and the widget routes normally alongside it. (Before this, it
  routed off the fragment and had to guess whether it or you owned it.)
- **Old links still open where they point.** Links made before the route moved into `atlas`
  carry it in the fragment, as `#!/gb/london` or `#/!/gb/london`. The widget opens that route when
  your URL names none of its own, then rewrites the URL into today's shape and drops the old
  fragment — `classes#/!/gb/london` becomes `classes?atlas=/gb/london`, and under `routing=path`
  `map#!/gb/london` becomes `map/gb/london`. Any other fragment is never touched.
- **So do links to the old `<syatlas-map>` atlas.** Those named a record by its old number, as
  `#!/events/1394`, `#!/areas/2` or `#!/countries/GB`. The widget looks up where that class or place
  lives now and rewrites the URL the same way. One whose class has ended, or whose venue is no
  longer a page of its own, opens your page's usual first view. You have nothing to redirect: a
  browser never sends the fragment to your server, so only the widget can.
- **In-widget links are real links.** Middle-click, "copy link address," and open-in-new-tab all
  give somebody a working URL on your site, because every href the widget renders is absolute and
  on your origin.
- **The calendar's two views are two routes.** The month is `/calendar` and the week is
  `/calendar/week`, each with its own indexable URL. The older `/calendar?view=week` spelling
  still works: a saved link, a shared URL, or an `atlas` attribute carrying it opens the week
  exactly as before, and the widget rewrites it to `/calendar/week` in your page's URL the first
  time the visitor navigates inside it. Update yours when convenient. Which week is still a
  parameter (`?week=2026-12-29`); the segment names the view, not the date.
- **A filter narrows the page it is on, so a place's filtered classes are that place's own URL.**
  `/gb/london?time=evening`, not a results page. The older `/search?region=london&time=evening`
  spelling still works: it opens London's page carrying the same answers, or the world list where
  that place is gone, and the widget rewrites your page's URL to the place's own in place of its
  entry. `/search` itself is unchanged — it is a searched point (`?center=lng,lat`).
- **Place slugs keep their native letters, and arrive percent-encoded.** A place's slug is
  lowercase letters in any script, so a Bulgarian city is `/bg/софия` and a German university is
  `/de/trier/universität-trier/1998`. Your server sees the percent-encoded form
  (`/map/bg/%D1%81%D0%BE%D1%84%D0%B8%D1%8F` in `routing=path`, `?atlas=/bg/%D1%81…` in query
  mode), and browsers show it decoded. If you rewrite, match or log these paths, decode each
  segment (UTF-8) before comparing, and do not assume `[a-z0-9-]`. The widget treats the encoded
  and the decoded spelling as the same place.

**Mounting writes nothing and adds no history entry.** Your page's own address is the home view
(your `home` parameter, else your client record's home region), so the widget opens on it without
touching the URL. It writes the parameter only once a visitor navigates inside it. The world list,
where the home view is something else, is `?atlas=/world` (`/world` under your prefix with
`routing=path`). An address that spells the home view out, or names `world` where the home view is
the world list, is replaced by your page's own address, in place of its entry, so Back still
leaves your page. To make an embed open somewhere specific, use the
[`home` parameter](#home-and-how-the-route-is-chosen).

### If the parameter name collides

`atlas` is not a WordPress reserved query var and does not collide with anything we know of. If
it collides with something on your site, tell the maintainers — the name is a single constant,
not something each embed sets, so the fix is on our side.

### When the route is not in the URL

In a `file://` document, and in any browser that refuses `history.replaceState` outright, the URL
cannot be written at all. The widget detects that at load and routes **in memory** instead: it
works normally, but its route is not in the address bar, so it cannot be deep-linked from that
page, and browser Back leaves your page rather than stepping back through the widget. Where the
widget would offer a share link it offers the event's canonical page instead, and where there is
honestly no link, it offers none rather than handing somebody your page's URL.

### What a share link and a QR code point at

**Where your page carries the route, a class's share links, its QR code and the link on the
registration confirmation point at your page**: `https://your-site.example/classes?atlas=/…`, or
the path under your prefix with `routing=path`. That holds even when another site is the class's
canonical page — a visitor who found the class on your site passes on your site. A page inside a
site builder's own frame (a Wix HTML embed) has a frame's address rather than yours, so there they
point at the canonical page. So does a page whose own router drops `?atlas=` before the widget
reads it back, since a link naming your page would then open the atlas at its root.

**Your page's own query parameters ride along in those links.** The widget builds them from your
page's URL with `atlas` set, so whatever else is on it — a campaign tag, a session parameter,
WordPress's `?p=123` — travels into the clipboard, the share sheet and the printed QR poster. It
is kept on purpose: on WordPress's default permalinks the query is what makes the page resolve at
all.

## Metadata for your page's `<head>`

**Your page's metadata describes the atlas route the widget mounted with.** Not the atlas in
general, and not your site in general: a page mounting `/gb/london` is a page about meditation
classes in London, so its `<title>`, `<meta name="description">`, canonical and structured data
should say London. The route is the [`home` parameter](#home-and-how-the-route-is-chosen) on the
script URL, or the pathname under `routing=path` (see [The URL](#the-url)).

**You do not have to write any of it.** SahajCloud answers metadata for every route the widget can
mount with, the atlas root included:

```
GET https://cloud.sydevelopers.com/api/atlas/seo?route=/gb/london&locale=en
Authorization: clients API-Key <your published client key>
```

| Parameter | Required | What it is                                                                                          |
| --------- | -------- | --------------------------------------------------------------------------------------------------- |
| `route`   | yes      | The atlas route, the same string you pass as `atlas` or read off your path prefix. `/` is the root. |
| `locale`  | no       | Defaults to `en`. One of the twenty-one codes below, matched exactly.                               |

⚠ **`locale` is matched exactly, and an unknown code is a 400 — never a fallback to `en`.** The
accepted set is:

`en`, `en-AU`, `es`, `de`, `it`, `fr`, `ru`, `ro`, `cs`, `uk`, `el`, `hy`, `pl`, `pt-BR`, `fa`,
`bg`, `tr`, `hu`, `nl`, `kn`, `fi`

So do not pass your page's `<html lang>` through untouched: `en-GB`, `en-US` and `pt` are each
refused. **Map a regional tag down to its base language** — `en-GB` → `en` — and send `en` when
the base language is not in the set either. Only `en-AU` and `pt-BR` carry a region, and `pt-BR`
is the only Portuguese offered.

**The key is the published client key your embed already uses** — the same `key` from the
[snippet](#the-two-embed-codes), sent as an `Authorization` header instead of a query parameter.
There is no second credential to obtain.

### Three worked examples

Each of these is a real response, taken with a key that publishes no canonical page of its own —
so `canonical` here is the fallback surface described under [The canonical, and what it depends
on](#the-canonical-and-what-it-depends-on). **Yours will be your own mounted page.** Everything
else is the shape you will get.

**`…` stands for an elided origin**, in `canonical`, `alternates`, `og:url`, `jsonLd` and
`breadcrumbs` alike. The real responses carry an absolute URL in every one of those fields, and so
will yours — but the host a canonical-less caller resolves to is not part of this contract and has
changed before, so printing it here would date the page.

**A region route** — `?route=/gb/london&locale=en`. Abridged: `jsonLd`, `breadcrumbs` and
`content.events` carry every class in the city.

```json
{
  "type": "region",
  "id": 21,
  "route": "/gb/south-east/london",
  "locale": "en",
  "title": "London, United Kingdom",
  "description": null,
  "canonical": "…/map/gb/south-east/london",
  "alternates": [
    { "hreflang": "en", "href": "…/map/gb/south-east/london?locale=en" },
    { "hreflang": "x-default", "href": "…/map/gb/south-east/london" }
  ],
  "openGraph": {
    "og:type": "website",
    "og:title": "London, United Kingdom",
    "og:locale": "en",
    "og:url": "…/map/gb/south-east/london"
  },
  "jsonLd": "{\"@context\":\"https://schema.org\",\"@graph\":[{\"@type\":\"City\",…}]}",
  "breadcrumbs": [
    { "name": "United Kingdom", "route": "/gb", "url": "…/map/gb" },
    { "name": "South East", "route": "/gb/south-east", "url": "…/map/gb/south-east" },
    { "name": "London", "route": "/gb/south-east/london", "url": "…/map/gb/south-east/london" }
  ],
  "content": { "name": "London", "subtitle": null, "level": "city", "events": [ … ], "eventCount": 18 }
}
```

⚠ **`route` comes back normalized, and may differ from what you sent.** We asked for `/gb/london`
and got `/gb/south-east/london` — the region's full ancestry. Compare your page against the
returned `route`, not the one you sent.

**The root** — `?route=/&locale=en`, the ordinary "here is our class finder" page:

```json
{
  "type": "root",
  "id": null,
  "route": "/",
  "locale": "en",
  "title": "Free Meditation Classes",
  "description": null,
  "canonical": "…/map",
  "alternates": [
    { "hreflang": "en", "href": "…/map?locale=en" },
    { "hreflang": "x-default", "href": "…/map" }
  ],
  "openGraph": {
    "og:type": "website",
    "og:title": "Free Meditation Classes",
    "og:locale": "en",
    "og:url": "…/map"
  },
  "jsonLd": "{\"@context\":\"https://schema.org\",\"@graph\":[{\"@type\":\"WebSite\",\"name\":\"Free Meditation Classes\",\"url\":\"…/map\"}]}",
  "breadcrumbs": [],
  "content": { "paragraphs": [] }
}
```

The root's structured data is a `WebSite` node and there is **no `BreadcrumbList`** — a trail of
one rung tells a crawler nothing. `id` is `null`, because no row is being described.

⚠ **`Free Meditation Classes` is the built-in constant, not operator copy.** It is the bottom of
the [fallback chain](#when-description-is-null), reached because no root title has been written
in the CMS yet — in any language, so `locale=de` returns that same English string today. Expect a
real title here once the copy lands, and do not hard-code this one.

**A bare view route** — `?route=/search&locale=en` returns that same root document, byte for byte,
with `route` normalized back to `/`. So does `/calendar`, `/calendar/week`, `/filters`, `/online`,
`/share`, and `/events/areas`.

### Which routes answer as the root

**A route answers as the root when nothing is left after the widget's own view and legacy
segments are dropped.** That is the rule; the list below is what it is made of, not a list of
five special cases.

| Segments dropped wherever they appear                                                               | Why                                                  |
| --------------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| `search`, `calendar`, `week`, `filters`, `register`, `share`, `online`, `preview`, `add`, `correct` | the widget's own views — a view _of_ something       |
| `world`                                                                                             | the world list's spelling beside a home view (below) |
| `events`, `areas`, `regions`, `venues`                                                              | legacy Atlas URL prefixes, carrying no view          |

Fifteen in all, matched case-insensitively. Dropping them is what makes `/gb/london/1204/register`
describe event 1204 rather than 404, and what makes `/events/areas` — every segment reserved —
reduce to the root. **A region slug can never collide with one of these**; the same list is
reserved on our side.

**`world` is the root's second spelling.** A client with a home region (or a `home` parameter)
has its own page address mean that region, so the world list needs a name there, and the widget
writes it as `/world`. The SEO endpoint follows: for such a client `?route=/` answers the **home
view's** document, because that is what the bare page shows, and `?route=/world` answers the world
(root) document. For a client with no home view `/` is the root as before, and `/world` reads as
the root too.

### Emitting it

- **`title` is always a string. `description` can be `null`** — see below.
- **`jsonLd` arrives already serialized and escaped.** Emit it verbatim inside
  `<script type="application/ld+json">`. Do not re-escape it, and do not parse and re-stringify
  it: `<`, `>`, `&` and the two Unicode line separators are already escaped in it, and
  re-stringifying loses exactly that.
- **`canonical` is locale-free**, and so is the `x-default` alternate. Emit `alternates` as
  `<link rel="alternate" hreflang="…">` rows.
- **`openGraph`** is a flat map of property name to content, ready for `<meta property="…">`.

### Fetch it on your server, and cache it

**Fetch it server-side, at render time.** `<head>` metadata has to be in the HTML a crawler
receives, so a fetch from the browser is not an option — by the time it resolves, the crawler has
already read the page. A server-side fetch also sends no `Origin` or `Referer`, which is fine:
the API key is the gate there, and the allowed-domains list on your client record does not refuse
a server-to-server call.

**Then cache it, for up to 300 seconds, keyed by route and locale.** That is the endpoint's own
freshness, and it says so:

```
Cache-Control: public, max-age=300, s-maxage=300
Vary: Authorization
```

⚠ **`Vary: Authorization` costs you nothing, despite how it reads.** The credential is your
site's own published client key — the same value on every request your server makes, never a
visitor's. So it splits the cache **one variant per site, not one per visitor**. Do not read it as
"this response is per-user, do not cache".

### The canonical, and what it depends on

**For the root, `canonical` is your own verified mount page** — read off your client record, the
canonical embed the maintainers set there. It is therefore
per-API-key by design: two sites asking for `/` get two different canonicals, each naming its own
page.

**A caller that can publish no canonical of its own gets the We Meditate surface instead**, the
page that already indexes the atlas. That is what the worked examples above show. If you want your
own page named there, ask the maintainers to set the canonical embed on your client record.

For a region or an event, `canonical` is that document's own URL, resolved through region
ownership rather than per caller — and `null` where no site publishes one. Treat `null` the same
way you treat a `null` description: write your own self-referencing canonical.

### When `description` is `null`

**A locale with no operator-written description returns `description: null`.** It never falls back
to English: an untranslated English sentence in a Dutch page's `<head>` is worse than none. Region
and event routes follow the same rule.

**When you get `null`, write your own one-line description, in your page's own language**, and
emit a self-referencing `<link rel="canonical">` on the URL the widget is mounted at. Do not leave
the tag out, and do not fall back to your site's global description — that is the failure this
whole section exists to prevent: an atlas page presenting to a crawler as a duplicate of your
homepage.

`title` behaves the opposite way, and always resolves: for the root it falls back **within the
locale first**, to the widget's own name for itself in that language, and only then to English and
a built-in constant. A locale nobody has written root copy for is still named in its own language.

### What a refusal means

| Response                                                 | What happened                                                                                                                   |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| **400**                                                  | `route` was empty or over 512 characters, **or `locale` was not one of the twenty-one codes above**. Your request is malformed. |
| **404** `That is not a valid atlas route.`               | `route` carried a `?`, `#` or whitespace, or more than twelve segments. Probably your page's full URL spliced in by mistake.    |
| **404** `That route does not name a region or an event.` | A well-formed route naming nothing we have. A city that closed, or a typo.                                                      |

**The two 404s are deliberately different sentences.** "You sent nonsense" and "no such city" want
different fixes, and collapsing them would answer a malformed URL with a real page.

### Your CSP does not change

**Nothing in this section adds a line to the [CSP table](#content-security-policy) below.** Your
server makes this request, not your visitor's browser, so no `connect-src` directive is involved —
and `cloud.sydevelopers.com` is in `connect-src` already, for the widget's own reads.

## Content-Security-Policy

If your page sends a CSP, this is what the widget needs added to it. **It is a list of
additions to your policy, not a policy** — your own sources still have to be in there.

**The captcha needs nothing of yours but a listed domain.** Every form in the widget is behind a
Cloudflare Turnstile challenge that `cloud.sydevelopers.com` serves, renders and validates, so it
needs no key or account of yours. It renders only on a domain your client record lists ([What you
configure in the CMS instead](#what-you-configure-in-the-cms-instead)) — tell us every domain you
embed on — and the `frame-src` line below is your policy's whole part.

```
script-src  https://sahajatlas.com https://api.mapbox.com https://cdn.usefathom.com
worker-src  blob:
child-src   blob:
style-src   'unsafe-inline'
font-src    https://sahajatlas.com
img-src     data: https://api.mapbox.com https://imagedelivery.net https://sahajatlas.com https://cloud.sydevelopers.com
connect-src https://cloud.sydevelopers.com https://api.mapbox.com https://events.mapbox.com https://cdn.usefathom.com https://*.sentry.io
frame-src   https://cloud.sydevelopers.com
```

**One line per directive, deliberately: CSP ignores every repeat of a directive name after the
first**, so splitting `script-src` across two lines silently drops the second, leaving you
believing you allowed something you hadn't.

**A `nonce` on your own `auto.js` tag reaches the loader.** `auto.js` copies it onto the
`<script>` it appends to your `<head>` ([what the widget does to your
page](#what-the-widget-does-to-your-page)), so that tag passes a nonce-based `script-src` without
one. It changes nothing above it: the sources in `script-src` still cover the widget's own
chunks, Mapbox's RTL plugin and analytics, and `style-src`, `font-src`, `img-src`, `connect-src`,
`frame-src` and `worker-src` are owed in full.

### Why each one, and what breaks without it

| Directive                  | Source                                        | Why                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | Blocked ⇒                                                                                                                                                                                                     |
| -------------------------- | --------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `script-src`               | the widget's origin                           | The `<script>` tag fetches a small entry that pulls the rest of the bundle from the same origin. It also pulls the calendar, the registration form and the share networks, but only once a viewer opens them, and a non-English page's screen-reader labels.                                                                                                                                                                                                                                                                                                         | nothing renders — or worse, it renders and then dies on one of those three presses                                                                                                                            |
|                            | `api.mapbox.com`                              | Mapbox GL's right-to-left text plugin, loaded on demand from inside the map's worker on first RTL text. Workers inherit the document's policy, so this lands on `script-src` rather than `worker-src`.                                                                                                                                                                                                                                                                                                                                                               | Arabic, Hebrew and Persian labels on the map render in the wrong order                                                                                                                                        |
|                            | `cdn.usefathom.com`                           | analytics, only on a build with an analytics ID                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | analytics only                                                                                                                                                                                                |
| `worker-src` / `child-src` | `blob:`                                       | Mapbox GL compiles its worker bundle into a `Blob` and starts a module Worker from the resulting `blob:` URL. `child-src` is the fallback for engines predating `worker-src`.                                                                                                                                                                                                                                                                                                                                                                                        | **the map fails**, the rest of the widget is unaffected                                                                                                                                                       |
| `style-src`                | `'unsafe-inline'`                             | **Narrower than its name suggests.** The widget's own stylesheet is a constructed `CSSStyleSheet` adopted by its shadow root, which `style-src` does not reach on the one engine that was measured. What the directive governs is the `<style>` elements the widget and its libraries still install at runtime — the `@font-face` rules in your `<head>`, and the place-search field's own stylesheet — plus the `style` attributes they set, which the note below covers separately.                                                                                | the interface renders, fully styled. You lose the typeface — as the `font-src` row below — and place search, whose library reads back the stylesheet it just installed and throws when the browser refuses it |
| `font-src`                 | the widget's origin                           | The typeface is **self-hosted**. No request goes to `fonts.googleapis.com` or `fonts.gstatic.com`, so neither belongs in your policy, and no visitor IP reaches a third party for a font.                                                                                                                                                                                                                                                                                                                                                                            | text falls back to your system sans, everything works. `style-src` above costs you the same typeface by a different route: the `@font-face` rules never register, so no font is requested at all              |
| `img-src`                  | `data:`                                       | The map's pins and cluster bubbles are inline SVG rasterised from a `data:` URI. The widget ships them itself, rather than relying on the map style's sprites.                                                                                                                                                                                                                                                                                                                                                                                                       | **the map paints with no pins**                                                                                                                                                                               |
|                            | `api.mapbox.com`                              | map tiles, sprites and glyphs                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | the map fails                                                                                                                                                                                                 |
|                            | `imagedelivery.net`, `cloud.sydevelopers.com` | event and venue photography. The URL comes from the CMS, so the origin is data rather than a bundle-pinned value. Production serves the Cloudflare Images CDN (`imagedelivery.net`) today. Any relative URL resolves against the API origin.                                                                                                                                                                                                                                                                                                                         | images only                                                                                                                                                                                                   |
|                            | `sahajatlas.com` (the widget's origin)        | country flag SVGs on the country list and the country-website offer, served from the widget's own origin, and sent with `referrer-policy: no-referrer`, so your page's URL is never disclosed. They loaded from `react-circle-flags.pages.dev` until #418; a policy that still names that host is harmless, and the entry can be removed. ⚠ **Add the widget's origin to `img-src`**: your `script-src` and `font-src` already name it, but `img-src` is its own directive, and until it lists the origin a strict policy blocks the flags (the lists still render). | the flag glyphs only, the lists still render                                                                                                                                                                  |
| `connect-src`              | `cloud.sydevelopers.com`                      | **the API — every event, region and venue, and since 2026-09 every UI string and the list of languages offered**, plus the one-per-load [embed report](#what-the-loader-reports-back).                                                                                                                                                                                                                                                                                                                                                                               | **the widget has no data: its panel shows the error and Try again, with the map still drawn**                                                                                                                 |
|                            | `api.mapbox.com`                              | tile and style requests. Also the place-search geocoder, and the reverse lookup naming a located visitor ("find my location", and Near me). **A `map=false` embed needs it too** if visitors are to add or correct a class: that panel's address search, and the small map under a picked address, are the Mapbox requests a map-less embed makes, and only once a visitor opens the panel.                                                                                                                                                                          | the map and search fail                                                                                                                                                                                       |
|                            | `events.mapbox.com`                           | Mapbox GL's own map-load telemetry                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | nothing visible                                                                                                                                                                                               |
|                            | `cdn.usefathom.com`                           | analytics, conditional as above                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | analytics only                                                                                                                                                                                                |
|                            | `*.sentry.io`                                 | crash reporting. Contacted **only after the widget has already failed**, and only on a build with a DSN.                                                                                                                                                                                                                                                                                                                                                                                                                                                             | **degrades**: the widget notices the refusal and stops trying for the rest of the page's life                                                                                                                 |
| `frame-src`                | `cloud.sydevelopers.com`                      | **The captcha — required.** Every write the widget makes is captcha-gated. The challenge renders in a frame `cloud.sydevelopers.com` serves, so `challenges.cloudflare.com` belongs in no directive of yours. The frame mounts with the interface, so a policy that omits this is named on the console within about 40 seconds (two 20-second waits, since a refused frame and a slow one look the same) rather than when somebody registers.                                                                                                                        | **browsing still works, but registration and reports can't be sent.** The forms say so — see the note below                                                                                                   |

**`ipwho.is` is no longer contacted.** The widget's approximate location now comes from its own
origin, as the module `/geo.js`, which `script-src` already covers (see [Privacy, storage and
third-party requests](#privacy-storage-and-third-party-requests)). A policy that still names
`https://ipwho.is` is harmless, and the entry can be removed.

Notes on that table:

**Do not add `'unsafe-eval'` or `challenges.cloudflare.com`.** The challenge page on
`cloud.sydevelopers.com` loads Turnstile's `api.js` under its own policy, so your `frame-src`
above is the only directive of yours that reaches any of it.

⚠ **The challenge page has not yet been watched solving in a browser.** The same protocol solved
on this policy in Chromium 141 on 2026-10-11, when the challenge rendered in the host's document,
but no measurement has gone past the token to an accepted submission, or covered map mode. Tell us
if a challenge will not solve on this policy.

**The `style-src` row was measured, not deduced** — Chromium 141, 2026-10-10, against a
`map=false` embed served with the policy above and `'unsafe-inline'` removed from `style-src`
alone. The widget's own stylesheet applied in full, and went on applying under `style-src
'none'`. What stopped was the `@font-face` block and the place-search field.

⚠ **That was one engine, and the claim is scoped to it.** Whether a constructed
`CSSStyleSheet` is outside `style-src`'s reach has been argued both ways against the spec, and
the [support floor](#browser-support) below also names Firefox 128 and Safari 16.4 — 16.4 being
the release that first shipped `adoptedStyleSheets` at all. Neither was measured. If either
refuses an adopted sheet, `style-src 'unsafe-inline'` is load-bearing again on that engine and
this section understates what it costs you. Until then, treat the row as what Chromium does and
keep allowing the directive.

**Do not reach for `style-src-elem` and `style-src-attr` to tighten this.** They do split the
cost — granting only `style-src-elem 'unsafe-inline'` was indistinguishable from allowing
everything, and granting only `style-src-attr 'unsafe-inline'` was indistinguishable from
allowing nothing — but the attribute half is not free. The widget hoists the place-search
library's screen-reader live region into your `<body>`, and the library clips it to 1×1 with a
`style` attribute, so a policy that refuses the attribute leaves that region full-width,
unclipped and in your page's flow: its announcements ("3 results") become visible text on your
page the moment a visitor types.

One hazard does **not** apply here, so you do not have to weigh it: every browser in the
[support floor](#browser-support) implements the split — Chrome 75, Firefox 108 and Safari 15.4,
all below the floor, per MDN's compatibility data. A browser older than that ignores the two
directives entirely and falls back to your own `style-src`, blocking everything the widget
installs. That reaches you only if your audience runs browsers older than the widget supports.

**`connect-src cloud.sydevelopers.com` is the entry most likely to be missing, and the most
expensive** — absent from every earlier version of this documentation. Without it, a strict-CSP
host gets a widget that loads, styles itself, and then cannot fetch a single event.

**The `*.sentry.io` wildcard is deliberately that wide.** A CSP host wildcard matches a suffix
only, and Sentry organisations created since 2024 get a _regional_ ingest host
(`o123.ingest.us.sentry.io`, `…de.sentry.io`) that `*.ingest.sentry.io` does **not** match — a
policy written that way looks correct and silently blocks everything. To name one host instead,
take the exact one from the DSN rather than deriving it. Leaving it out is a supported choice:
you get one blocked request and one violation report, not one per error, since the widget
latches off after the first refusal rather than retrying.

**Five entries are load-bearing. The rest cost only the feature in their own row.** If you allow
nothing else, allow these — each breaks the widget as a whole:

|                                      |                                     |
| ------------------------------------ | ----------------------------------- |
| `script-src` the widget's origin     | nothing renders                     |
| `frame-src cloud.sydevelopers.com`   | the widget shows an error and stops |
| `connect-src cloud.sydevelopers.com` | no data at all                      |
| `worker-src blob:`                   | the map never renders               |
| `img-src data:`                      | the map renders with no pins        |

⚠ **`style-src 'unsafe-inline'` was on that list and has left it.** It was there on the strength
of a consequence measured before the widget moved into a shadow root, when the stylesheet really
was `<style>` elements the policy could refuse. It is a degradation now, and its own row says
what of — on Chromium, which is the only engine that degradation was measured on. Keep allowing
it: a visitor who gets your typeface and no place search is still worse off. But do not trade a
load-bearing entry away to afford it.

⚠ **The captcha entry is the one you can't skip.** **Every write the widget makes is
captcha-gated, registration included, and registration is the thing the atlas exists for.** Without
it, visitors can browse classes but the registration form tells them it can't send. The widget
writes both possible fixes to the browser console — this directive, or the domain to have listed on
your client record — so a developer looking at the page gets the answer without opening this
document.

Everything else degrades to exactly what its "Blocked ⇒" column says — a missing typeface, a
search field that offers no places, missing photography, missing flags, no analytics, no
telemetry. Read the row rather than assuming — over-allowing because a summary sounded absolute
is its own cost on a strict-policy page.

Two entries are conditional on the build's configuration rather than anything you control:
analytics is absent unless the build carries an analytics ID, and Sentry is absent unless it
carries a DSN. Including them costs nothing if unused. And one omission is deliberate:
**`*.tiles.mapbox.com` is not in the list.** Older Mapbox guidance names it, but this version
routes every tile, glyph and sprite request through `api.mapbox.com`, with no reference to the
legacy host anywhere in the shipped map library. Add it only if you see it in a violation report.

## Permissions Policy

Alongside the origins in the CSP table above, the widget needs three browser **capabilities**.
Each is denied to a cross-origin iframe by default, and each can also be denied to a script embed
by a `Permissions-Policy` header on your own page.

| Feature           | What uses it                                                                                                                              | What breaks without it                                                                                                  |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `geolocation`     | The place search's "Find my location" (map-less embeds too), opening the classes nearest the visitor                                      | Each says it could not get a location                                                                                   |
| `clipboard-write` | Copy link in the Share popover and on the registration confirmation, Copy number in a class's Contact menu, and tapping a class's address | Copy link says it could not copy and selects the link to copy by hand; a number or a tapped address is selected instead |
| `web-share`       | The Share button, which opens the device's own share sheet                                                                                | Share opens a popover of the region's share networks instead                                                            |

**None of the three errors**, so nothing in your console will tell you. If
you send a `Permissions-Policy` header, allow these three for your own origin. If you embed in
an iframe, put them in its `allow` attribute as shown above.

### The captcha frame needs nothing from your policy

The captcha's frame carries `allow="cross-origin-isolated; fullscreen; autoplay; keyboard-map;
gamepad; xr-spatial-tracking"`, the six features Turnstile's own widget asks for. A
`Permissions-Policy` of yours that denies them does reach the frame, but the challenge renders and
solves with all six denied (Chromium 153), so add nothing for the captcha. ⚠ **Private State
Tokens are not among them**: Turnstile asks for them as `private-token`, a name no current engine
publishes, so no policy either of us writes can delegate them.

## Where to load it from

One host serves the bundle:

<!-- scripts/ci-workflows.test.ts reads the production host out of the row below, so the
     production smoke lane and this guide can never name different hosts. Reword the cell text
     freely; keep the row a table row, or that spec fails at collection. -->

| Host                     | What it is            |
| ------------------------ | --------------------- |
| `https://sahajatlas.com` | the production domain |

⚠ **`sahajatlas.pages.dev` used to serve the same bundle and is no longer an origin of ours.**
If your snippet or your CSP still names it, move both to `https://sahajatlas.com`. The project
behind that name was deleted on 2026-10-30 (#283), nothing redirects it, and Cloudflare reserves
no released `pages.dev` name, so anybody can claim it now. A snippet or a CSP that still names it
trusts whoever does: a third party, not us.

**The widget's data all comes from one other origin: `cloud.sydevelopers.com`.** That is the only
host `connect-src` has to name for the atlas itself. Its UI strings come from there too, alongside
the events — the widget ships an English copy compiled in and fetches every other language from
the CMS, so a blocked `connect-src` leaves a non-English page reading English rather than showing
raw key names.

Four files sit at the widget's own origin, `https://sahajatlas.com`, and only the first is
one you reference:

| File        | What it is                                                         |
| ----------- | ------------------------------------------------------------------ |
| `auto.js`   | the one you install — it starts the loader, as a module or not     |
| `loader.js` | the loader, which `auto.js` adds to your page                      |
| `embed.js`  | the widget itself, fetched by the loader on demand                 |
| `geo.js`    | the visitor's approximate location, imported by the loader with it |

## Browser support

The bundle targets **Baseline Widely Available 2026-01-01**, which is the Vite 8 default
and is left there deliberately (the map already requires a modern browser):

| Browser        | Minimum |
| -------------- | ------- |
| Chrome / Edge  | 111     |
| Firefox        | 128     |
| Safari (macOS) | 16.4    |
| Safari (iOS)   | 16.4    |

The Firefox floor moved from 114 to 128. It is the stylesheet, not the JavaScript, that sets
it: these three numbers are Tailwind 4's own declared minimum, and the widget's styling is
built on it. The JavaScript target is unchanged.

**A Firefox between 114 and 127 is not unstyled.** Tailwind emits an `@supports`-guarded block
that sets every one of its `--tw-…` properties to its initial value for exactly the browsers
below the floor, and this build keeps that block. Measured in the shipped CSS: layout, spacing,
colour and radius utilities all emit plain declarations, no declaration uses relative colour
syntax, and the `color-mix()` ones are themselves `@supports`-guarded. So the floor is the
version Tailwind supports, not the version below which the widget stops rendering — what you
lose under it is `@property`'s typed interpolation, which nothing in this bundle animates.

Older browsers are not transpiled for, and fail on modern syntax rather than degrading. There is
no polyfill build.

## What the widget does to your page

**It will not restyle your page.** The widget's stylesheet is adopted by its **shadow root**, so
none of it is in your document to begin with — a rule of the widget's cannot match one of your
elements. On top of that, every selector is still confined to the widget's own subtree
(`.sy-atlas`) and every animation name is still namespaced, enforced by a build-time check that
fails the build if a rule escapes. Your headings, links, lists, forms, `.container`, a `.dark`
theme class, and your own Swiper or Mapbox instances are all left alone.

Ten honest exceptions, none of them styling your content:

- **One `<script>` is appended to your `<head>`, and it stays there.** `auto.js` is a bridge: it
  adds `<script type="module" src="…/loader.js?…">` to start the loader. That tag carries your own
  tag's query string, and its `nonce` when it has one — so a nonce-based
  [`script-src`](#content-security-policy) admits that tag with no source of its own. It settles
  `script-src` only; every other directive in that section is owed as listed. It is the one
  element the widget leaves on your page for good; removing it does not unload the loader.
- Opening a modal panel inside the widget sets `overflow: hidden` **and `pointer-events: none`**
  on your `<body>` while open — standard scroll-lock, and the modal layer's own pointer guard.
  Both are reverted on close. While the widget is looking for your header it lifts that
  `pointer-events` to `auto` for one hit test and puts it straight back, in the same frame — so a
  host watching `<body>`'s `style` attribute sees it change and change back.
- It writes to your page's query string, to exactly one parameter: **`atlas`**, carrying the
  widget's route (see [The URL](#the-url)), through `history.replaceState` or `pushState`. It reads
  `locale` and reads-then-removes `feedback`, and writes neither. Your own parameters, path, and
  fragment are preserved, and the widget never reads or writes your `#anchor` — bar an old
  `#!/…` link of its own (see [The URL](#the-url)).
- It sets one attribute, `data-sahaj-atlas-ready`, on your `<html>` element once mounted, and
  removes it again on unmount. See [the readiness marker](#the-readiness-marker) for what it is
  for. No styling, no classes, nothing else of yours is touched.
- **`@font-face` is the one rule that cannot be scoped**, since it carries no selector. The
  widget registers five of them (one per character-set subset: Latin, Latin Extended, Cyrillic,
  Greek and Kannada) for its self-hosted typeface, document-global by nature. They are declared
  under the family name **`Atlas Rethink Sans`, deliberately not a plain typeface name** — so if
  your page self-hosts the same typeface, the widget's faces cannot override yours. That is the
  whole reason for the odd name. Each range names a different file and a browser fetches only the
  ones it draws: one file for most pages, and two where the text carries Latin Extended diacritics
  (Czech, Hungarian, Polish, Romanian, Turkish) or a non-Latin script, whose digits and punctuation
  come from the Latin file beside it. ⚠ **Two of the accepted locales have no face of ours**: a
  `fa` (Persian) or `hy` (Armenian) page fetches the Latin file alone, and its own script is drawn
  in your visitor's system sans. These five are the only `@font-face` rules the widget contributes.
  Mapbox registers none.
- **One hidden `aria-live` region sits in your `<body>`** while the widget's place-search field is
  mounted, and is removed with it. The search field announces its suggestion counts through it,
  and the library that owns it looks the region up on the document, which cannot see into the
  shadow root. It is empty except while announcing, carries its own inline
  clipping styles, and is removed on unmount. Nothing else of yours is touched. ⚠ Those clipping
  styles are a `style` **attribute**, which is why the [CSP](#content-security-policy) section
  tells you not to tighten `style-src-attr`: refuse it and the region sits full-width and
  unclipped in your page's flow, announcements and all.
- **`@property` cannot be scoped either**, for the same reason — it registers a name, not a
  selector. Tailwind 4 composes its utilities through registered custom properties, so the widget
  registers 62 of them, every one named `--tw-…`. Registering a name in your document gives it a
  typed initial value and `inherits: false` there, so a `--tw-…` property of your own would pick
  up those semantics. They cannot be renamed, since Tailwind writes the `var()` references
  itself, so the build gate allows that one prefix by name and fails on any other. They reach
  your document as **one constructed stylesheet appended to `document.adoptedStyleSheets`**,
  holding those registrations and nothing else: a registration inside a shadow root is ignored,
  and without them the widget draws no borders and no shadows. Like the widget's own sheet, it is
  constructed, so it asks nothing new of your [CSP](#content-security-policy).

- **A 1-pixel hidden `<iframe>` sits in your `<body>` for a moment after the widget mounts.** It
  is the captcha's availability check, loading the challenge page from `cloud.sydevelopers.com`
  so that a page where registration is impossible says so within about 40 seconds. It is
  `position: fixed`, transparent, unfocusable, hidden from assistive technology, and adds no
  scroll height.

- **While a menu is open inside the widget, an Escape pressed inside the widget is consumed.** The
  widget listens on your `window` for that one key, so the menu can close without the panel
  behind it closing too, and it stops the key there. It claims nothing else, and only a key
  pressed inside the widget's own subtree: an Escape in your own modal, menu or `<dialog>`
  reaches you untouched, whatever the widget has open at the time.

- **One empty `pointerdown` listener sits on your `document`** while the widget is on the page, and
  is removed with the element. Safari on iOS sends a touch's pointer events into the widget only
  where the document already listens for one, so without it nothing inside the widget opens on an
  iPhone. It does nothing, reads nothing, cancels nothing and claims no event — your own pointer,
  touch and click handlers all run exactly as they did.

**The reverse direction is a boundary, not a defence.** The widget renders inside a **shadow
root**, so a selector in your stylesheet cannot match an element inside it — at any specificity,
with or without `!important`. A blanket `button { … }`, an `a { color: … !important }`, a
`body h2 { font-family: … }`, a global `letter-spacing`: none of them reach the widget's own
elements. There is nothing you need to do, and nothing to work around.

⚠ **A third thing stops crossing: your own children of `<sahaj-atlas>`.** The element attaches
its shadow root in its constructor, so light-DOM children are hidden from the moment the element
upgrades. There is no `<slot>`, so they are not replaced — they never paint at all, and that
includes a loading state, a no-JavaScript message, or a server-rendered fallback. A widget that
refuses to boot therefore leaves a blank box rather than revealing what you nested. Put a
fallback **beside** the element, not inside it.

**Two things still cross, and both are meant to.**

- **Inherited properties** arrive from the `<sahaj-atlas>` element itself, exactly as they arrive
  at any element on your page. So `body { font-family }` is inherited INTO the widget — and then
  overridden, because the widget restates `font-family`, `color`, `letter-spacing`, `text-align`,
  `text-transform` and `word-spacing` on its own root. If you set an inherited property the
  widget does not restate, it will reach the text. That is a short list and a deliberate one.
- **A rule aimed at `sahaj-atlas` itself** still sets that element's own box — `display`,
  `width`, `height`, `margin`, `border`. That element is your slot, and sizing it is how you
  control where the widget sits. The widget overrides its height so it can grow — see
  [sizing](#sizing-the-element).

**This replaced a reset that could not hold** (see the [changelog](../CHANGELOG.md)): the widget used to roll
its own subtree back to browser defaults before applying its styles, at zero specificity so it
could never outrank the widget's own rules. That left it outranked by yours. Measured across 18
WordPress themes at four viewports, the widget's typeface was lost on 24 of 72 page checks, to
rules carrying no `!important` at all. If you built around the old behaviour — or around the
`!important` exception it documented — nothing you did stops working; it is simply no longer
needed.

**Your root font size does not resize it either.** The widget sizes its layout in pixels, not
`rem`, so a theme that sets `html { font-size: 62.5% }` — Twenty Twenty and OceanWP both do — gets
the same side panel, and the same map framing around it, as any other page, calendar included.

### The style-tag ids

⚠ **BREAKING: `sahaj-atlas-style` no longer exists.** The widget's stylesheet moved
into its shadow root, which is what makes your CSS unable to reach in — and the same boundary
means a stylesheet in your document could not reach the widget either, so there is no longer a
`<style>` element in your `<head>` to carry the id. The sheet is adopted by the shadow root
instead, and `document.querySelectorAll('style#sahaj-atlas-style')` now returns nothing.

One id remains, and is unchanged:

| Id                  | Where         | Holds                                                |
| ------------------- | ------------- | ---------------------------------------------------- |
| `sahaj-atlas-fonts` | your `<head>` | the `@font-face` blocks for the self-hosted typeface |

**`sahaj-atlas-fonts` stays in your document on purpose.** A `@font-face` registered inside a
shadow root is never applied, so this one rule has to live where every other document-global rule
lives. It is also why the family is named `Atlas Rethink Sans` rather than its real typeface
name — see the `@font-face` note above.

**If you were keying off `sahaj-atlas-style`**, tell us what for: the shadow root is reachable as
`document.querySelector('sahaj-atlas').shadowRoot` (it is deliberately `open`, not `closed`), and
its `adoptedStyleSheets` hold the same CSS. We would rather publish a supported way to do what
you needed than have you reach through the boundary.

### Accessibility

The widget renders as a labelled `role="region"` landmark, so a screen-reader user can jump to
and out of it rather than meeting an unbounded run of content mid-page. It carries its own `lang`
and `dir`, tracking the active locale — your page's `<html lang>` is almost never the widget's.
The place-search field inside it is a named `search` landmark, and the panel is a dialog named for
the atlas. "Expand map" opens the atlas in a dialog of its own, named "Map", so a screen reader
can tell that dialog from the panel inside it.

Inside that landmark, every control the widget draws:

- is reached by Tab, in the order it appears, and shows the same focus outline where it lands —
  a 2px line in your brand colour, inside the control;
- is never a Tab stop while it is invisible;
- carries a name in the page's language, icon-only controls included;
- answers to a tap of at least 44 × 44 CSS pixels on a touch-only screen,
  `(hover: none) and (pointer: coarse)`. A device that can also hover, such as a touchscreen
  laptop or a tablet with a mouse, gets the mouse-sized controls and none of the invisible tap
  areas, which its mouse would hit without seeing them.

**Each of those is checked on every change we make**, in a real browser at phone size, over every
component in the library — `axe-core` for the rule set, a hit test for the tap areas, and a
keyboard walk for the rest. A change that breaks one does not merge.

**An exception to the first of those: crossing 728px rebuilds the place search.** With a map, the
atlas draws the search above the map under 728px and beside it from 728px. A `<sahaj-atlas>` that
crosses that width, such as a phone turned on its side, rebuilds the search: the field keeps what
the visitor typed, a "Find my location" still waiting is answered as before, and keyboard focus
leaves the field. Resizing on one side of 728px changes nothing, and nor does any resize with
`map=false`.

**What that costs you**: on a touch screen a few rows are a little taller than they would
otherwise be, so a `<sahaj-atlas>` you have given a fixed height has slightly less room for its
content at phone widths. The desktop layout is unchanged but for one control — the share
sheet's round network icons, which are 44px on every device, because that library sizes its
button off the icon. Nothing here changes your CSP or your Permissions Policy.

**The map canvas and the attribution over it are Mapbox GL's, and the list above does not
cover them.** The canvas's keyboard behaviour is theirs rather than ours, and so is the
attribution's information button, drawn at 24 × 24 CSS px: the one control we may not resize,
since Mapbox's attribution guide sanctions exactly one collapsed form of it. On a touch screen it
answers to 44 × 44 through an invisible tap area. Mapbox's own blue
focus halo is replaced: the canvas, the logo and the attribution show the widget's focus
outline, and only for the keyboard.

**Nor does the check reach them**, for a mechanical reason worth stating rather than leaving
you to assume: it drives our component library, where the map renders a "needs an access token"
notice in place of itself, so no map control is ever loaded for it to measure. The map's controls
are checked by hand against a real map instead.

## Privacy, storage and third-party requests

Everything the widget does happens in your visitor's browser, on your origin, so your privacy
notice, not ours, is the one that has to describe it. This is the summary. The
[README's privacy section](../README.md#privacy-storage-and-third-party-requests) carries the
full detail on each flow, including exactly what an error report does and does not contain.

**It sets no cookies.** It stores three keys under your origin — one of its own, written inside a
`try`/`catch` so a sandboxed iframe degrades the setting rather than breaking the widget, and two
written by Mapbox GL:

| Key                                | Store            | Holds                                                      | Lifetime            |
| ---------------------------------- | ---------------- | ---------------------------------------------------------- | ------------------- |
| `atlas.geolocationPromptDismissed` | `sessionStorage` | that they removed the guessed town from "classes near you" | the browser session |
| `mapbox.eventData:<token>`         | `localStorage`   | Mapbox GL's own telemetry bookkeeping                      | until cleared       |
| `mapbox.eventData.uuid:<token>`    | `localStorage`   | a persistent anonymous id Mapbox generates                 | until cleared       |

**The colour scheme is no longer stored.** It follows the visitor's system setting, or your
`theme` parameter, so the widget neither reads nor writes `atlas.theme` any more, nor the bare
`theme` key an earlier version used. A visitor who chose a theme under the old settings menu keeps
an inert `atlas.theme` entry until their browser clears it. The two `mapbox.*` keys appear only when
a map renders, so `map=false` leaves them unwritten until a visitor picks an address in the
add-a-class or correction panel, which draws a small map for the venue's pin.

Working out the language persists **nothing** on your origin.

Two third-party flows leave the browser. **Neither has a script-URL opt-out** — each is designed
so it does not need one. If a flow is still a problem for your privacy notice, talk to the
maintainers rather than editing the snippet:

- **`cdn.usefathom.com`** — cookieless, aggregate pageview counting, loaded only when the bundle
  was built with an analytics ID and your client record names a real primary domain.
  Auto-tracking is off, so it reports the widget's own route under that domain — **your page's
  real URL and query string are never sent**.
- **`*.sentry.io`** — crash reports, sent only when the widget has already broken and only on a
  build with a DSN. Your page reaches it **as origin and path only, never its query string or
  fragment**, which on your site can carry a reset token or an OAuth `#access_token`. It also
  carries the visitor's **`navigator.userAgent`**. No global error handler is installed, so your
  own scripts' exceptions are never captured. No breadcrumbs, no session replay.

**The visitor's approximate location never leaves our own origin.** The loader imports
`https://sahajatlas.com/geo.js` beside the widget: Cloudflare, which serves that origin, reads a
town, a country and a point off that request, and our Worker answers with them, sent
`private, no-store`. No third party is asked, nothing is stored, and the widget sends them on
nowhere: they pick "classes near you", put the visitor's country first in the country list,
order the share targets, and name a town to recover to when a link is dead. If the module
fails, the widget simply has no guess. **An IP is personal
data in the EU**; it reaches only the server that already answers the widget's own scripts.

**The captcha talks to Cloudflare from a frame, not from your page.** The Turnstile challenge
gating every form is a small frame served from `cloud.sydevelopers.com`, and that frame's document
makes the requests to `challenges.cloudflare.com` — so Cloudflare sees the visitor's IP but not
your page, and no script of Cloudflare's runs in your document. The frame's URL carries your
page's **origin** — scheme, host and port, never a path — because that is the one window it hands
its token to. It mounts with the interface, whether or not the visitor opens a form.

**`map=false` removes the Mapbox flows too** — tiles, the header's place search (which sends the
visitor's typed query to Mapbox, with the map centre to rank against, the ISO code of the country
they are browsing, and — while the map still shows a continent or more, where its centre says
nothing — an instruction for Mapbox to rank by the visitor's own IP instead), and the map-load
telemetry — along with the two `mapbox.*` storage keys. That is the only switch for them, since
they are Mapbox's own behaviour, not ours.

**The add-a-class and correction panel is the exception, and only on a visitor's action** (#147).
Placing a class needs an address Mapbox can find, so a visitor who opens that panel and types an
address sends the query to `api.mapbox.com`, biased toward the place the panel opened over, along
with the search library's own usage events to the same host. Picking an address then draws a small
map under it — tiles from `api.mapbox.com`, Mapbox's map-load telemetry, and the two `mapbox.*`
storage keys — carrying the pin the visitor places on the venue, because a street address is often
tens of metres from the door. Nothing is sent until the visitor opens the panel and types.

That field also offers **buildings by name** — "Vancouver Central Library" — beside the street
addresses, since Mapbox's address data holds no landmarks. Those suggestions come from a second
Mapbox search service on the same host, so no host policy changes; picking one looks the
building's address up again with the address service, and that answer is what is submitted — the
street it stands on, where Mapbox knows no numbered address for it. The building's name also fills
in the venue's name field where the visitor left it empty, and is sent with the class like
anything they type there, which they can edit. The class's map point is the pin, as for any
address. Nothing else from the building search is kept, sent to us, or stored in the browser.

Three things a visitor can send us on purpose, all on submit and never in the background: a **class
registration** (their name, email and any organiser questions), a **report about an issue** (their
message), and a **new class or a correction to one** (the class's details, which a manager may
publish, plus the sender's email and their note). A report and a class submission also carry the
page the visitor was on, with its query string and fragment stripped, the atlas view and its
language, and the browser's user agent. A class submission is kept until a manager accepts or
declines it, and deleted once it is decided and 30 days old; one the spam filter refused is deleted
after 90 days. All three go over HTTPS to SahajCloud. None is stored in the browser.

One thing the widget itself sends in the background, about your page rather than your visitor:
the **embed report** described under [what the loader reports back](#what-the-loader-reports-back)
— your origin and path, the address and language of each page
[your site names in another language](#naming-your-pages-in-other-languages), and a few facts
about how the widget is mounted. Its _body_ carries nothing about the visitor: no identifier, no
location, and none of your query string bar a WordPress `?p=<number>`. Like any request, it still
carries the visitor's IP and `User-Agent` as headers, which no client-side code can suppress — unlike the crash reports above, which put the
user agent in the payload deliberately.

A mobile app's map sends [the same report about our own page](#what-the-page-reports-back).

## Updates and caching

**The embed is evergreen, and there is no version to pin.** `auto.js` is served unhashed from
our origin and updated in place, roughly daily, so every host serves the current build.
[`CHANGELOG.md`](../CHANGELOG.md) is written for embedding sites and records what you can
observe — parameters, origins, CSP, visible behaviour.

**We serve all three root files with `Cache-Control: public, max-age=0, must-revalidate`**, so
a browser always asks before reusing one. That is deliberate, and it is the contract: the files
are unhashed and mutable, and they import content-hashed chunks by name. `geo.js`, the visitor's
own location, is `private, max-age=0, no-store`.

- **Don't cache `auto.js`, `loader.js`, `embed.js` or `geo.js` at your edge.** A stale copy held by a proxy
  or service worker will ask for chunk filenames the CDN no longer serves, and those 404s kill
  the widget with no fallback. Let it revalidate. The hashed chunks underneath it are immutable
  and safe to cache hard.
- **A page already open when we deploy keeps working, for a week.** A deploy serves its own
  chunks and the ones the deploy before it served, so a page that loaded `embed.js` yesterday can
  still fetch the chunk names that build asked for. Nothing here is yours to configure. Two
  limits are worth knowing: a page open for longer than a week can still lose a lazy chunk, and
  for a few seconds after a deploy the two halves of our own CDN can disagree. In both cases the
  widget shows an error panel in the part that failed, and a reload fixes it.
- Because there is no pinning, a breaking change is a change you receive. The changelog is the
  channel — if you need advance notice for a large deployment, say so to the maintainers rather
  than pinning a URL.

## Migrating from the old `<sahaj-atlas>` element

The element and all nine attributes are gone. Most became query parameters, the rest moved to
your client record or were removed (see [Parameters](#parameters)). The reason is about your
platform, not our taste: WordPress strips `<script>` (and unknown attributes) from saved content
for anyone below Administrator, and for **every** Site Administrator on multisite, while Wix
supplies a bare script URL and its own attribute panel. One mechanism on the URL works
identically on all of them, and the only thing a sanitizer can now destroy is the whole snippet —
a failure you can see.

```html
<!-- before -->
<script type="module" src="https://sahajatlas.com/embed.js"></script>
<sahaj-atlas api-key="…" map="false" locale="fr"></sahaj-atlas>

<!-- now -->
<script type="module" src="https://sahajatlas.com/auto.js?key=…&map=false&locale=fr"></script>
```

Three things to check when you migrate:

- `api-key` became **`key`**.
- `base-path` became **`home`** (briefly `atlas`, still read as a deprecated alias), and a route on
  the page's URL no longer replaces it: that says where the visitor is.
- `analytics`, `geolocation`, `error-reporting`, `name`, `primary-color`, `secondary-color` and
  `mount` no longer exist. A leftover value in your URL is ignored rather than misread.

## Troubleshooting

| Symptom                                                                      | Likely cause                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ---------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Nothing renders, a 404 for the script**                                    | The filename is `auto.js`. `embed.js` exists but is the widget the loader fetches, not the file you install.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| **"Not set up correctly" / configuration error**                             | The parameter is `key`, not `api-key` (renamed when configuration moved onto the script URL). The loader logs an error naming it. Otherwise the key is wrong, revoked, or not yet issued.                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| **Nothing renders, no console error, script loaded fine**                    | The element is inside something hidden when the page loads — a closed tab, an accordion, `display: none` — and the widget waits for it to be shown before it loads.                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| **Console: "the embed script is on this page more than once"**               | Exactly that. Only one widget runs per page, so the second copy renders nothing and its settings are ignored. Remove the extra script tag.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| **Text is in your own font, and the search field offers no places**          | `style-src 'unsafe-inline'` is missing from your CSP. The console says `Refused to apply inline style`, and the violation reports name **`style-src-elem`**. The field keeps its box — it falls back to a plain text input — and the rest of the interface keeps its styling, since the widget's own sheet is not governed by `style-src`.                                                                                                                                                                                                                                                                                                      |
| **Labels are English on a non-English page**                                 | Either `connect-src https://cloud.sydevelopers.com` is missing, or that language is not switched on in the CMS. The widget carries English compiled in, so this is what a blocked or unavailable language looks like — ask us to enable the language you need.                                                                                                                                                                                                                                                                                                                                                                                  |
| **Widget loads and styles, but shows an error instead of any events**        | `connect-src https://cloud.sydevelopers.com` is missing.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| **The map area is blank or grey**                                            | `worker-src blob:` (Mapbox starts its worker from a `blob:` URL), or `api.mapbox.com` missing from `img-src`/`connect-src`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| **The map renders but has no pins**                                          | `img-src data:` — the pins are inline SVG rasterised from a `data:` URI.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| **Country flags are missing, everything else fine**                          | `img-src https://sahajatlas.com`, the origin you already load the widget from. Cosmetic. A policy written before #418 may still list `react-circle-flags.pages.dev`; that entry does nothing now.                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| **Registration says it couldn't load the security check**                    | Browsing still works; only registration and reports pause. Read the browser console, which names both fixes. If the browser also logged a refused frame, your CSP is missing `frame-src https://cloud.sydevelopers.com`; otherwise your page's domain is not on your client record — ask us to add it. The form's Try again mounts a fresh check, so a slow network recovers without a reload.                                                                                                                                                                                                                                                  |
| **The widget's route never appears in the address bar**                      | The document refuses `history.replaceState` — most often `file://`. The widget detects that and routes in memory.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| **A button or a calendar row does nothing, in an iframe**                    | The frame is sandboxed without `allow-popups`, so a `target="_blank"` link cannot open. Two places need one: "Expand map", and the "Add to calendar" rows that open a page — Google Calendar, Outlook.com, Office 365 and Yahoo. It fails silently, with nothing in the console. Add `allow-popups`, or drop `sandbox`.                                                                                                                                                                                                                                                                                                                         |
| **Apple Calendar does nothing, with `allow-popups` set**                     | That row opens a `webcal:` address the operating system handles, not a page, and a sandbox may refuse a protocol handler whatever flags it carries. There is nothing to add: drop `sandbox`, or tell your visitors to use the last row and open the file themselves. Google Calendar, Outlook.com, Office 365 and Yahoo are ordinary links and need only `allow-popups`.                                                                                                                                                                                                                                                                        |
| **A Download does nothing, in an iframe**                                    | The frame is sandboxed without `allow-downloads`. Two controls build a file in the browser and hand it over as a download, which a sandbox refuses, silently like the popup above: "Add to calendar"'s **last** row, "Download .ics file", and the QR poster's Download. The five calendar rows above the last one, and the code the poster draws, are unaffected. Add `allow-downloads`, or drop `sandbox`.                                                                                                                                                                                                                                    |
| **The script's `atlas=` is ignored, or logs a warning**                      | `atlas=` on the script is the deprecated name of `home=`: it still works, and warns once. Rename it. A page's own `?atlas=` is a different thing: it says where the visitor is, and never changes the home view. That is intended — see [`home`, and how the route is chosen](#home-and-how-the-route-is-chosen).                                                                                                                                                                                                                                                                                                                               |
| **Sharing offers no link**                                                   | The same memory-routing mode, on a page with no canonical atlas URL to offer instead.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| **The expanded map covers your header**                                      | The widget did not find it. State where it ends with `--sahaj-atlas-header` on `<sahaj-atlas>` or an ancestor — see [the expanded map](#the-expanded-map).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| **The widget looks wrong on your site only**                                 | Not a selector of yours — the shadow root stops those. Look instead at an inherited property the widget does not restate on its own root, or the `sahaj-atlas-fonts` `<style>` missing from your `<head>` — or sitting there inert, which is what a `style-src` without `'unsafe-inline'` leaves behind. See [what the widget does to your page](#what-the-widget-does-to-your-page).                                                                                                                                                                                                                                                           |
| **It broke after working yesterday**                                         | The embed updates in place. Check [`CHANGELOG.md`](../CHANGELOG.md). Then look for a cached `auto.js`, `loader.js` or `embed.js` at your edge requesting chunk names that no longer exist.                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| **Console: "could not find a place to render"**                              | The snippet is in `<head>`: add an empty `<sahaj-atlas></sahaj-atlas>` where the widget should appear, or move the snippet into the body. `async` and `defer` are fine on a snippet in the body — the loader waits for your page either way. **Or the snippet is no longer on the page** when the loader looks, which is after your page finishes parsing — a tag something removed, or replaced wholesale. Every setting rides on that tag's URL, so this comes with **"no `key` parameter on the embed script URL"** beside it, and adding the element alone then gets you the configuration-error screen instead. Leave the tag where it is. |
| **Nothing renders; console: "Cannot use import statement outside a module"** | Something loaded `loader.js` or `embed.js` as a plain script. Install only `auto.js`, which loads the rest itself. If your tag already names `auto.js`, a cache at your edge is serving an old copy of it — let it revalidate (see [Updates and caching](#updates-and-caching)). None of the widget runs in this state, so this browser error is the only report you get.                                                                                                                                                                                                                                                                       |
| **Console: "could not find the auto.js script tag"**                         | An optimizer combined or inlined `auto.js` into another file, so no `<script>` on the page names it any more, and the loader finds its settings by that name. Exclude `auto.js` from minifying, combining and delaying, and from any filter that rewrites script tags.                                                                                                                                                                                                                                                                                                                                                                          |
| **Console: "could not load the widget"**                                     | The loader ran, but `embed.js` or one of its `assets/` chunks did not load — the error printed with it names the URL. Look for that request in the network panel: a blocker, a CSP rule, or a stale copy cached at your edge (see [Updates and caching](#updates-and-caching)).                                                                                                                                                                                                                                                                                                                                                                 |
| **The widget shows an error after the page is translated**                   | A translation plugin rewrote the widget's text in the browser and ignored its `translate="no"`. Add `sahaj-atlas` to the plugin's excluded elements — see [the widget follows your page's language](#the-widget-follows-your-pages-language).                                                                                                                                                                                                                                                                                                                                                                                                   |
| **Console: "no `key` parameter on the embed script URL"**                    | The query string is missing or was stripped. Some page builders drop everything after `?` from a script URL — if so, that platform cannot host the widget this way. Talk to the maintainers. The snippet having left the page reads the same way, since the settings go with it — see the row above.                                                                                                                                                                                                                                                                                                                                            |
| **The widget only appears when you scroll to it**                            | Intended. The loader defers fetching the widget until it nears the viewport. A below-the-fold widget therefore costs visitors nothing until they reach it.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |

If none of these fit, the widget's own **Report an issue** form (offered on most error
screens) reaches the maintainers with the failure
already attached. The form is managed in the CMS, so where the maintainers have not set
one up it is absent everywhere — write to them directly instead.
