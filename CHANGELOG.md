# Changelog

All notable changes to the Sahaj Atlas widget, in [Keep a Changelog](https://keepachangelog.com/en/1.1.0/)
format. This project follows [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

**This file is written for the sites that embed the widget.** It records what a host can
observe — the snippet and its parameters, the origins the widget contacts and the CSP
those need, and visible behaviour. Internal refactors, CI and documentation are
deliberately left out; `git log` has those.

**Deployment is evergreen and there is no release process.** `main` deploys to
`sahajatlas.com`, roughly daily, and every embed serves that build — hosts embed from our
server rather than consuming a package, so there is nothing for them to upgrade and no
version for them to pin. `package.json` carries a version so this file has something to
organise entries under; it is a marker, not a contract.

Entries reference the pull request that landed them.

## [Unreleased]

`package.json` carries `0.9.0`. This is the first tracked version, so the entries below
cover everything a host would notice since the widget was first deployed.

### Removed

- **`filters=panel` is gone, and the parameter with it.** ([#738]) The side panel that held every
  filter question open on the inline map's right is removed; the Online, When and Class language
  buttons above the map ask those questions on every embed. A script still sending `filters=panel`
  shows the buttons, and nothing else changes for it.
- **The settings button is gone, and the atlas picks its language and colours itself.** ([#588]) The cog
  over the map, and the strip under a map-less embed that held it, are removed — a map-less embed
  gains that 48px of list. The language follows your page's `<html lang>`, as it already did by
  default, and a visitor can no longer switch it. The colour scheme follows the visitor's
  operating-system setting, live (see `theme` under Added). "Report an issue" is still offered on
  error screens.
- **The widget no longer writes `?locale=` to your page's URL.** ([#588]) It still reads it, ahead of the
  script's `locale`, so a link naming a language keeps working. `atlas` is now the only parameter
  the widget writes.
- **The widget no longer stores `atlas.theme` in `localStorage`** ([#588]), nor reads the legacy `theme`
  key, so it stores nothing of its own under your origin but a session flag. A visitor's old
  `atlas.theme` entry stays until their browser clears it, unread.
- **The widget no longer contacts `ipwho.is`.** ([#525]) The visitor's approximate town and
  country now come from the widget's own origin: the loader imports
  `https://sahajatlas.com/geo.js`, which Cloudflare answers from the request itself, so no third
  party sees your visitor's IP. Your CSP's `script-src` already covers it. Nothing breaks if
  `connect-src` still lists `https://ipwho.is`; you can remove it. `geo.js` is sent
  `Cache-Control: private, max-age=0, no-store` — don't cache it at your edge.
- ⚠ **BREAKING: `sahajatlas.pages.dev` is no longer a supported origin.** ([#283]) Load the
  script from `https://sahajatlas.com`, the one origin that serves the bundle. If your snippet's
  `src`, or your CSP's `script-src` and `font-src`, name the `pages.dev` host, point all three at
  `https://sahajatlas.com`. The guide used to offer that host as a second origin and no longer
  does. ⚠ **The old host is gone, not redirected**: the project behind it was deleted on
  2026-10-30, and Cloudflare reserves no released `pages.dev` name, so anybody can claim it now.
  A snippet or a CSP that still names it trusts whoever does: a third party, not us.

- ⚠ **BREAKING: the `sahaj-atlas-style` style tag is gone.** ([#236]) The widget's stylesheet
  moved into its shadow root, so there is no longer a `<style>` element in your `<head>` to
  carry that id, and `document.querySelectorAll('style#sahaj-atlas-style')` returns nothing.
  `docs/embedding.md` had published the id as stable "precisely because host sites key off
  them", so this is a break even though no known embed uses it. `sahaj-atlas-fonts` is
  unchanged and stays in your document — a `@font-face` registered inside a shadow root is
  never applied. If you were keying off the style id, the root is reachable as
  `document.querySelector('sahaj-atlas').shadowRoot` and we would rather publish a supported
  way to do what you needed.

### Changed

- **A country's outline is a clean line, even when the map is zoomed out.** ([#771]) The soft glow
  round every outline is gone, and a country is drawn with a simpler coast, so places with many
  islands, such as western Scotland, no longer fill in. The simpler coast is a few more requests to
  `api.mapbox.com`, which the CSP already allows. ⚠ **The line is no longer exactly the border the
  basemap draws**, which [#628] said it was, nor the edge of the fade, which still follows the exact
  coast: as a visitor zooms in, the line cuts across some small bays before it disappears.
- **A country's or state's outline, and the fade round it, disappear as the map zooms in on a city.**
  ([#771]) Both are gone from zoom 10, on every page, so a state's simplified line no longer cuts
  across streets and water close in. A page that opens closer than that shows neither.

- **A page in a language other than English fetches its classes, places and copy once, not twice.**
  ([#768]) An embed opening in, say, German asked SahajCloud for the class feed, the place tree and
  the widget's own copy in English first and then again in German — three extra requests per page
  view, two of them the largest reads the widget makes. It now asks for each in the language the
  page opens in. If SahajCloud's language settings cannot be read, the page stays in its language, and
  if a language's copy cannot be read, the whole widget shows English rather than a mix. While the
  copy loads, dates and `lang` are already in the page's language. An English page is unchanged, and
  there is no parameter, origin, CSP or Permissions-Policy change.
- **The note above an empty result list no longer names a distance.** ([#766]) A search with
  classes found but none close by read "No classes within 300 km." for every visitor, while each
  result beside it states its distance in miles for a visitor in the US or the UK. It now reads
  "No classes nearby.", and "Show distant classes" under it still reveals the rest. How close a
  class has to be to count is unchanged — 300 km, or 150 km across a border from the searched
  country. The sentence reads in English in every language until SahajCloud's next sync translates
  it. No parameter, origin or CSP change.
- **A button that shows only an icon names itself, and a notice holds its own next steps.** ([#749])
  Pointing at or focusing an icon-only button (Back, Close, Filters, the calendar's arrows, the × on
  a notice or on a chosen filter) shows its name in a small label beside it. Escape closes an open
  label first, so closing the map under one can take a second press. A notice's next steps ("Try
  again", "Report an issue", "Online classes", "Call Anna (+44 …)") are links inside the notice,
  an empty or failed panel's notice sits at the top of its panel (it was centred on a class page,
  the calendar and the filters), and "No classes within 50 km" also offers the online classes. A
  menu's rows are 48px tall on a touch screen (were 36px), and a chosen filter's chip has the 8px
  corner of every other chip. The first load is about 8 KiB heavier. Six of these labels read in
  English in every language until SahajCloud's next sync translates them. No parameter, origin or
  CSP change.
- **A `?locale=` on your page's URL no longer outranks the script's `locale` when it names a
  language you did not list.** ([#739]) A page pinned to `locale=fr` stays French under `?locale=de`;
  one listing `locale=fr,de` opens in German. Without a script `locale` it still wins as before.
- **The widget reports your page's own language, never a visitor's.** ([#739]) The `locale` in its
  report and readiness marker is your `<html lang>` where your `locale` lists it, else the first
  listed, where it used to follow a visitor's `?locale=` or language button. SahajCloud files your
  page under it, so a change to your `locale` list counts from the next page view.
- **Where one filter empties a list, it offers one way out.** ([#736]) With a single answer chosen
  and no class matching it, the list and the filters' foot offer only its removal ("Remove Japanese
  (49 classes)"), not Clear filters beside it, which did the same thing.

- **A filter narrows the page you are on, and never takes the place away.** ([#731]) Choosing a
  filter on a place page keeps you there — `/gb/london?time=evening` — and lists the matching
  classes in that place, nearest its centre, under the same heading and Back; Clear brings back its
  places. The world list does the same, nearest the visitor. The place toggle beside the filter
  buttons and the Place question in the filters panel are gone, so there is no way left to switch
  a place off without leaving it. `/search` now means a searched point only; an older
  `/search?region=…` link opens that place's page with its filters, or the world list where the
  place is gone. A filtered page's Calendar keeps its filters.

- **The phone layout is more compact.** ([#727]) The map strip above an inline list is shorter on a
  small phone, a little over a quarter of the screen's height instead of a third, between 160px and
  320px. On the expanded map, the list's lower stops always leave at least 160px of map, on a short
  screen or a phone on its side too, so the map's own controls, "Close map" among them, stay in view
  there, and the floating "Show map" button shows only once the list is raised all the way. The
  "Classes near" suggestion under the search box is no taller than its one line of text. No
  parameter, origin or CSP change.
- **A narrow inline atlas leads with its place search.** ([#725]) Under 728px of widget width, a
  page with a place search shows the search first, then the Calendar and Filters buttons, then
  the map strip, then the classes (was the map strip, the buttons, then the search). On every
  narrow page the buttons sit above the map. The search field's hint text now shrinks, down to
  12px, where it would not fit the field, so a narrow phone shows it whole
  (Kannada's was cut short); typed text keeps its size. No parameter, origin or CSP change.
- **A place's row in a list shows its subtitle again.** ([#721]) A line under the name gives the
  place's other name or the towns it covers, as SahajCloud records it: Ontario lists "Peel Region"
  over "Mississauga, Brampton". A place with no subtitle shows just its name, as before. No
  parameter, origin or CSP change.
- **The Language filter is now named "Class language", and shows only where there is a choice.** ([#706])
  Where every class the visitor is looking at is held in one language, as across Australia, the
  button is left out, and so is the question in the Filters panel. A language already chosen keeps
  it there, so it can be undone. Past two languages the button reads "Class languages (3)". Same
  timing note as [#566]. No parameter, origin or CSP change.
- **A state's page opens on its classes rather than the whole state.** ([#705]) The map fits the
  classes in the state with some room round them, so one whose classes sit in one corner opens
  closer, and its outline can run off the map. A city's page leaves slightly more room than it did,
  and a country still opens whole.
- **A `lab()` background on your page now sets the atlas theme.** ([#693]) `theme=auto` reads the
  colour painted behind `<sahaj-atlas>`; a page writing that colour as `lab()` was unreadable and
  fell back to the visitor's operating-system setting. It now picks the nearer theme, as an
  `rgb()` or `oklch()` page already did. No change where the background is an image, a gradient,
  or any other form.
- **The inline atlas leaves more room between its list and its map.** ([#695]) Side by side they
  sit 24px apart (was 12px), and 48px apart once the widget is 1024px wide. They sit side by side
  from 728px of widget width (was 720px), so neither column narrows below 352px. Where your page
  runs the widget to the window's edge, the side spacing crosses at that same width: 16px below it,
  24px from it (was 720px).
- **Your page's address no longer changes when the atlas opens on a home region.** ([#666]) The
  embed now has a **home view**, which your page's own address shows, in both routing modes, and
  nothing is written to the URL or the history. A page at `sahajayoga.nl/locatelessons` used to
  become `/locatelessons/nl` on load, and query mode gained `?atlas=/nl`. The home view is the new
  script parameter **`home`**, else your client record's home region, else the world list. It is
  fixed for the embed: a route on the page's own `?atlas=` says where the visitor is, and never
  changes it. Wherever the home view is not the world list, the world list is `?atlas=/world`
  (`/world` under `routing=path`), and `world` can no longer be a place's name. An old address that
  spells the home view out opens the same view and is replaced by your page's own. The
  same mapping holds in an iframe and on the standalone page, and nothing redirects at load. Where
  the SEO endpoint is read for such a client, `?route=/` answers the home view and `?route=/world`
  answers the world document.
- **`atlas` on the script URL is deprecated: use `home`.** ([#666]) It still works and means the
  same as `home`, and the loader logs one console warning that names the replacement. A script
  with both gets `home`. A host that passed its own page's route (one page per route) should drop
  it: the home view is one value for the whole embed.
- **`routing=path` with no `base` is deprecated.** ([#666]) It still works as before: the prefix
  comes from the canonical embed on your client record, which serves only the one page on the one
  host it names, and the widget waits for the record before drawing anything. It now logs a console
  warning asking you to add `base` (under Added), and the fallback will be removed.
- **A class not held in your visitor's language says so, and its text is marked with the language
  it is in.** ([#669]) Where a class is not offered in the language your page is read in, a faded
  line under "About this class" says so, above the description — which is the organisers' own
  text, in their own language, and now carries a `lang` attribute naming it. The building's name
  and the room do too. The title is unaffected: on such a read it is composed in your visitor's
  language already. A class whose organisers wrote no description of their own now reads a general
  one, in your visitor's language, where it showed no About section at all. Same timing note as
  [#566], since the new sentences are served from our CMS rather than compiled in. "Report
  incorrect class details" offers no name or description field on such a class, so a correction
  cannot overwrite another language's text. No parameter, origin or CSP change.
- **Three sentences read more clearly.** ([#662]) Past two answers, the When and Language filter
  buttons name the filter with the count — "When (3)", "Languages (3)" — where they read
  "3 timings" and "3 languages". The consent line under the sign-up fields now says "follow-up
  messages about this and similar classes", where it said "follow up messages about this and
  similar events"; what a registrant agrees to is unchanged. Same timing note as [#566], since the
  copy is served from our CMS rather than compiled in: English takes the new wording as the CMS
  takes the change, and the other languages follow as each one's translation of these sentences is
  updated. No parameter, origin or CSP change.
- **A class's share links and QR code point at your page.** ([#660]) Where your page carries the
  route, Share, Copy link, the printable QR code and the link on the registration confirmation
  now open the class on your site, even when another site is its canonical page. Before, they
  named the canonical page wherever there was one. A page inside a site builder's frame (a Wix
  HTML embed) still gets the canonical page, since its own address is the frame's, and so does a
  page whose own router drops `?atlas=`. Your page's other query parameters ride along, as they
  already did for a class with no canonical page.
- **The inline widget keeps 16px clear of what follows it**, as it keeps 24px above it ([#660]),
  so a map at its foot no longer meets your footer edge to edge. A frame, and an element you give
  a height it cannot grow past, get neither.

- **A class's row names only the place parts a visitor needs, and leaves out what the page names.**
  ([#645]) A row reads the building (or the street), town, state and country, the building even
  where the class's title names it too. On a city, state or country page it drops that place and
  every place above it, so a London page's rows show only the building or street, or that and the address's own town where it is not the page's city ("The Hut,
  Chelsea"). A place page's own filtered list does the same. An online class
  reads "Hosted from" its town and country. The class page leads its place with the building and
  the room (no longer prefixed "Room:"), with the full address faded under them (the street leads
  where there is neither); the address now ends with the state and country, and Copy and the
  calendar download carry it whole.
- **The view you open the atlas on has no Back button.** ([#620]) It is the place your page chose
  — your `atlas` default, or your home region — so Back there led out of it, to its country or the
  world list. Every view a visitor reaches from it still has one, and so does a view a visitor's
  own link opened. The heading left out under your own `<h1>` follows the same rule, so a
  visitor's link to another view now shows it.
- **An embedded atlas picks light or dark to match your page.** By default (`theme=auto`) it now
  reads the colour your page paints behind `<sahaj-atlas>` and takes whichever of its two themes is
  nearer, so a white page gets the light atlas whatever the visitor's system setting. It reads the
  page again when your site restyles anything the atlas sits in, as a site's own dark mode does.
  Where it cannot read one colour — an image or a gradient behind it, or a colour written in a
  form it does not parse — and in an iframe, which cannot see your page, it still follows the
  visitor's system setting. `theme=light` and
  `theme=dark` still force one.
- **A class card's language chip names every language the class is held in**, the visitor's own
  included. It is left off only where the class is held in the visitor's language alone.
- **Online classes are headed "Online meditation classes in …"**, naming the place, or "Online
  meditation classes" where none is chosen. The rows that lead to them still say "Online classes".
- **The registration form says why it refused a name**: that it holds something other than
  letters, spaces, hyphens, apostrophes and full stops (a number included), or that it is too
  short. Letters in any script are accepted now — a name written in Cyrillic or Devanagari, or
  "O'Brien", was refused before. A name of two characters passes now, as many Chinese full names are; it needs a letter.
- **"Close map" is a round × in the expanded map's top-right corner.** ([#610]) It used to be a
  pill floating at the bottom of the map. Hovering it shows its name. The filter buttons move to the
  top middle of the map, and Clear shows a funnel, so it no longer looks like a close button.
- **"Online" shows a small switch,** ([#610]) over the map and in the embed's toolbar, so it reads
  as on or off at a glance.
- **On a phone, a short list stops at its last row.** ([#607]) A country, region or area page, the online
  classes and search results used to open the bottom sheet at the same third-height stop whatever
  they held, so a page with two or three rows sat over a blank band of sheet. The sheet now opens
  where the last row ends, and the map gets the rest of the screen. A list longer than that stop
  opens at it as before and scrolls inside the sheet, so the map keeps its share above it. The first
  screen, classes, the calendar, the forms and computers are unchanged. No parameter, origin or CSP
  change.

- **The inline atlas keeps clear of your header and, where your page gives it no room, of the
  window's sides.** ([#603]) It leaves 24px above itself, and where its element runs to the window's
  edge it keeps 16px off the sides on a phone and 24px on a wider page. A page that pads its own
  content, or the element itself, sees no change at the sides. A frame gets no space above, and
  nor does an element you give a height it cannot grow past.
- **The inline atlas grows no wider than 1280px (was 1440px), and its map fits on one screen.**
  ([#603]) Beside a list, the square map is capped below your header, the heading and the filter
  buttons, and at three quarters of the screen's height, so "Expand map" is in view where the
  widget starts at the top of the page; the list takes the width the map leaves. Beside a class
  the map keeps its width and gives up height instead, so Register and the actions under it stay
  in view and the class's column does not change width as it arrives.

- **More separate cluster bubbles show on the map at once.** ([#591]) Classes now merge into one
  bubble only when they sit much closer together on screen, so neighbouring towns stay apart until
  the map is zoomed further out. Bubbles that sit close may now touch. No parameter, origin or CSP
  change.

- **The calendar's week has its own URL: `/calendar/week`.** ([#579]) The month stays `/calendar`.
  Each view is now a distinct, indexable address instead of one route with a `?view=week`
  parameter on it, so a search engine can list the week and a visitor can link straight to it.
  **The old spelling keeps working**: `/calendar?view=week` still opens the week, and the widget
  rewrites it to `/calendar/week` in your page's URL the first time the visitor navigates inside
  it — so a saved link, a shared URL, or an `atlas` attribute carrying it behaves as before.
  Update yours when convenient. Which week is still a parameter (`?week=2026-12-29`): the
  segment names the view, the parameter names the date. If you rewrite, match or log widget paths
  in `routing=path` mode, `week` joins the reserved segments that never name a place, so
  `/calendar/week` is the calendar and not a region called "week". No parameter, origin or CSP
  change.

- **A few sentences read the same wherever they appear, and say "class".** ([#566]) The widget's
  copy held several near-duplicate sentences, one per screen; each pair is now one sentence, so a
  form's email error, its security-check messages and the "see other classes nearby" link read
  alike on the report form and the registration form. Visible changes: "Show distant events"
  becomes "Show distant classes"; a class that cannot be joined says "This class can't be joined
  right now"; the filters' own footer says "No classes match your filters"; the link out of a
  class that is full or over reads "See other classes nearby"; a registration form asks you to
  "Choose your first class"; and the line under a disabled Register button no longer repeats the
  message already shown above it.
  Two notes on timing, since the copy itself is served from our CMS rather than compiled in: a
  reworded sentence reaches English as the CMS takes the change, and **the other nine languages
  keep their current wording for those sentences until a translator updates them** — the meaning
  is unchanged in each case. Nothing changes about the snippet, the parameters, the origins the
  widget contacts, or your CSP.
- **Touch-sized controls appear only where the tap areas do.** ([#560]) Buttons, fields and
  toggles draw at their 44px touch size only on a touch-only screen,
  `(hover: none) and (pointer: coarse)`, the same screens that get the invisible tap areas. A
  device whose main pointer is coarse but which can also hover, such as a tablet with a mouse,
  now gets the mouse-sized controls. Phones and desktops are unchanged. No parameter, origin or
  CSP change.
- **Near me and the map's find-my-location button share one request.** ([#556]) A position found
  through the filters' Near me now shows on the map's button too, and a refusal shows only on
  the control that asked. On a registration form, the line under Register asks for the security
  check as soon as Cloudflare does, rather than after a fixed wait. Escape and the phone sheet's
  header now agree on whether the sheet is collapsed, and on a phone, Escape back to the previous
  page no longer drops the sheet to its peek half a second later.
- **Searching a place the atlas already has a page for opens that page.** ([#555]) Picking a
  country, region or town from the search field opens its own page, with the filters and sort
  carried across. A neighbourhood or postcode opens the town it sits in. A place with no page, or
  none holding a class that passes the filters, still lists the nearest classes as before. The map
  moves to the place that opens; a place holding only online classes, which has no area of its own
  to show, moves to the nearest surrounding area rather than leaving the map where it was.
- **The calendar is the widget's own, with a Week list, and names each class.** ([#538])
  - **Switch:** Month | Week | List at every width. List leads back to the place's own page, and a
    place page's **Calendar** button opens the calendar scoped to that place, named at its top.
  - **Week:** the next seven days, each under its date ("Friday 13 Nov", with Today or Tomorrow
    beside it), each class by name with its time in the visitor's own format ("17:45–18:45" in the
    UK, "5:45 – 6:45 PM" in the US), its town, and an Online chip for an online class. The arrows
    step a week, and a link to a past week opens on today's. A dates filter narrows the Week as it
    does the Month, and survives switching between them. On a computer the Week keeps the side panel, so the map stays in view; the hour-by-hour week grid
    is gone.
  - **Month:** on a computer, a box per class ("18:30 Bath", or "Online"), the name on hover, and
    "+ 3 classes" on a busy day, which opens the Week from that day. On a phone, a dot per class
    (online in the class card's colour, a plus past three) and the chosen day's classes listed
    below it.
  - **Your root font size no longer shrinks the calendar.** It was the one part of the widget
    sized in `rem`; with its third-party grid gone, a theme that sets `html { font-size: 62.5% }`
    renders it at the same size as the rest.
  - The view rides inside `atlas` (`/calendar?view=week&week=2026-12-04`), so a host's page writes no new
    parameter. No origin, CSP or permission change.

- **"Add to calendar" on the registration confirmation spans the panel, in your second brand
  colour.** ([#549]) It was a narrower button in the first brand colour. Its menu of calendars
  is unchanged and still opens under the button's start edge.
- **On a computer the filters are three buttons over the map: Where, When and Language.** ([#542])
  Wherever the panel sits beside the map (from 768px of widget width) they sit at the top right
  of the map, wrapping where it is narrow, and the full-width calendar (its Month)
  carries them in its header, instead of a Filters button. Each opens a small menu with the same
  questions and live counts as the phone's filters, and a tap applies at once. A button with an
  answer fills and names it ("Tue · Evening"), and Clear leads the row; on a place page, Clear goes
  back to that page. The list shows no filter tags beside them. Narrower widgets, a map-less
  widget's list, and phones keep the Filters button. While the buttons show, the map's own
  find-my-location button steps aside for Where's Near me. The map's credits button now sits
  under the map's buttons rather than beside them. Escape in any open menu or popover now closes
  only that menu, not the panel behind it; pressed anywhere on your page outside the widget it
  reaches you untouched, as before. Nothing changes in the snippet or the CSP.
  A list the filters empty says "No classes match your filters." in one line, then offers the one
  removal that brings classes back ("Remove Monday (3 classes)") and Clear filters as links, the same
  on every list. A searched place's list ends on "4 more classes in this area. Clear filters"
  when the filters hide in-person classes around it.
- **A class's Share, Directions and Contact act in place, and Register follows them.** ([#540]) Share
  opens the device's own share sheet, or a popover of the region's networks, each named, ending
  in Copy link; it no longer opens a Share panel, and a class with no link to share has no Share
  button. Directions opens a menu of map services ordered for the visitor's region (Yandex,
  Kakao, Amap or Baidu join Google Maps, Apple Maps, Waze and OpenStreetMap), and Contact a menu
  with the host's number, WhatsApp and Copy number, on every device. A link ending in `/share`
  opens the class itself. No parameter, origin or permission changes: Copy number uses the same
  `clipboard-write` as Copy link.
- **The first screen opens on its title, the search, and one way to classes near the
  visitor.** ([#531]) "Free meditation classes" heads it, and the search, which reads "Enter your
  city or postcode" on every page, spans the panel. Under it, "Classes near Prague ›" (the visitor's
  guessed town, with an × to remove it) or "Classes near me ›" (which asks for their location)
  opens classes near them, and their country leads the country list. The line also shows on
  other countries' pages. No parameter, origin or permission changes: "Classes near me" asks for
  the same `geolocation` the map's own button does. The widget now waits for `/geo.js` before it
  first draws, for at most 1.5 seconds, so nothing reorders once it is on screen.
- **The sign-up form opens nearly full height on a phone, with Register always in reach.** ([#529])
  The class summary leads, the next date is already chosen in a dropdown, and one full-width
  Register stays at the bottom of the screen, saying why while the security check runs. A
  mistyped email is flagged on its box as soon as the visitor leaves it. The confirmation names
  the date and the email address, keeps Add to calendar, and offers "Invite a friend along" open.
- **A class's photos show as a grid instead of a slideshow.** ([#530]) They sit in two columns
  below the description, each at its own shape with rounded corners, and nothing moves on its own.
  Tapping one still opens it full screen, where arrows, the arrow keys and a swipe step through
  the rest. The full-screen view no longer zooms or shows a thumbnail strip; pinch-zoom is left to
  the browser.

- **Filters apply as they are tapped, and close onto the matching classes.** ([#528]) There is
  no Apply button: each answer narrows the map and the count at once, and the bottom button reads
  "Show 8 classes", or Close with nothing picked. Closing by X, swipe or Esc keeps the answers and
  shows the results, and never takes the host page back. When nothing matches, the filters say so
  and offer the one change that brings the most classes back. On a phone the filters open just
  tall enough for their questions, with the button always in view. Each time of day shows its
  hours in the visitor's own format, and Night (midnight to 6:00) is offered only where classes
  start then. ⚠ **Evening now runs to midnight**, so a shared link with `time=evening` takes in
  classes starting from 21:00 to 24:00, which it used to leave to Night. A listing that names no times
  ("Contact host for timings") counts under every time of day. The Filters button's count reads
  "(1)" again, where the typeface had drawn it as a circled "①".

- **Share opens the phone's own share sheet, and Copy link says "Link copied".** ([#518]) A
  class's Share panel and the sign-up confirmation now show the same block: the class's summary,
  as its list card shows it, then Share, then Copy link. Share opens the device's share sheet.
  Where there is none, as in most desktop browsers, or where your `Permissions-Policy` refuses
  `web-share`, the same button opens the region's share networks in a small popover, in their
  own colours. Copy link turns into "Link copied" for a few seconds; where your policy refuses
  `clipboard-write`, it selects the link and says how to copy it by hand. The Share panel's
  heading reads "Share this class". An online class's list card now tags it Online after its
  title. The "QR code for posters" row moves from Share to the bottom of the class page. **No
  parameter, origin or CSP change**; the Permissions Policy section says what each refusal now
  does.

- **Dates, times and distances follow the visitor's own region.** ([#509]) Every time and date the
  widget shows is now written in the format of the visitor's browser region: a UK visitor reads
  "17:45–18:45" and "Wed 18 Nov", a US visitor "5:45 – 6:45 PM" and "Wed, Nov 18". A browser
  whose first language is not the page's keeps that language's clock on an English page (a
  Czech or German browser reads "17:45"). Whole hours now show their minutes ("6:00 – 7:00 PM").
  A year appears only on a date outside the current year. The calendar grid follows the same
  region. Distances read in miles for UK and US visitors and in kilometres everywhere else.

- **Filters asks only what can narrow the classes where the visitor is.** ([#514]) It opens on
  Where, Online or in person, Day, Time of day and Language, with Frequency and Dates under "More
  filters"; each option shows how many classes it leaves, one that leaves none is greyed out, and
  a question that cannot change the results in that place is not asked. The region list is gone:
  the place in scope is a removable tag. ⚠ **The filters' new Near me asks the browser for the
  visitor's location, on map-less embeds too**, which never asked before. A host that embeds in an
  iframe, or sends a `Permissions-Policy` header, grants `geolocation` as
  [Permissions Policy](docs/embedding.md#permissions-policy) already lists; without it Near me
  says it could not get a location. The position is rounded to about 110m before it reaches the
  URL. **No parameter, origin, CSP or storage change.**

- **Keyboard focus looks the same on every control.** ([#510]) A 2px line in your brand colour,
  drawn just inside the control, with a thin band of the panel's colour inside it so it still
  shows on a filled button such as Register. Buttons, filter tags, fields, the place search and
  the map's own credits button, logo and canvas all draw it; before, they drew three different
  rings, and Mapbox's blue halo appeared even on a mouse click. A mouse click still shows nothing.

- **A dialog with a form starts in its first field.** ([#510]) It started on its × button, as if
  Close were already chosen. On a touch-only screen the dialog itself takes focus instead, so the
  on-screen keyboard does not rise over the form before anyone has read it.

- **The search box's clear button answers to a 44px tap on a touch screen**, at the same drawn
  size. ([#510]) The invisible tap areas around small controls now apply only to touch-only
  screens, so a touchscreen laptop's mouse no longer hits an area it cannot see.

- **A class page's actions are quiet grey buttons, and Register is taller.** ([#502]) Directions,
  Contact, Share and Website were outlined circles; each is now a grey button with its icon beside
  the word, or above it across the row when a label would not fit on one line (a narrow phone,
  all four actions in the desktop panel, or longer languages such as Spanish, Portuguese and
  Russian). Register is 48px
  tall. On the phone map sheet only Register pins to the foot: the actions stay in the panel,
  under the address, rather than riding the pinned bar. On an iPhone or iPad, Directions opens
  Apple Maps rather than Google Maps, which made a fresh browser accept Google's consent page
  first. **No parameter,
  origin, CSP, storage or Permissions-Policy change.**

- **The consent line under the sign-up fields reads like the text around it.** ([#506]) It was
  centred in 12px type. It now starts at the left edge, in the card's own 14px size and the quiet
  grey, and says "By registering…" to match the button. Its "privacy policy" still opens We
  Meditate's policy in a new tab. **No parameter, origin or CSP change.**

- **A class's tags no longer repeat what its page already says.** ([#500]) Every class that
  reads "Contact host for timings" now carries no type tag: one marked inactive in SahajCloud, one
  with no dates, and a repeating class with no session left. Stirling, for one, no longer reads
  "ONE-OFF EVENT". "Today" appears once. A class page says it in its time line, without a TODAY
  tag under the title. A list card for a repeating class shows the TODAY tag, without the faded
  "Today" under its pattern. The FULL tag is gone: a full class says so where you would sign up,
  and if it meets today it carries no TODAY tag, keeping "Today" in its time line.
  **No parameter, origin, CSP, storage or Permissions-Policy change.**

- **A listing with an empty schedule says "Contact host for timings".** ([#500]) SahajCloud sends
  such a listing a schedule whose fields are all empty, and the widget read it as a one-off on
  1 January 1970. It no longer says "This event has ended", the "One-off" filter no longer lists
  it, and its page's structured data (`startDate`, `validFrom`, `og:event:start_time`) no longer
  carries the 1970 date. It shows as an area on the map, and offers contact, website and share.
- **On a phone, one drag down from a class stops at its key facts.** ([#496]) It used to drop to
  the third-height stop every panel shares, where the sticky Register bar covered the class's tags,
  its time and its address. The sheet now stops where those end, with a third of the map above it,
  so one drag answers "when and where" and shows the class's own pin at the same time; a second
  drag reaches the peek strip as before. A class too short to need that stop drags straight down to
  the peek instead, with no blank sheet above its last row. A phone held sideways keeps the lower
  cap it already had. Computers, the map-less forms and every other panel are unchanged. No
  parameter, origin or CSP change.

- **A class page's address ends with its postcode, and a tap copies it.** ([#498]) "120 Heath
  St, London NW3 1DR", as the host entered it; never for an online class or a listing that hides
  its street. List cards, the calendar and the share and sign-up summaries keep the short line. A tap on the address copies street, town and
  postcode, to paste into any maps app — the Directions button opens only one — and the
  line reads "Copied" for two seconds. This is a third use of `clipboard-write`: where your page
  denies it, the address is selected to copy by hand instead. **No parameter, origin or CSP
  change.**

- **On a slow or failing connection the map and its panel appear at once.** ([#490]) The widget
  no longer shows a white page with "Loading…" while it reads your client record: the map draws straight away, and the panel stands where it will open, holding
  placeholders shaped like what is coming — the first screen's search box and country rows, a
  place's rows or class cards, or a class page. A screen reader hears "Finding classes…" once. The
  panel arrives once: it no longer slides in from the left on a computer, and on a phone it moves
  at most once, when the content arrives. If the data can't be read, the message and Try again sit
  inside the panel and the map stays; the spinner in the middle of the map is gone. A wrong `key`
  now costs one Mapbox map load before its error shows, and your client record's colours and home
  region arrive a moment after the map. A `map=false` embed draws its placeholders the same way.
  **No parameter, origin, CSP, storage or Permissions-Policy change.**

- **A failed security check pauses only signing up.** ([#490]) When the Turnstile check can't load
  — a CSP without `frame-src https://cloud.sydevelopers.com`, a domain missing from your client
  record, or a slow network — visitors can still move around the map, browse places and open
  classes. The registration form says why Register is off and offers Try again, which mounts a
  fresh check. The full-page "This Atlas can't run on this page" error is gone. The console still
  names both fixes, within about 40 seconds. ⚠ A page with the wrong settings no longer looks
  broken to you at a glance: check the console, or try registering, after changing your CSP.

- **The search box is its 44px tap height on a touch screen again.** ([#490]) It had grown to
  about 134px on every phone and tablet.

- **On a computer, the panel beside the map is as tall as what it shows.** ([#495]) At 1024px
  and wider, the floating panel ends under its content instead of always running the full height
  of the window or of your map's box, so a place with two classes covers far less of the map. A
  long list still fills the height and scrolls inside the panel, and the bottom edge eases over
  200ms as visitors move between places (instantly with reduced motion). While someone types in a
  search box, the panel takes the full height so the suggestions fit, and "We couldn't find that
  place." now shows in the suggestions' spot, styled like them, once typing pauses. The location
  prompt at the foot of a list now sits 16px from the panel's bottom edge.
  Width, phones, the full-width calendar and map-less embeds are unchanged. **No parameter,
  origin, CSP, storage or Permissions-Policy change.**

- **Every country, region and city panel has a search box under its title.** ([#485]) It is the
  same "search for a place" field the first screen opens on, in place of the magnifier that led
  to a separate search page, so a visitor who went into the wrong place can search again from
  where they are. The box stays put while the list scrolls under it. Typing leaves the address
  alone; picking a place opens its results with the active filters kept. The calendar and filter
  controls stay in the header, and the panel shows the same box while it loads and when it
  fails, in place of the old magnifier. While the box is on screen, the place search's hidden `aria-live`
  region sits in your `<body>`, as it already did on the first screen. **No parameter, origin,
  CSP, storage or Permissions-Policy change.**

- **Every class in a list ends with the same arrow as a place.** ([#488]) A class row in a
  region's or a search's list now shows the grey chevron a country, region or city row has always
  shown, so a class looks as tappable as a place. The arrow takes about 24px from the title, so a
  long class name wraps to a second line a little sooner than before. Nothing else moves, and the
  whole row is still one link. **No parameter, origin, CSP, storage or Permissions-Policy
  change.**

- **Place slugs may contain non-ASCII letters, and URLs carry them percent-encoded.** ([#483]) A
  region's slug keeps its native letters, lowercased (`/bg/софия` where it was `/bg/sofiya`;
  `/de/trier/universität-trier` where it was `universitat-trier`). On the wire, in
  `routing=path` pathnames and in `?atlas=` values, they are percent-encoded
  (`/bg/%D1%81%D0%BE%D1%84%D0%B8%D1%8F`), and the widget resolves either spelling to the same
  place. A host that matches or rewrites these paths must decode each segment before matching,
  and must not assume `[a-z0-9-]`. **No parameter, origin, CSP, storage or Permissions-Policy change.**

- ⚠ **Every embed now opens inline, as part of your page, and the map opens over it on request.**
  ([#592]) The widget shows a heading — "Free meditation classes in London" — above two
  columns: the classes on the left, and a square map on the right that stays in view below
  your header. A list takes 40% of the width and the map 60%; a class takes 60% and its map
  40%; neither column goes under 352px. What the column shows fills its width, the registration form
  included. A class's Register and actions sit under the map; on a narrow widget, Register sticks to the
  bottom of the screen while the class is in view, and its actions follow its details. Above
  the map, Online, When and Language buttons filter the classes, so the map itself carries only
  its credits; where they would not fit on one line, one Filters button opens every filter in a
  modal instead. The inline map does not pan or zoom, and a tap anywhere on it opens the
  expanded map. On every page the way back sits above the heading.
  A class's page is headed by the class's own name in its town, with larger, labelled facts beside the map; under its Register, a row of
  share targets and a link to report incorrect class details. A narrow widget stacks a short map strip above the classes; `map=false` shows
  the classes alone. "Expand map" opens the full map, with its panel, in a modal covering the
  screen below your header, and "Close map" brings the visitor back. See
  [Sizing the element](docs/embedding.md#sizing-the-element). What you can observe:
  - **The widget overrides your element's height.** It writes `height: auto`, `max-height: none`
    and `overflow: visible` onto `<sahaj-atlas>` as inline `!important` styles, so a height you
    set for the old full-screen or contained map gives way and the page grows to fit. Where your
    element cannot grow, the widget scrolls inside it.
  - **`gestures=cooperative` is ignored.** The inline map takes no gestures, so your page always
    scrolls past it; you can drop the parameter.
  - **A new, optional parameter, `filters=panel`**, shows every filter question at once, open on
    the right of the map, instead of the Online, When and Language buttons above it. The list
    narrows to 30% of the widget's width (288–400px) to give the map room. It takes a widget
    960px wide or more; a narrower one keeps the buttons. Mapbox's credits and wordmark move in
    beside the side panel. **No origin, CSP, storage or Permissions-Policy change.** ⚠ **Retired
    since ([#738]): the parameter is ignored, like `gestures=cooperative`, and you can drop it.**
  - **On a page with its own `<h1>`, the widget leaves its heading out on the view it opens on**,
    which your title already names, and shows it as an `<h2>` once a visitor moves elsewhere. A
    class or a calendar keeps its heading.
  - **Inline, the widget draws no padding at its edges and, by default, no background**: your
    page's own background shows through, and its text lines up with yours, so pad the element's
    container as you would your own content. That is where your background is white or a light,
    muted colour such as a warm grey (black or a dark, muted colour when the widget is dark), with
    the widget's own shades adjusted to it; on a stronger colour it takes its own white or black
    background, rounded, with padding. It grows no wider than 1440px, centred in the room you
    give it.
  - **The map's "Find my location" button is gone.** The place search offers it when its field is
    focused, with the same `geolocation` permission.
  - **The widget is its own stacking context** (`isolation: isolate` on its inline box), so
    nothing inside it — its sticky search or calendar controls — can paint over your page's own
    sticky header, whatever its `z-index`. Menus and dialogs still open above your page.
  - **The search results have one order, recommended, and no Sort menu.** A `sort=` left in the
    route of a link already shared is ignored; the link still opens its search.
  - **The full-screen map, the contained map and the compact card are gone.** A deep link opens
    inline on its route instead of opening an overlay.
  - **A box too small to browse in shows the heading and "Expand map" alone**: under 280px wide,
    or under 360px tall where the widget cannot grow (a clipped box, an `<iframe>`). It logs one
    console warning naming the size.
  - **The panel beside the expanded map is 384px wide**, up from 352px, so its larger text wraps
    less.
  - **The readiness marker is version 3**, with a `tooSmall` field: the element's box while it is
    too small, `null` while it fits, and absent until the widget has measured the box — including
    for as long as your page gives the element no layout at all, such as inside a closed tab
    panel.
  - **The standalone page opened directly with `map=false` is inline too**, as it already was in
    a frame.
  - **A new, optional CSS custom property, `--sahaj-atlas-header`**, says how tall your sticky
    header is. The widget looks for your header itself when it is absent.
  - **Where your page cannot let the widget grow** — an app shell that never scrolls, a site
    builder's fixed frame — the widget fills the box it has and scrolls inside it.
  - **The widget adds a heading to your page**: an `<h1>`, or an `<h2>` when your page has an
    `<h1>` of its own.
  - **In an iframe**, the widget opens inline and scrolls inside the frame; "Expand map" opens a
    new tab. Opened directly, `sahajatlas.com` keeps its map-first page.

  **No origin, CSP, storage or Permissions-Policy change.**

- **The map's buttons sit together in its top right corner.** ([#482]) Find my location, then
  settings, are two round buttons there — 40px, and 44px on a touch screen — with Mapbox's
  credits button beside them; in a window 480px tall or less they run as a row. Settings moved
  there from beside the panel. With a mouse or the keyboard, each shows its name beside it. Both
  follow the dark theme in every state, where the locate button used to stay white. Mapbox's own
  locate button (`.mapboxgl-ctrl-geolocate`) is no longer shown: the widget draws its own and
  drives Mapbox's from it, so a host rule styling Mapbox's button no longer reaches it. A blocked
  location now opens the "could not get a location" notice instead of a disabled button. Every
  button shows the pointer cursor again. **No parameter, origin, CSP, storage or
  Permissions-Policy change.**

- **The panel's text, edges and corners follow one system.** ([#471]) Titles are larger (20px)
  than the rows under them (16px); times, addresses, Filters, Sort and the Register button are a
  touch larger, without letter spacing. The header, search box, notices, list and buttons share
  one 24px left and right edge. Buttons, fields, boxes and tags have 8px corners, the panel and
  menus 16px, and filter tags stay round. Long place names wrap to a second line instead of
  ending in "…", a region's place rows show only the name and the number of classes, and
  desktop flags are smaller. **No parameter, origin, CSP, storage or Permissions-Policy change.**

- **The settings cog is bigger on a phone, and the controls floating over the widget are drawn
  by one recipe.** ([#470]) The cog over the map is drawn at 44px on a touch screen, where it was
  32px with an invisible 44px tap area, and its gear glyph is 20px rather than 16px on every
  device. Nothing moves, nothing is harder to reach, and there is **no parameter, origin, CSP,
  storage or Permissions-Policy change**.

- **The calendar's today highlight takes the buttons' dark green in light mode.** ([#478]) It
  was the bright primary solid under black text; it is now the same dark shade under white that
  the solid buttons use, from your own primary colour or the default green. Dark mode is
  unchanged. **No parameter, origin, CSP, storage or Permissions-Policy change.**

- **Every place and class page says "Back to …" where it leads, instead of an X.** ([#476]) The
  control at the top of a country, region, city, class, registration or share page now names the
  page it returns to ("Back to United Kingdom", "Back to the world map", "Back to results near
  Prague", "Back to class"). It still never takes your page's own history back: with no earlier step inside the
  widget, it goes up a level, past the building a class meets in and any place holding only that
  class. An X remains only on the filters, and the faint panels that stacked
  behind the current one are gone. On a phone the panel opens at 356px rather than 300px and pulls
  down to 104px, enough for Back, the first line of the name and a "Show more" button, which
  replaces the menu button; on a window 480px tall or less, every stop stays 75px below the top.
  **No parameter, origin, CSP, storage or Permissions-Policy change.**

- **A place with a single class opens that class.** ([#476]) A link to such a place, such as
  `?atlas=/gb/cambridgeshire`, now replaces itself in your page's address with the class's own
  route, and its row in a list links straight to the class. The URL shape is unchanged.

- **Cities, regions and countries open showing the whole place.** ([#476]) The map no longer zooms
  closer than 11.5 when it frames an area (it was 13), so a city whose classes meet a few streets
  apart shows the whole city.

- **A warmer default look, and map circles whose numbers are easy to read.** ([#469]) The
  widget's built-in colours change: the default primary is now a green (`#2D9A76`, was the teal
  `#1E6C71`) and the default accent a coral (`#E0775C`, was `#d8735a`), and the panel's greys are
  faintly warm. A cluster circle is now solid and one shade deeper than a single class's pin, and
  its number is black or white, whichever reads better on it — white on the default green, at
  4.7:1. A circle wears a paler halo, and a pin a thin black edge on the light map and a white
  one on the dark map, in place of its halo. **If you set your own brand colours, your map
  changes too:** your circles turn one shade deeper than your pins and become solid, their
  number may switch between black and white, the halos turn paler, and the pins take the
  hard edge. If you leave the colours
  unset, the whole widget, panels included, takes the new green and coral. **No parameter,
  origin, CSP, storage or Permissions-Policy change.**

- **Screen-reader labels in every language now ship with the widget.** ([#456]) The names a
  screen reader speaks for icon-only controls (calendar arrows, the settings cog, a filter chip's
  remove button, share buttons, loading spinners) are now translated into every language
  SahajCloud offers, rather than depending on each translation being filled in. A page in a
  language other than English fetches one more small file for them, from the widget's own origin,
  which the existing `script-src` already covers. **No parameter, origin, CSP, storage or
  Permissions-Policy change.**

- **A plural form a translation leaves out now falls back within that language, not to English.**
  ([#448]) Where a language's copy in SahajCloud lacks a plural form it needs, such as the "few" or
  "many" form of a class's session count in Ukrainian or Russian, the widget showed that one phrase
  in English ("5 sessions") in the middle of the translated page. It now uses the same language's
  general ("other") form. Copy with every form filled in renders exactly as before. **No parameter,
  origin, CSP, storage or Permissions-Policy change.**

- **The calendar's week view lays out staggered classes differently.** ([#450]) Its calendar library moved
  up two major versions. A class that starts after an earlier overlapping one has finished now
  takes that free column, drawn beneath the classes still running beside it, so on a busy evening
  its time can be hidden behind theirs. Classes that start together lay out as before. The
  calendar's own download, fetched only when a visitor opens the calendar, is about 26 KiB
  (gzipped) larger, and with well over a thousand sessions in view it draws somewhat more slowly
  than before. **No parameter, origin, CSP or Permissions-Policy change**, and the widget
  installs nothing on your page: the library's new date objects come from a module bundled with
  the widget, never from a page-wide `Temporal` or a replaced `Intl.DateTimeFormat`.

- **The widget is about 6 KiB heavier for a visitor who reveals it.** ([#449]) Its animation
  library, framer-motion, moved from 11 to 14. What your page loads up front is unchanged: the
  ~3 KiB loader. The widget itself, fetched as the embed comes into view, grows from 291.7 to
  297.3 KiB gzipped (290.6 to 296.3 KiB standalone). The peek strips, the drawer's cross-fade and
  the compact card's fade use the same timings, and `prefers-reduced-motion` is honoured as before.
  **No parameter, origin, CSP or Permissions-Policy change.**

- **A `map=false` embed no longer downloads the map library.** ([#445]) Opening the interface
  fetched and ran Mapbox GL's script — about 510 KiB gzipped, from `sahajatlas.com` — even with
  no map to draw. It now loads only when a map renders, and a map embed starts it at the same
  moment as before. **No parameter, origin, CSP or Permissions-Policy change.**

- **The widget's first download is about 44 KiB gzipped smaller** ([#442]), 336 → 292 KiB for the embed.
  The filter form, the settings menu and the class cards were riding in it, though only the open
  interface draws them. They now arrive with the interface, which was already a separate
  download, so the loading state paints sooner and a compact card nobody opens never fetches
  them. The animation library also ships without the drag and layout engines nothing here used.
  Nothing looks or behaves differently, and there is nothing to change in your snippet or your
  CSP.

- **Every control the widget draws now answers to a 44px tap on a phone, and says what it is.**
  ([#432]) Nothing moves on a desktop: the small controls keep the size they are drawn at and
  grow an invisible tap area around them, and the few that sit flush in a row — the filter
  toggles, the calendar's view switch — are drawn larger on a touch screen instead. Three rows
  gained a little breathing space on touch for the same reason, since two tap areas that meet
  take each other's taps: a drawer header's controls, a filter group's **Clear**, and the
  reveal link under a list of dates. **If you size the element yourself, a phone-width embed is
  a few pixels taller in places than it was.** One control moves on every device, not only on
  touch: the share sheet's round network icons go from 40px to 44px, because `react-share` sizes
  its button off the icon and there is no invisible area to grow. A text link also reads in the ramp's readable
  step rather than its solid one, so link colour is slightly deeper on light backgrounds, and
  the neutral solid button is now near-black rather than mid-grey. ⚠ **The map's own two
  controls are Mapbox GL's and are not covered**: "find my location" and the attribution keep
  the library's geometry, both under the floor. `docs/embedding.md` § Accessibility says what
  each one measures. **No parameter, origin, CSP or Permissions-Policy change.**

- **The place-search field is a named `search` landmark.** ([#432]) The widget was already one
  labelled `region` on your page; a screen-reader viewer can now jump to the search inside it,
  and tell it from the results under it and from the Filters dialog beside it.
- **The widget runs on React 19, which makes it 23 KiB heavier for a visitor who reveals it.**
  ([#446]) What your page loads up front is unchanged: `auto.js` and the loader it starts still come
  to about 3 KiB, so an embed nobody scrolls to costs exactly what it did. The widget itself,
  fetched as the embed comes into view, grows by 23 KiB gzipped, 22.6 KiB of it React's own
  renderer: from 300.9 KiB on `main` to 324.1 KiB, still 12 KiB under the 336.2 KiB it
  was before both. **Content can appear a little later.** A loading spinner, once shown, now stays
  for at least about 0.3 seconds rather than flashing when the content arrives sooner, so each
  loading step can add up to that. Measured against a fast backend, the first list arrives about 0.2
  to 0.3 seconds later than before, both when the embed comes into view and when the compact card is
  opened. **No parameter, origin, CSP or Permissions-Policy change**, and the widget writes nothing
  new to your page outside its own shadow root.

- **The widget's router moves to React Router 8, which adds 0.5 KiB.** ([#447]) The widget fetched
  as the embed comes into view grows from 324.1 to 324.6 KiB gzipped; `auto.js` and the loader are
  unchanged. Everything the router does on your page behaves as before: the `?atlas=` parameter and
  the other parameters beside it, `routing=path`, deep links, Back and Forward, and what closing a
  panel does to your history. **No parameter, origin, CSP or Permissions-Policy change.**

- **The Outlook.com and Office 365 rows of "Add to calendar" now subscribe too.** ([#428]) They
  added one session of a weekly class, so a visitor on Outlook got the next class and then
  nothing. Both rows now open Outlook's "subscribe from web" route for the class's own calendar
  feed, the same feed Apple Calendar and Google Calendar already use, so every session appears
  and a cancelled one disappears within a day without the visitor doing anything. **Yahoo still
  adds the next session only**, and a class with no feed address leaves both Outlook rows exactly
  as they were. ⚠ **Microsoft documents no subscribe address**, so this is a route observed in
  use rather than a published one; if a row ever opens an add-event form instead, tell us and it
  goes back. Both rows are ordinary links to the same two hosts as before. **No parameter,
  origin, CSP or Permissions-Policy change**, and the sandbox flags are unchanged — see
  [Embedding in an iframe].

- **Country flags are now served from the widget's own origin, not from `react-circle-flags.pages.dev`.** ([#418]) The
  flags on the country list and the country-website offer were fetched from a third-party
  `pages.dev` project nobody here controls: were it ever deleted and re-registered, its new
  owner could have served images into every embedding site, the same hole #283 closed for our own
  host. The SVGs (MIT, from the pinned HatScripts `circle-flags` package, licence beside them) are
  copied into the build and now ship under `https://sahajatlas.com/flags/`. ⚠ **Add `https://sahajatlas.com` to your `img-src`** if you
  send a Content-Security-Policy: your `script-src` and `font-src` already name it, but `img-src`
  is a separate directive, and a strict policy blocks the flags until it lists the origin
  (cosmetic: the lists still render). Once it does, `https://react-circle-flags.pages.dev` can be
  removed from `img-src`; keeping it is harmless. Requests still carry `referrer-policy:
no-referrer`.

- **The map's labels and the place search now follow the language you switch to.** ([#418]) Both
  were set once, in the language the page loaded with, so a visitor who changed language kept
  English street and city names on the map until they reloaded. No change to your CSP or to any
  parameter.

- **Pins and cluster bubbles are drawn in your brand colour's light-map shade on the dark map
  too, and lose their black or white outline.** ([#399]) The dark basemap is mid-toned, so the
  paler shade the panels use on it washed the pins out — and a service whose colours were all
  pale got pins that looked alike. A bubble keeps its translucent ring as its only edge, and a
  pin gains a thinner ring of the same kind. Only what the widget paints moves; the colour you
  stored is unchanged. No change to your CSP, your Permissions Policy or any parameter.

- **A grey, white or black brand colour is now painted as chosen, and a colour with a hue always
  shows it.** ([#399]) A colourless choice used to be replaced by the built-in teal or orange;
  now only `#000000`, the old "unconfigured" value, is, and a true grey stays grey. A muted, pale or
  near-white colour that has a hue is lifted to at least 40% saturation and kept far enough from
  white or black for that to show, in both modes; a vivid one is toned down to 60% as before. Any
  colour is also kept between 20 and 80 lightness in light mode and between 60 and 90 in dark
  mode — except the selected pin's, which is pushed away from the pin colour when the two you
  chose are too close to tell apart, and may leave that range to do it. Our own default colours
  are unchanged.

- **Pins, cluster bubbles and area rings now carry a fixed outline, and a brand colour may be
  adjusted so visitors can read it.** ([#392]) The outline is one colour per basemap — dark on
  the light map, pale on the dark one — so nothing about the colour of a pin depends on what the
  map is showing underneath it, and every pin has a visible edge over pale land, over sea, and
  over a coastline. Separately, a colour that would leave panel text, a chip or the selected
  class unreadable is shifted in lightness until it is readable, and the pins are painted from
  that same adjusted colour; the colour you stored is unchanged, and only what the widget paints
  moves. Our own default colours are adjusted by the same rules, so an unbranded embed's panels
  and buttons shift slightly too. No change to your CSP, your Permissions Policy or any
  parameter. ⚠ [#399] took the outline off pins and cluster bubbles again; the area ring and its
  dot keep theirs.

- **A page that _replaces_ `<sahaj-atlas>` now keeps the widget's data too.** ([#349]) [#149] made
  the same element returning keep it; a host that destroys the element and creates a new one still
  lost everything, which is exactly what Wix's router does on Back and Forward. The new element now
  takes over the classes, regions and API key the old one had read, so it opens at the route your
  URL names without asking the API for anything it already holds — a Back press used to cost a
  full reload of the feed. It has to carry the same `key` and arrive inside the same moment [#149]
  already allowed; a different key still drops everything read under the first, which it must. The
  panels the visitor had opened, their place in the widget's own Back history and a half-filled
  registration all come back with it — only what the old element's React tree held, such as a
  scrolled list's position, starts over. Remove the old element before you insert the new one: the
  opposite order leaves the page with no widget at all. No parameter, origin or CSP change. See
  [If your page replaces the element].

- **"Add to calendar" subscribes, so a class keeps itself up to date.** ([#393]) Apple Calendar
  and Google Calendar now open a subscribe prompt for the class rather than copying one event
  into the visitor's calendar, so a session the host cancels disappears from their calendar
  within a day, without them doing anything. Yahoo still adds the next session only, as did
  Outlook.com and Office 365 until [#428] above, and **"Download .ics file" is now its own row,
  last**, where it was the Apple row's label. ⚠ **In a sandboxed
  iframe, `allow-downloads` now matters for that last row alone**, and the four rows that open a
  page need `allow-popups` as before — while the Apple Calendar row needs neither, and no flag
  covers it: a sandbox may refuse the `webcal:` address, which the operating system opens rather
  than the browser. See
  [Embedding in an iframe]. **No CSP or Permissions-Policy change**: every row is a navigation,
  not a fetch. A script embed and an unsandboxed frame need nothing.

- **The captcha on the registration and report forms is hidden unless it needs a click.**
  ([SahajCloud#1090]) Most visitors now see no security check at all; the 300×65 box opens only
  when Cloudflare asks for an interaction, and closes again after. The collapsed slot also leaves
  no gap of its own in the form ([#371]) — it had kept a row's worth of space where the box would
  have been. No change to your CSP.

- **The registration confirmation leads with one notice about the email.** ([#366]) It names what
  arrives by email and, for an online class, that the join link is in it, in place of a bare line
  of text. No parameter, origin or CSP change.

- **"Add to calendar" is one button that opens a menu of calendars.** ([#366]) It was a row of
  provider buttons, and now shares a row with "Okay". Apple Calendar downloads an `.ics` file; the
  others open the provider in a new tab. ⚠ **In a sandboxed iframe that download needs
  `allow-downloads`**, beside the `allow-popups` the rest of the menu needs — see
  [Embedding in an iframe]. A script embed and an unsandboxed frame need nothing.

- **Your brand colours now reach the map.** ([#17]) The event pins, the cluster bubbles and the
  numbers on them are drawn from the **first** of your client record's three brand colours, and
  the selected event's pin from the **third** — the same two that already theme the panels and
  buttons, in both light and dark. Your second colour does not reach the map. A record that
  leaves those colours unset is
  unchanged: the map keeps the widget's own teal and orange, pixel for pixel. The basemap
  itself is untouched, nothing new is requested from the network, and your CSP, your
  [Permissions Policy] and your snippet all stay as they are. See
  [the CMS settings](docs/embedding.md#what-you-configure-in-the-cms-instead).

- ⚠ **BREAKING: your CSP needs `frame-src https://cloud.sydevelopers.com`, and the three
  `challenges.cloudflare.com` entries can go.** ([#343], [SahajCloud#1072]) The captcha that
  gates every form now renders in a small frame `cloud.sydevelopers.com` serves — the origin
  already in your `connect-src` — instead of in your document. A policy that does not allow the
  frame shows the error screen, and the console names the fix.

  ⚠ **The captcha renders only on a domain your client record lists** — the same list that
  already gates the API. Any other domain shows the error screen. An iframe embed needs nothing
  listed: there the challenge's parent is the widget's own page.

  **Onboarding a site needs no Turnstile step**: Turnstile checks the hostname of the document
  that renders the challenge, which is now always `cloud.sydevelopers.com`. No script of
  Cloudflare's runs in your document, and your `Permissions-Policy` needs nothing for the captcha.

- **A repeat embed report turns into at most one write in any 6 h window.** ([#160]) The widget
  still reports on every page load, and an unchanged report inside that window is answered
  without a write. This guide and the embedding guide had both published the window as one hour.
  It bounds writes on our side, not requests from your page — those are still one per load.
  Nothing in your snippet, your CSP or what the widget sends changes.

- ⚠ **BREAKING: your own children of `<sahaj-atlas>` stop rendering.** ([#236]) The element
  attaches its shadow root in its constructor, so anything you nest inside the tag is hidden
  from the moment the element upgrades — before the widget can decline. There is no `<slot>`,
  so the children are not replaced, they simply never paint. If you put a loading state, a
  no-JavaScript message, or a server-rendered fallback inside the tag, it will not appear, and
  a widget that refuses to boot now leaves a blank box where your content used to stay
  visible. Put a fallback beside the element instead of inside it.

- **Your CSS can no longer restyle the widget, `!important` or not.** ([#236]) The widget
  renders inside a shadow root, so a selector in your stylesheet cannot match an element inside
  it at any specificity. This replaces a reset that documented `!important` as its one
  exception — and that was understating the gap: measured across 18 WordPress themes at four
  viewports, the widget's typeface was lost on 24 of 72 page checks, to rules carrying no
  `!important` at all (`body h2 { font-family }` is enough). Two things still cross, both
  deliberately: inherited properties arrive from the `<sahaj-atlas>` element, and a rule aimed
  at that element still sizes your slot. Nothing you did stops working, and nothing you were
  told to work around needs working around any more.

- **One hidden `aria-live` region now sits in your `<body>`** while the widget's place-search
  field is mounted. ([#236]) The field announces its suggestion counts through it, and the
  library that owns it looks the region up on the document, which cannot see into the shadow
  root — so the region lives where the lookup can find it. It is empty except while announcing,
  clips itself with inline styles, and is removed when the field unmounts. Without it, a
  screen-reader user gets no suggestion counts at all.
- **Firefox 128 is now the minimum, up from 114.** ([#246]) The stylesheet is what moved it:
  the published floor is Tailwind 4's own declared minimum, and Chrome 111 and Safari 16.4
  already met it. A Firefox between 114 and 127 is **not** unstyled — Tailwind ships an
  `@supports`-guarded fallback for exactly those versions and this build keeps it, so the
  widget still renders. See [Browser support](docs/embedding.md#browser-support). No CSP row
  changes, no new origin, and no change to the snippet or its attributes.

- **The widget registers 62 document-global `@property` names, all `--tw-…`.** ([#246]) Tailwind
  4 composes its utilities through them, and a registered name carries a typed initial value and
  `inherits: false` into your document. The build gate allows that one prefix and fails on any
  other. See [What the widget does to your page](docs/embedding.md#what-the-widget-does-to-your-page).

- **Where the build carries a Sentry DSN, the widget requests `https://*.sentry.io`, so that
  `connect-src` row stops being hypothetical.** ([#232]) The row has described such a build since
  [#123]. The DSN is a deploy-time variable, so a host cannot tell from the snippet which deploys
  report. What travels is unchanged, and omitting the origin is still supported — see [#123] for
  both.

- **A blocked security check now produces a crash report, and an error-level console line.**
  ([#387]) When the widget's security check cannot load, the whole widget fails — and that was
  the one failure it reported to nobody, printing a console warning and sending nothing. A build
  with a DSN now sends one crash report for it, and logs an error beside the existing warning
  that names the fix. No parameter, origin or CSP change: `connect-src https://*.sentry.io`
  already covers it. A page that leaves that origin out now makes one refused request where it
  made none, and the widget then stops trying for the rest of that page's life, as that row has
  always said. What your visitor sees is unchanged: the same message, and still a retry.

- **"Report an issue" is managed in SahajCloud.** ([#216]) The form's questions, its submit
  label and its confirmation message are authored there, on the contact form named in the atlas
  configuration, and the message reaches that form's own recipient. Where no form is named, the
  widget shows no report affordance at all — not in the settings menu, and not on an error
  screen. This adds no parameter and no new origin: the form is read from
  `cloud.sydevelopers.com`, like everything else.

- **`https://sahajatlas.com` is no longer needed in `connect-src`.** ([#205]) Every UI string
  now comes from `cloud.sydevelopers.com`, alongside the events — the widget used to fetch
  locale JSON from wherever the bundle was deployed, and nothing connects there any more.
  `script-src` and `font-src` still need it. Leaving it in `connect-src` breaks nothing; it is
  simply now unused.
- **The languages the widget offers are managed in SahajCloud**, not compiled into the bundle.
  ([#205]) The picker lists exactly the languages published there, and a `locale` naming one
  that is not falls back to English. The widget carries English compiled in, so a blocked
  `connect-src` or an unavailable language shows English copy rather than raw key names — ask
  us to switch a language on rather than pinning `locale` to it.

- ⚠ **`challenges.cloudflare.com` is now REQUIRED in your Content-Security-Policy, not
  optional.** ([#184]) It was previously a degradation — a page that blocked Cloudflare
  Turnstile got a working atlas whose report form offered an email address instead of a submit
  button. It is now fatal: the widget shows an error screen and does not run.

  **This can break a page that used to work, and that is the point.** Every write the widget
  makes is captcha-gated, registration included — so on a page that blocked the challenge, a
  visitor could browse classes and then silently fail to sign up for one, while the site's owner
  had no reason to think anything was wrong. Registration is what the atlas is for, so an embed
  that cannot take one is broken rather than degraded, and it now says so.

  **What to do:** allow `https://challenges.cloudflare.com` in `script-src`, `frame-src` **and**
  `connect-src`. If your policy already lists it in all three — which the documented policy has
  always done — nothing changes for you. The widget also writes the exact directive it needs to
  the browser console, so a developer on the page gets the answer without reading this file.
  See [Content-Security-Policy](docs/embedding.md#content-security-policy).

- **The report form no longer shows an email address when its security check fails.** ([#184])
  It previously published `contact@sydevelopers.com` as a `mailto:` link on any page whose CSP
  blocked the challenge, which put the address in front of every scraper reading those pages. The
  form now explains that the check could not load, and the failure above means a viewer will
  rarely reach that state at all.

- **The icon set is now [Lucide](https://lucide.dev).** The glyphs previously mixed three
  sources at different grids and stroke weights, some filled and some outlined; they are now one
  family — 24px grid, 2px stroke, outline only. Icons still take their colour from surrounding
  text, so a themed embed is unaffected. The share row's network marks are unchanged.

- **The widget now follows your page's language.** ([#165]) It reads `<html lang>` and matches it,
  so a Dutch page gets a Dutch atlas whatever the visitor's browser prefers. Full precedence:
  `?locale=` on the page → `locale` on the script URL → **`<html lang>`** → the browser → English.
  ⚠ **The `locale` field on your client record is no longer read** — a record-level language says
  it once for every page you embed on, where `<html lang>` says it per page and your CMS already
  sets it. If you were relying on that field, set `locale` on the script URL instead, or check that
  your pages declare the language you want.

- **The widget's typeface is now Rethink Sans**, replacing Raleway. It is still self-hosted, so
  nothing changes for your CSP and no visitor IP reaches a font CDN. The `@font-face` family is
  now `Atlas Rethink Sans` (it was `Atlas Raleway`) — still deliberately not the plain typeface
  name, so it cannot override a face your own page self-hosts. Russian and Ukrainian keep Raleway,
  which the new typeface has no Cyrillic subset for; the two are split by `unicode-range` under
  the one family name, so no page ever mixes them. If you were keying off the old family name, or
  overriding it with `--sy-font-sans`, update the name.

- **"Report an issue" sends again, and its thank-you now means _received_ rather than
  _delivered_.** ([#187]) The intake it posted to was replaced on the CMS side, so for two days
  the form failed for every visitor who used it; it now posts to the replacement. **Nothing
  changes for your CSP** — it is the same origin (`cloud.sydevelopers.com`) on a different path.

  Two things a visitor can see. Messages are screened for spam and delivered a few minutes
  later by a background job rather than emailed on the spot, so the confirmation says the
  report has been received; if delivery then fails, we see it and they do not. And two refusals
  now get their own sentence instead of the generic "try again": a disposable email address,
  and links in the message body. Both are translated in all ten languages.

### Added

- **Your map pages in other languages are found before anyone opens them.** ([#691]) The widget
  now reads your page's own `<link rel="alternate" hreflang>` rows and sends the addresses on your
  site, with their languages, in the report it already files. Query strings and fragments are never
  sent. Where your page prints no such rows, list the pages in the new `alternates` script
  parameter: `alternates=fr|/fr/cours nl|/nl/lessen`, percent-encoded. A page that names none
  reports what it did before, and neither your CSP nor your Permissions Policy changes.
- **`locale` can list several languages, and then the atlas offers a language button.** ([#739])
  `locale=en,fr,de` on the script (or the frame's URL) limits the atlas to those languages, in
  your order. It opens in your page's `<html lang>` where that is listed, else the first one, and
  a globe button ("FR"), ending the filter row above the map and beside "Close map" on the open
  map, lets a visitor switch among those you listed that we publish. The choice lasts the page
  load: nothing is written to your URL or stored. With one language, or none, nothing changes and
  no button shows.
- **`collapse=true` starts a long list short, with "Show more".** ([#730]) Inline, a long list of places
  or classes is cut to half the screen's height where the map sits above it, and 80% where the
  map sits beside it, under a fade and a "Show more" button. So a visitor can scroll past the
  atlas to the rest of your page without scrolling the whole list. One press opens every list for
  the rest of the visit. A list only a little longer than the cut shows whole, as does every list
  in an element you hold at a height of your own. Search results are the exception: that list
  reveals its next page as you scroll to its foot, so `collapse` does not bound it. Off
  unless you ask for it: only `true` and `1` switch it on. No origin or CSP change.
- **`intro=true` shows a line saying how to use the atlas, under its page heading.** ([#727])
  "Search by location or use filters to find a meditation centre near you.", in the atlas's
  language, on every view of an inline embed. Off unless you ask for it, so an embed that has its
  own words above the widget is unchanged. Only `true` and `1` switch it on. No origin or CSP
  change.

- **A visitor can place the venue's pin themselves.** ([#692]) In the add-a-class and correction
  panel, a picked address now shows a small map under it with a pin on the venue, which can be
  dragged — or moved with the arrow keys, and spoken to a screen reader — onto the building when
  the street address sits tens of metres from the door. The point the visitor leaves it at is what
  is sent, and the highlighted pin on the full map follows it; the address text and its ids are
  unchanged. ⚠ **This is the one map a `map=false` embed
  draws**, on a visitor's action alone, so a host serving `map=false` with a strict policy needs
  the map's own CSP directives for that panel — the `map` row of
  [Parameters](#parameters) lists them.

- **A mobile app can open the full map itself, and the widget answers to it.** ([#679]) An app's
  WebView opening `sahajatlas.com/search` with `center`, `bbox`, `q`, `cc`, `key` and `theme` gets
  the map-first view, framed on that place, and those parameters are now a documented, stable
  contract; the page moves the first four into `?atlas=` as it loads. An app that
  injects a `SahajAtlasHost` JavaScript channel gets Share as a message to it, for the device's own
  sheet, and the files a WebView cannot save (the "Download .ics file" row, the QR poster's
  Download) as another. With the channel, the panel also expects an Android app to shrink the WebView
  for the keyboard, and no longer moves itself off the top of the screen when it does. Nothing changes on a website.
  See [In a mobile app](docs/embedding.md#in-a-mobile-app).
- **An app's map reports that it was opened.** ([#718]) With a key created for a mobile app, the page sends
  `POST /api/clients/report` once per load, as a website's embed does, and adds whether the
  `SahajAtlasHost` channel is there, so the Atlas admin can show that the app's map works. Websites
  send nothing new. See
  [What the page reports back](docs/embedding.md#what-the-page-reports-back).
- **`base`, the path of the page a `routing=path` embed is on.** ([#666]) `routing=path&base=/classes`
  makes `/classes/gb/london` the route `/gb/london`. Each page names its own, so a page under a
  language folder (`base=/fr/classes`), a staging copy, or a second page works with no change to
  your client record, and path mode draws at once instead of waiting for the record. A page outside
  `base`, or a `base` that is not a plain path, falls back to query routing with a console warning.
- **The widget tells SahajCloud which page it is on.** ([#666]) The readiness marker is version 4,
  with `locale`, `base` and `home`, and the embed report sends the same three. Under `routing=path` the report's path is your page's `base`, not the route
  under it. SahajCloud uses them to find your pages in other languages; nothing on your page needs
  to read them.
- **Kannada and Finnish are offered.** ([SahajCloud#1377]) A host or a visitor can now ask for
  `locale=kn` or `locale=fi`, and the widget answers in that language, screen-reader labels
  included. The SEO endpoint accepts both codes too. Every translation SahajCloud stored before
  this is replaced by a machine translation, so wording in the other languages may read differently.

- **A country's or state's page outlines it on the map and fades the rest.** ([#628]) The map
  draws a line round the place, washes everything outside it, and fits the camera to the place's
  land rather than only its classes. A country's line is the border the map already draws for the
  visitor; a state's comes from SahajCloud, and a state it holds no outline for shows none. A city,
  a venue or a class shows no outline. The country outline is a Mapbox tileset read from
  `api.mapbox.com`, which the CSP already allows. ⚠ [#705] fits a state's page to its classes again,
  and [#771] draws a country's line from a simpler coast than that border.

- **A venue can be found by the building’s name.** ([#601]) "Address of the venue", in the
  add-a-class and correction panel, offered street addresses only, so typing a place a visitor
  knows — "Vancouver Central Library" — found nothing. Buildings now appear beside the addresses
  in the same list, with the same keyboard and Escape behaviour; picking one fills in that
  building's street address, its name where the visitor has not typed one, and the building's own
  position as the class's map point. **No host policy changes**: the suggestions come from a second
  Mapbox search service on the origin `api.mapbox.com` your `connect-src` already names. Nothing
  else from the building search is stored, submitted or kept in the browser. A building with no street address says so and picks nothing. In every place
  search box, "Searching…" now holds the spot of "We couldn't find that place." while a search
  runs, so the panel no longer jumps as a visitor types on after an empty answer.

- **Online classes show on the map, and classes with no exact place get a marker of their own.**
  ([#592]) An online class stands at its city's own point, as SahajCloud geocodes it (or the
  nearest place above it that has one); a place's online classes are one round marker with a screen glyph,
  opening the class, or the place's online classes where it holds several, and counted in the
  clusters by how many classes it holds. Where that point is also an in-person class's, the
  marker sits just under that pin. A resting class, or one whose address names no exact place,
  is the same round marker with a moon glyph, at every zoom, in place of the pin and its ring.
  Selecting either fits its 3km area on the map, ringed under the pins, with the selected marker
  keeping its glyph. They follow the filters.

- **"Show map" on a phone.** ([#592]) Where the widget is one column, a "Show map" button floats at the
  bottom middle of a list once its map is out of view. Inline, it appears when the map strip has
  scrolled away above the list, sticks to the bottom of the screen while the list runs on, and
  stops where the widget ends; pressing it takes your page back to the widget's top and opens the
  map over it. Over the full map, it appears while the list covers the map, and lowers the list
  to show it; "Close map" steps aside meanwhile. Not on a class, its sign-up, the filters or the
  add-a-class flow, whose own buttons hold the bottom of the screen.

- **`theme` on the script URL.** ([#588]) `theme=light` or `theme=dark` forces the colour scheme, in
  any case; `auto`, the default, follows the visitor's system setting. ⚠ **Visible change: until now
  every visitor saw the light theme unless they chose otherwise, and a visitor whose system is set
  to dark now gets a dark atlas.** On a light page, add `theme=light` to keep it light. The frame URL
  takes `theme` too.

- **Share offers a QR code for posters.** ([#492]) A closed "QR code for posters" row under the
  share buttons opens a black-on-white code of the class's shared link and a "Download for
  printing" button (a PNG of about 1200 px). The code is drawn in the browser from a script
  chunk on `sahajatlas.com`, fetched only when the row is opened, so a CSP that already allows
  the widget's `script-src` needs no change. On a phone, Share now opens as tall as its content.

- **Adding a class says when one at that address already meets at that time.** ([#602]) Before
  Send, the add-a-class flow's Check step names any listed class within about 150 m that also
  meets at an overlapping time, each linking to its own page, and takes "It's a different class"
  as an answer — which travels to our team in the submission, so they do not check the same pair
  again. Place alone is not enough to raise it: one address often hosts a class on several days,
  and those are not duplicates of each other. It is a suggestion, never a block — Send stays
  available either way — and it shows for a new in-person class only, not for an online one or a
  correction. The check reads classes the widget has already loaded, so it contacts nothing new
  and your CSP needs no change.

- **Visitors can add a class, or report incorrect details of one, from the widget.** ([#147])
  Every list ends with a row, "Add a class in London to the map", and on a computer the expanded
  map carries an **Add a class** button at its bottom right, above the Mapbox mark. Inline, the
  flow takes the page's place in the classes column, with Back to the page; over the expanded map
  it is a panel of its own, docked at the bottom right on a wide embed and rising from the bottom
  on a phone. Four steps: Place, Time, Details, Check. A class page's "Report incorrect class
  details" asks what needs fixing and opens only the step that fixes it. The flow adds routes
  under your page's URL — `/add`, `<region>/add` and `<class>/correct` — and sends nothing until
  the visitor submits; our team checks it before anything appears or changes. A map embed's CSP
  needs nothing new. **A `map=false` embed now makes one Mapbox request**: the flow's address
  search, sent only when a visitor types an address there, so add `api.mapbox.com` to
  `connect-src` if visitors should be able to add a class from a map-less embed.

- **Registrants can join a mailing list.** ([#147]) Where a list exists for the class's area,
  the registration form shows an opt-in box. Ticking it subscribes them once they register.

- **The guide now documents Wix, and sends you to a setup screen that fills it in for you.**
  ([#349]) Wix has nowhere to paste a `<script>` tag, so the script embed goes in a **Custom
  Element** — Server URL `https://sahajatlas.com/auto.js?key=YOUR_KEY`, tag name `sahaj-atlas` —
  never Embed HTML, which Wix serves from a sandboxed frame the widget cannot route from. Search
  listings need a Velo router on top, which the **Install** tab on your client record in the
  Atlas admin generates for your site, alongside step-by-step tracks for WordPress, a custom site
  and an iframe. See [On Wix, the script embed is a Custom Element].
- **A region's panel has a filter control.** ([#311]) It sits beside search on every country,
  city and venue panel, with the same active-count badge the country list's carries. It opens
  the filters scoped to that region, so applying them lists the region's matching classes, not
  the whole world's. No parameter, no origin, and no change to your snippet.
- **`gestures=cooperative` lets your page scroll past a contained map.** ([#251]) A map sized
  into your page took every wheel and one-finger gesture, so a visitor scrolling down the page
  got stuck zooming or panning the map instead. With this parameter the page scrolls, and the
  map moves on two fingers or Ctrl/⌘ + wheel, with a hint saying so. Off by default; ignored by
  a window-filling map and the compact card's overlay. See [Parameters].
- **An event that no local coordinator has verified yet now says so before anyone registers.** ([#220])
  A short banner sits directly above the Register button, and again on the registration screen,
  below the form. It is worded the same for every such listing. Nothing else changes: no map
  marker, popup or list card carries any mark, and your CSP is unaffected.
  These listings also rank below verified ones in search results under the default
  "Recommended" order and in a region's list. "Closest" and "Soonest" order exactly as before.

- **You can now get your page's `<head>` metadata from us, per atlas route.** ([#173])
  `GET /api/atlas/seo?route=/gb/london&locale=en`, authorised with the published client key your
  embed already uses, answers with the title, description, canonical, `hreflang` alternates, Open
  Graph properties and JSON-LD for the route the widget mounted with — **including the atlas
  root** and every bare view route such as `/search`. Fetch it from your server at render time,
  since `<head>` metadata has to reach a crawler, and cache it for up to 300 seconds per route and
  locale. `Vary: Authorization` splits that cache **per site, not per visitor**: the credential is
  your own client key, identical on every request your server makes. A locale with no
  operator-written description returns `description: null` rather than an English sentence — write
  your own line in your own language, and emit a self-referencing canonical. **Your CSP does not
  change**, because your server makes this request rather than your visitor's browser. Full
  contract, with worked responses:
  [Metadata for your page's `<head>`](docs/embedding.md#metadata-for-your-pages-head).

- **A reader answering a post-event feedback email now lands in the atlas, not on a dead-end
  card.** ([#181]) People who register for a class get a follow-up asking whether it took place;
  both answers now redirect to your site — the class's own page for "yes", its region page for
  "no" — carrying **`?feedback=confirmed`** or **`?feedback=denied`**. The widget shows a short
  acknowledgement the reader can dismiss, and then removes that parameter with a
  `history.replaceState`, so it never lingers in a copied link or reappears on a reload. **Nothing is required of you:** the
  links come from the CMS, your own query parameters come through byte-for-byte unchanged, and the
  canonical URL the widget emits still has no `feedback` on it, so the two answers cannot be
  indexed as duplicates of a page you already have. A `feedback` value the widget does not
  recognise is left alone, on the assumption that it is yours.

- **"Find my location" now opens the classes near the visitor, not just a street corner.**
  Pressing it used to zoom the map to the visitor's own address and leave the list showing whatever
  it showed before. It now opens the distance-ranked results centred on them, framed to take in the
  nearest few classes, with the place named in the search field. ⚠ **`geolocation` must be allowed
  for this to work at all** — it is already in the iframe snippet's `allow` attribute and in the
  Permissions Policy table, and it fails silently when it is missing.
- **A visitor's language choice now appears in your page's URL.** Picking a language from the
  settings menu adds **`?locale=<code>`** to your address with a `history.replaceState` — so the
  choice survives a reload and travels in a copied link. Your own query parameters, path and
  fragment are untouched, and no history entry is added. ⚠ **This reorders the `locale`
  precedence**: a `?locale=` naming a language the atlas ships now outranks the `locale` on your
  script URL, so that a shared link opens in the language it was shared in. If you pin `locale` and
  need it to win unconditionally, say so and we will look at it.
- **A map embed can now live inside an element on your page, instead of only taking the whole
  window.** ([#170]) **Give `<sahaj-atlas>` a `display: block` and a height and the map stays in
  that box** — your site's header above it, your content below, nothing painting over either.
  Everything the widget draws, panels and controls included, sits in one stacking context, so its
  `z-index` values no longer compete with yours: a sticky header of yours floats over the map the
  way it floats over any other content. Inside a box the widget also measures **that box** rather
  than the browser window, so a narrow contained map gets the bottom sheet and its drag handle,
  exactly as `map=false` already did ([#107]).

  ⚠ **This reverses what an explicit height used to mean.** A map embed you had given a height
  was read as evidence it did not own the page and rendered the [compact card]; it now renders the
  map in your box. If you were relying on the card, remove the height. A map embed with **no**
  height is unchanged — it still fills the window, and still degrades to the card when it does not
  have the page to itself. ⚠ One case is worth checking: an element that is a **flex or grid item
  in a sized track** already has a height from that track, without any rule naming `<sahaj-atlas>`,
  so it becomes contained too. That is usually what you want — your layout had already said where
  the widget goes — but it is the one way this changes without your having written a height. See
  [Sizing the element] — which also covers the two ways to size an element that do **not** work
  (`min-height` alone, and `display: inline-block`), both of which the widget now refuses out loud
  rather than rendering into a box it cannot fill.

- **`routing=path` now works.** ([#164]) Your widget's route can live in the path —
  `your-site.org/classes/gb/london` — instead of in `?atlas=`. It needs your server to serve the
  same page for everything under the prefix, and a canonical embed on your client record to say
  what that prefix is; the prefix is deliberately not a script parameter, because it is the same
  value your canonical URLs are built from and two copies could disagree. **Missing either one
  falls back to query routing and logs which was missing** — it never silently behaves as a
  different mode. In path mode the widget writes its own state to the real query string and leaves
  every parameter it does not own alone. See [Routing](docs/embedding.md).

- **A slot too small for the interface now gets a compact card instead of a cramped one.**
  ([#161]) The widget shows one button — "Find a class near you" — that opens the whole
  interface somewhere it fits, and closes back to where you were.

  **The card is the button.** It takes only the room it needs, centred across whatever box
  you gave; an element with **no height of its own** sizes to the card's content instead of
  collapsing, so a bare `<sahaj-atlas>` in a column renders in your page's flow rather than
  appearing not to render. It renders **no events and makes no location lookup**. It is not silent, though — the widget
  still reads your client record, warms its caches and sends its one-per-load embed report while
  the card is collapsed.

  **Where the button goes depends on whether the widget can grow where it is.** On your page it
  opens a full-screen overlay. **Inside an iframe it opens a new tab instead** — an overlay in a
  frame would only cover the frame — which makes the compact card work for iframe embeds for the
  first time. See [Embedding in an iframe] for the snippet and the `allow` attribute it needs.

  **A map embed that does not have your page to itself now renders the card too**, whose button
  opens the map full-screen. Previously it warned in your console and then painted over your
  page anyway. Note a frame _is_ a viewport, so `map=true` works normally inside one.

  The floors are 360×420px, and there is a second condition worth knowing: **the widget only
  degrades when there is somewhere bigger to go.** A full-width embed on a phone, or a small
  iframe on a small screen, keeps the normal interface — a card there would take the interface
  away and hand back nothing.

  Four things a host can observe. The measurement happens **once, at mount**, so resizing your
  page does not switch between the two — remounting would discard wherever the visitor had
  navigated to. Entering the card **logs one console warning** naming what was measured and what
  to change. The overlay **keeps a margin, so your page stays visible behind it, and clicking
  that margin closes it** — along with Escape and the × in the corner. It **locks your page's
  scroll while it is open**, restoring it on close,
  and marks the rest of your page `aria-hidden` while it covers it; Escape steps outward through
  the widget and then closes it. And **a deep link now opens the route**: `?atlas=` on
  your page's URL makes the widget load immediately rather than waiting to be scrolled to, and
  opens straight onto that route. The `atlas` parameter on the _script_ URL is your default view
  and does not do this.

  ⚠ The overlay is `position: fixed`, so an ancestor of your embed carrying `transform`,
  `filter` or `contain` confines it to that element instead of covering the page. That was
  already true of the map. Clicking outside it or pressing Escape still closes it wherever it
  has been confined to, so this is a cosmetic problem rather than a trap. See
  [Sizing the element].

- **The widget documents the browser permissions it needs.** ([#161]) `geolocation`,
  `clipboard-write` and `web-share`, which a cross-origin iframe denies by default and a
  `Permissions-Policy` header on your own page can deny to a script embed. All three fail
  **silently** — the locate control does nothing, copy-link does nothing, the share sheet never
  opens — so there was no way to discover this from the widget. See [Permissions Policy].

### Fixed

- **Long day names are whole in the When filter.** ([#773]) In Kannada the day buttons read "ಸೋ…"
  for "ಸೋಮ". Each button now takes the width its name needs, and beside the map the menu widens
  with them, from 320px to 367px in Kannada. The Filters panel on a phone and the add-a-class form
  size their days the same way, and that form's "How often?" answers too. On a phone narrower than
  360px the shortest days' buttons give up some width for it.

- **Kannada letters keep their undersides.** ([#773]) A line the atlas shortens with "…" cut off
  what hangs below it, such as the lower ಗ of "ಬೆಳಿಗ್ಗೆ". Nothing moves, in any language.

- **Tab reaches the place search before the map.** ([#770]) Tab went to the map's buttons and the
  map before the search field, which is drawn above the map on a narrow embed and beside it on a
  wide one. At every width it now takes the search, the filters, the map, then the list. With a map,
  nothing is drawn differently at any width, and a resize, such as a phone turned on its side, keeps
  the field and its keyboard focus.
  **With `map=false` from 728px wide**, the heading, the search and the list are now spaced as
  they are under 728px. The search sits 8px higher on the first screen and on a place's page; the
  list sits 24px lower on search results, 8px lower on the first screen under a guessed town, and
  where it was on a place's page. No parameter, origin or CSP changes.

- **Country flags show in a browser set to Turkish.** ([#772]) Flags of countries whose code has an
  `I`, such as Italy and India, were missing from the country list.

- **A `?locale=` naming a language we do not publish no longer turns the atlas English.** ([#768]) It
  is now ignored, as the guide has always said: a German page opened with `?locale=zz` stays German.

- **Greek and Kannada text is in the widget's own typeface.** ([#763]) A visitor reading the atlas
  in Greek or Kannada saw it in their system sans: the self-hosted faces carried no glyph for
  either script. Each script now has a face of its own, served from the widget's origin like the
  rest — `font-src` is unchanged, and no new origin enters your CSP. A browser still fetches only
  the subsets it draws, so a page in any other language downloads exactly what it did before.
  Cyrillic moved onto that same Greek face, which carries the identical range: a Bulgarian,
  Russian or Ukrainian page draws in a slightly different sans and fetches 14 KB where it
  fetched 25 KB.

- **In a right-to-left language, every control reads from the right.** ([#761]) The day and time
  buttons in the filters, the dropdown menus and the select boxes kept a left-to-right layout
  inside a right-to-left atlas, and their arrow keys, like the phone calendar's, moved the wrong
  way.

- **The security check in a form is named in your page's language.** ([#759]) The frame holding
  the captcha was named "Security check" in English for every visitor, so a screen reader read one
  English phrase in the middle of a registration, a correction or a report being filled in in
  another language. It now carries that name in the language the widget is running in, in every
  language the atlas offers. Nothing changes on screen.

- **"Show map", the place search and Register stay on screen on pages that set `overflow` on both
  `<html>` and `<body>`.** ([#732]) A stylesheet like that, such as
  `html, body { overflow-x: hidden }`, stops `position: sticky` from working anywhere inside the
  page. So "Show map" sat at the end of the list, below the screen. The place search, a class's Register button and the map beside a
  list also scrolled away instead of staying in view. On such a page the widget now holds them in
  place itself. Nothing changes on a page whose sticky elements already work.

- **The expanded map's list and the widget's dialogs scroll again.** ([#732]) With the map
  expanded, scrolling over the list beside it did nothing, by mouse wheel or by touch. The same
  went for a dialog's content, such as Filters on a phone. They now scroll, and your page behind
  them still stays put.

- **A place's page frames that place on a small map.** ([#729]) Fitting a state, a city or a
  search's results added a fixed 48px inside the map's own 20px margin, so a short map kept only a
  sliver for the place and showed most of the country around it: on a 350×583 phone, where the
  inline map is 161px tall, a page for Karnataka framed India. The border now shrinks with the map,
  but always leaves room at the top for a pin on the place's edge, and on the expanded map for the
  filter buttons. On a computer, places are framed a little more tightly too. Nothing to change on
  your side.

- **Menus, dialogs and the expanded map draw above your page even where an ancestor of the embed
  caps its `z-index`.** ([#734]) A theme whose content wrapper forms a stacking context (a
  `z-index` on a flex item or positioned element, `opacity` below 1, `isolation`) held every
  dialog at that wrapper's level, so a phone's Filters dialog opened under the site's header. They
  now draw in the browser's top layer, so no `z-index` of yours covers them, and an ancestor with
  `transform`, `filter` or `contain` no longer confines the expanded map: a `<dialog>` or popover
  of yours opened after the widget loads still covers them. Chrome and Edge before 114, and Safari
  before 17, keep `z-index: 2147483000`. This replaces the way to keep something of yours above
  them that [#724] described.

- **The Filters dialog, and every other menu and dialog, open above your header and cookie
  notice.** ([#724]) They used `z-index: 50`, so on a phone a header or cookie notice with a higher
  one covered the dialog's close button and its footer. They now share the expanded map's layer,
  `z-index: 2147483000`, and on a screen under 640px wide a dialog fills it and scrolls inside. See
  [the expanded map](docs/embedding.md#the-expanded-map) for keeping something of yours above them.

- **A place's number on a country or state page counts its online classes.** ([#719]) A city's row
  counted only its in-person classes, while the city's own page also lists its online ones, so
  Rome's row read 7 and opened on 10 classes. The row now counts every class the place's page
  lists, as a country's row on the home list already did. A place whose classes are all online
  still gets no row of its own; its classes stay under the page's "Online classes" row.

- **The Directions, Contact and Add to calendar menus stay open when tapped on an iPhone.** ([#712])
  In Safari on iOS 27, tapping one opened its menu and closed it again at once, on a page that wraps
  the atlas in an element the browser can focus, as Wix does (`<main tabindex="-1">`). Nothing to
  change on your side.

- **Those menus now open at all on an iPhone, whatever your page listens for.** ([#712]) Safari on
  iOS sends a touch's pointer events into the widget only where the page already listens for one,
  so on a page with no touch or pointer handler of its own — wemeditate.com and sahajayoga.nl both
  qualified — tapping Directions did nothing. The widget now adds that one listener itself, and
  removes it with the element; see [what the widget does to your
  page](docs/embedding.md#what-the-widget-does-to-your-page). Nothing to change on your side.

- **Picking a library or a hall by name now fills in its street.** ([#702]) In the add-a-class and
  correction panel, picking a building Mapbox files under its own name rather than its street —
  "Balham Library", the field's own example, and many libraries and halls like it — said "We
  couldn't find a street address" and picked nothing. Such a building now fills in the street it
  stands on, which the visitor can then place the pin on. A building whose address was found on
  another street, in another part of town, is no longer offered as the venue. Nothing about this is
  observable in the snippet, the parameters or the CSP: the same Mapbox origin answers the same two
  services.

- **Text boxes grow as a visitor types, and Grammarly leaves them alone.** ([#661]) The
  registration form's question box, the report form and the add-a-class notes now grow with their
  text, up to 240px, before they scroll, where the browser supports it (Chrome, Edge, recent
  Safari); elsewhere they keep their fixed size. They also tell Grammarly not to attach: a Safari
  Grammarly that failed to load its own styles broke the question box's layout as a visitor
  typed. A visitor who uses Grammarly no longer gets its suggestions in those boxes; the widget's single-line
  fields are untouched.

- **A class's description beside the map reads as body text, not semibold.** ([#660])

- **A page left open across one of our deploys keeps working.** ([#651]) We deploy `main` several
  times a day, and each deploy used to serve only its own files. A page open since before one of
  them would then ask for a chunk filename the new build no longer had, and the calendar, an
  event, registration, sharing or the map itself showed an error panel until the visitor
  reloaded. Each deploy now keeps serving the files the one before it served, for a week after
  they stop being built, so that page still loads what it asks for. Nothing about this is
  observable in the snippet, the parameters or the CSP. A page open for longer than a week can
  still lose a chunk, and the cure is the same as it always was: reload.
- **The atlas finds a header your theme pins only once the page scrolls.** Until then such a
  header is laid out absolutely at the top of the page, and the widget did not count it: a map
  expanded from the top of the page started under it, with its top controls out of reach, and the
  inline map and its search bar stuck under it as the page scrolled. An absolutely positioned bar
  with a positive `z-index` at the very top of the page now counts as your header, and until the
  inline map has found a header to stick below, it looks again as the page scrolls (see
  [The expanded map](docs/embedding.md#the-expanded-map)).
- **The expanded map stays below a header the widget found itself.** A second look, just after the
  map opened, could miss a fixed header that is not a `<header>` element and move the map back
  under it.
- **Your header no longer leaves a gap above the atlas's sticky bars when it hides on scroll.** Once
  the atlas has scrolled up under your header, it paints its own background behind it, so a header
  that fades or slides away (Wix's "Fades out") uncovers that background rather than the list
  scrolling past above the search bar and the map.
- **The inline map's picture fills its box.** It could stay at the size it was first drawn at,
  short of the box or past its rounded corner, until the window was resized.
- **The inline map keeps its controls as the page scrolls in Safari.** The credits, then "Expand
  map" and the Mapbox wordmark, could vanish from the map while it stayed on screen.
- **Back stays in view when you move between places inline.** Opening a place from further down a
  list scrolled the page back to the heading but left "Back to …", above it, under your header.
- **The external Register button's arrow takes the button's text colour**, where it was black on a
  dark button.
- **Clear's label no longer runs under the Language button** when the filter row starts on the
  left.
- **Picking a place in the map's search moves the map once.** ([#615]) The search box started a
  flight of its own toward the place, and the atlas's own framing of it cut in about a third of a
  second later. Once the map shows a country or closer, its suggestions now favour wherever it last
  stopped; a pan with the map zoomed out wider than a city used to drop that preference.
- **"Show map" no longer covers the end of a list on a phone.** ([#609]) It shows once the map
  has scrolled away and goes when the end of the list comes on screen, and a list that ends within
  a screen of its map never shows it.
- **No stray "…" after the Online tag in Safari.** ([#609]) Safari drew an ellipsis after the tag at
  the end of a class's title, though nothing was cut.
- **The online classes are headed "Online classes".** ([#609]) Back from a class opened there says
  "Back to Online classes".
- **Back says "Back to all classes" on the atlas's first screen.** ([#609]) In an embed, Back from a
  country, the online classes or the add-a-class form said "Back to the world map", but the first
  screen there is the list of every class, not a map.
- **On a phone, a class opened from a map pin shows its whole page.** ([#607]) Tapping a class's pin moved
  the bottom sheet to the class's own height, but the widget kept laying out the page for the stop
  it had left. Coming from a short stop, the class showed only its header and "Show more" over an
  empty panel; coming from a taller one, the "Register Now" bar sat in the middle of the sheet,
  over Directions, Contact and Share. The same happened whenever the sheet moved without a touch
  on it — content arriving on a deep link, or Escape. The page now follows the sheet wherever it
  moves. No parameter, origin or CSP change.
- **A hidden `<h1>` on your page no longer hides the atlas's heading.** ([#603]) An `<h1>` hidden
  from everyone (`display: none` or `visibility: hidden`, as a site builder's hidden element is)
  no longer counts as your page's title, so the atlas's own heading shows, as the `<h1>`. One
  hidden only visually (`sr-only`) still titles the page, and the atlas's heading then always
  shows, as an `<h2>`.
- **In a right-to-left language, a switch's knob stays on its track.** ([#610]) It used to sit off
  the track's edge.
- **The inline atlas reads a background your page paints in a layer of its own.** ([#603]) Wix and
  similar builders paint a section's background beside the widget's containers rather than on
  one, so the atlas took the page for white and painted white bands over the texture behind its
  search field and filter buttons. It now frames itself on such a background, as it does on any
  image.

- **Old `#!` links open the place they name again.** ([#599]) Links made before the route moved
  into `atlas` — `classes#!/gb/london`, or `classes#/!/gb/london` after a click — opened the page's
  own route or the world list, because the widget ignored every fragment. It now opens such a
  route when your URL names none of its own, and replaces the URL with today's shape
  (`?atlas=/gb/london`, or the path under `routing=path`), dropping the old fragment. Any other
  fragment is left alone. No parameter, origin or CSP change.

- **Links to the old `<syatlas-map>` atlas open the class or place they named.** ([#707]) Those links
  carry the old atlas's own numbers — `classes#!/events/1394`, `#!/areas/2`, `#!/countries/GB` — and the
  widget read a number as one of today's, so most opened "not found" and a few opened a different
  class. It now looks the old number up and replaces the URL with today's shape. A link whose class
  has ended opens your page's usual first view. No parameter, origin or CSP change.

- **The calendar's week view no longer jumps as its classes arrive.** ([#579]) Its loading screen
  drew the month view's shape: on a computer a full-width panel that then collapsed to the 352px
  side panel, and on a phone a header 40px short of the one that replaced it for any week carrying
  a year — so everything below the header moved. The week's dates now sit on their own line, under
  the Month / Week / List switch rather than beside it, at every width, which is 40px taller than
  before for weeks that used to fit one line and the same height for every other week. No
  parameter, origin or CSP change.

- **A country is named in your visitor's language everywhere, not only on its own page.** ([#572])
  The calendar's title, the Where button, the applied-filter chip, the place scope pill and the
  dead-link recovery offer each named a place for themselves. A Czech visitor browsing the UK read
  "Spojené království" on the country's page and "United Kingdom" in the calendar above it; two of
  the five showed the raw slug, "gb", before the region list arrived, and two showed nothing at
  all. All five now read the same name as the page. No parameter, origin or CSP change.

- **An event's structured data no longer publishes a region slug as the venue's name.** ([#572])
  Where a class's region and street both named nothing, `schema.org/Place` fell back to the
  region's URL slug, so a search engine was told a venue was called "r-do-catete-311". Such a
  place now carries no `name` at all, which is better structured data than a false one — the same
  rule `organizer` already follows. The town was and remains `addressLocality`, unaffected.

- **A visitor whose region has no English data reads their own date order.** ([#568]) A browser
  whose first language is pt-BR, ru-RU, tr-TR, es-MX, ar-EG or zh-CN kept its own clock but read
  US month-first dates — "Fri, Nov 13" where it writes "Fri 13 Nov". Those visitors now read
  their own order, their calendar's Month starts on their own first weekday, and their distances
  stay in kilometres. A visitor whose region does have English data — the UK, the US, Germany,
  Czechia, Australia, India — reads exactly as before. ⚠ A browser naming only `en`, with no
  region at all, is now read as the US and shows miles; it showed kilometres before. The share
  sheet's networks and the Directions menu's map apps are picked for that same region as soon as
  the widget renders, instead of standing on the universal set until the approximate location
  lands.

- **A place page's search box no longer jumps down when the page finishes loading.** ([#565]) The
  loading screen draws the city's own subtitle under its name, as the loaded page does, so the
  search box and everything under it stay where they were. A place with no subtitle of its own,
  and any place opened before the widget has read the region list, still move by one line (20px).
  The online classes page's loading screen carries its own line the same way. No parameter,
  origin or CSP change.

- **A screen reader can tell the expanded map from the panel inside it.** ([#560]) The dialog
  that an embed's "Expand map" button opens was named "Free meditation classes", the same as
  the panel inside it. It is now named "Map". Nothing visible changes.

- **The loading spinner turns, and loading placeholders pulse.** ([#540]) Both had stood still: the
  build renamed their animations and left the old names behind. Both stay still for a visitor
  who asks their device for reduced motion.

- **The place-search box is its normal height on touch screens.** ([#485]) On a phone or tablet
  it drew about three times as tall as intended (132px instead of 44px), pushing the list below
  it down the panel. No parameter, origin or CSP change.

- **An event's structured data now names your organization as the organizer.** ([#442]) The widget
  reads that name from the public name on your client record, and had been reading a field the
  CMS does not have, so `schema.org/Event` carried no `organizer` for any host. Set the public
  name on your record to have it appear; leave it empty and the organizer is omitted, as before.
  Nothing to change in your snippet or your CSP.

- **A map that opens in Japanese now asks Mapbox for its Japan worldview** ([#442]), which decides how
  disputed borders are drawn. The widget picks a worldview by the language it starts in, and
  Japanese was listed under a code no locale uses, so those visitors got the default (US) one.
  Chinese and the Indian languages already had theirs and are unchanged. The worldview is picked
  when the map is built, so switching language mid-visit still does not redraw a border. Nothing
  to change in your snippet or your CSP.

- **A cluster tapped after the bottom sheet moved now zooms in around where the sheet is.** ([#442]) On a
  phone, a view that leaves the camera alone — the calendar, or the online classes opened from
  another view — kept the spacing from before the sheet was dragged, so the tap could zoom the
  cluster in under the sheet, or far above it, until the map was next moved by hand. Nothing to
  change in your snippet or your CSP.

- **Registering with no connection now fails and says so, instead of spinning.** ([#442]) A visitor whose
  browser was offline when they pressed Register got a button that spun with no message, and the
  registration was then sent by itself once the connection came back, for as long as the page
  stayed open — after they might have given up, or registered a second time. The attempt is now
  made straight away, the form reports "You appear to be offline.", and nothing is left waiting
  to send later. The report form already behaved this way. Nothing to change in your snippet or
  your CSP.

- **Closing a dialog puts the keyboard back on the control that opened it.** ([#432]) The
  "Report an issue" dialog returned focus to the top of your page instead, so a keyboard viewer
  who closed it started again from the beginning. Escape and the × both land back where they
  came from now.

- **A keyboard no longer stops on the spam check before it has anything to show.** ([#432]) The
  registration and report forms mount a challenge frame that stays empty until Cloudflare wants
  a click. It was still a Tab stop, so a keyboard viewer landed twice on something invisible.
  It now leaves the tab order and the accessibility tree until it is asked for.

- **The place-search field now tells a screen reader when suggestions appear.** ([#432]) The
  field announces itself as a combobox, and never said whether its suggestion list was open, so
  the one thing that announcement exists for was never read out.

- **A map you gave a height now scrolls with your page on iPhone and iPad.** ([#424]) On iOS, the
  map inside a sized `<sahaj-atlas>` fell behind its box as the page scrolled, and could disappear
  from the box entirely. Android and desktop browsers were not affected. Nothing to change in your
  snippet or your CSP.

- **A snippet in your `<head>` now waits for your page before it renders.** ([#411]) Since [#409]
  `auto.js` runs as a plain script, so a tag in `<head>` — which is where Wix's Custom Element
  puts it — could run before the browser had read your `<body>`. The widget then had nowhere to
  go: the console said "could not find a place to render" and nothing appeared, or, from a tag in
  the body, a second `<sahaj-atlas>` was created above your own and yours stayed empty. The loader
  now waits for your page to finish parsing. Nothing to change in your snippet or your CSP, and a
  tag written with `type="module"` never reached this — it was already waiting.

- **The script embed now loads on Wix.** ([#409]) Wix's Custom Element adds `auto.js` without
  `type="module"`, and the file could not run that way: the console said "Cannot use import
  statement outside a module" and nothing rendered. `auto.js` now runs either way and starts the
  loader from a second file on the same origin, `loader.js`, so your snippet and your CSP stay as
  they are. Keep `type="module"` wherever you write the tag yourself — a plain script tag holds up
  your page while it downloads. If an optimizer combines or inlines `auto.js` into another file,
  the console now says "could not find the auto.js script tag"; exclude it.

- **A class with no real venue shows an area, not a pin.** ([#374]) About a dozen listings give
  only a town, such as a class at a volunteer's home, so the map pinned the town's centre as if it
  were the venue — one landed on a supermarket, with Directions to it. Those listings, and every
  inactive one, now draw a soft area around the town, show only the town's name, and offer no
  directions. No change to your snippet or CSP.

- **Class times say whose clock they are.** ([#380]) An online class showed the visitor's time, then
  the host's with no label, and the two could fall on different days. Each time now names its
  city, such as "3 AM London time" with "Mon 8 PM Toronto time" under it. An in-person time is
  named only when the visitor's clock differs from the venue's, and stays unlabelled where the
  listing names no timezone. The calendar says the same in one line under the grid whenever it
  holds an online class. No change to your snippet or CSP.

- **The map draws the world once.** ([#370]) On a wide embed the whole world repeated two or
  three times across the map, so a class near the dateline appeared as two or three circles. The
  world view now fills the map with a single world, and zooming out stops where one world is as
  wide as the map. The map still pans on across the Pacific, and a link or a search still frames
  any class exactly where it sits. No parameter, origin or CSP change.

- **The dark theme is readable throughout, and the browser's own chrome follows it.** ([#370])
  Typed search text was almost invisible on the dark panel and its focused box drew a dotted
  border; the locate and info controls on the map stayed white; date fields showed dark icons on a
  dark field and opened light pickers; and the calendar turned purple. All four now take the
  atlas's own colours. On the standalone page `sahajatlas.com` the document background and the
  `theme-color` meta follow the theme too, so a phone tints its status bar to match. Within an
  embed the host's page keeps its own `theme-color`; only the widget's own surfaces change. No
  parameter, origin or CSP change.

- **Smaller display repairs.** ([#370]) Search suggestions span the panel instead of sitting
  narrower than it, with the result counts no longer peeking out beside them. A class available by
  request is no longer labelled "ONE-OFF EVENT". An address no longer repeats the town ("Brno,
  Brno"). The settings cog no longer covers the list and the sign-up form on a map-less embed
  (`map=0`). The × on a filter tag keeps its drawn size but takes a 44px tap area on a touch
  screen. No parameter, origin or CSP change.

- **An embed inside a closed tab or accordion now fills its box when opened from a shared
  link.** ([#371]) A page whose URL carried `?atlas=` loaded the widget at once, while the element
  was still hidden and measured 0×0, so the widget took the whole browser window: when the tab
  opened, its panel floated over your page's top-left corner and your box stayed blank. A deep
  link now loads at once only into an element that is on the page, and otherwise waits for it to
  be shown, as an embed with no route always has. No change to your snippet. See
  [Sizing the element](docs/embedding.md#sizing-the-element).

- **A slow security check no longer replaces the Atlas with an error.** ([#371]) The widget used
  to give the hidden captcha check 10 seconds before showing "This Atlas can't run on this page".
  It now waits 20 seconds and tries once more before deciding, so a page whose CSP refuses
  `cloud.sydevelopers.com` under `frame-src` sees that screen after about 40 seconds rather than 10. A domain SahajCloud refuses outright is still reported at once.

- **Phone fixes from the 6 November check of the live site.** ([#369]) A class's bottom sheet now
  opens as tall as the class needs, up to near full, so the Register bar no longer covers its
  address and no longer slices a line in half on a small phone — one drag down still stopped at the
  usual third-height, until [#496]. A place's first classes are framed above the open sheet instead of under it,
  and a link to a class that is no longer there frames the place the link names rather than the
  whole world. On a touchscreen the first tap on a pin opens the class: the timing popover now
  shows only where there is a real pointer, and on a desktop it names the class above its timing.
  "Find my location" waits 30 seconds rather than 6, so allowing location slowly no longer puts
  "Location not available" over the right results. On iPhone the From and To date filters no
  longer overlap, tapping a sign-up field no longer hides the form, no see-through panel is left
  over the map when the keyboard closes, and dragging the panel down from its list no longer
  shakes or pulls Safari's page with it. No parameter, origin or CSP change.

- **A full-window map on a phone keeps clear of a notch — if your page asks for it.** ([#369])
  The widget now reads `env(safe-area-inset-*)` for its panel, its peek strips and the map's own
  controls, so a phone held sideways no longer puts a camera cut-out over them. Those values are
  **zero** unless your viewport meta tag carries `viewport-fit=cover`, which is your page's call
  rather than ours — see "Sizing the element" in the embedding guide. Nothing breaks without it,
  and a contained embed is unaffected either way.

- **Closing your phone's own share sheet no longer takes the Share button away.** ([#366]) The
  browser reports a dismissal the same way it reports being refused, so cancelling the sheet
  swapped the button for the copy-and-links list. Only a sheet the browser will not open falls
  back to that list now, which is what the [Permissions Policy] table describes.

- **A registration that never reached us no longer blames the security check.** ([#365]) Atlas
  registrations were failing in production: SahajCloud refused the browser's preflight for the
  header carrying the security check's token, so the sign-up was never sent, and the form asked
  the visitor to do the check again — advice that could not work, since the check had passed.
  The refusal itself was fixed in SahajCloud ([SahajCloud#1085]). Here, a request that got no
  response at all now says the connection or the server is at fault, in the error colour rather
  than the blue a refusal uses; a response that may have spent the token keeps the old sentence. A
  smoke case now replays the widget's own preflight, so the next such break fails a test lane
  rather than every visitor.

- **A direct link to an online class now zooms the map to its region.** ([#363]) An online
  class usually has no location of its own, so a link to one, such as `…/ca/ontario/toronto/720`,
  opened the class over the whole-world map. It now frames the class's region, as a region link
  does, and a direct link to an Online Classes drawer frames the same way. A region is drawn
  from the in-person classes under it, so where it has none the map climbs to the nearest
  region that has some — a city running only online classes zooms to its province rather than
  staying on the world map. A link whose whole country runs only online classes still opens on
  the world map, since there is nothing to zoom to. Opening the class from inside the widget
  still leaves the map where the visitor has it. No parameter, origin or CSP change.

- **Under `routing=path`, a failed client-record read no longer drops you to query routing.** ([#351])
  Any failure to read the record — SahajCloud down or erroring, not only a refused key — fell
  back to query routing, printed a warning blaming your record for a missing canonical embed, and
  once the visitor pressed "Try again" wrote `?atlas=` URLs under your path prefix. Only a refused
  key falls back now, to the configuration-error screen as before. Anything else — a 5xx, an
  offline visitor — reaches the widget's own error screen, with a "Try again" that re-reads the
  record: the same screen a query-mode embed already showed for the same failure, so neither mode
  answers an outage worse than the other. Its copy is translated like the rest of the widget, so
  an outage that takes the translations too leaves it in English. It offers no "Report an issue"
  control, since the report form mounts below the point where path mode waits. No parameter,
  origin or CSP change.
- **Opening on your client record's home region no longer adds a history entry.** ([#351]) The first
  open navigated to the region by pushing an entry onto your page's history, so the visitor's
  first Back press only moved the widget back to the world list and a second one was needed to
  leave your page. It now replaces your page's entry, as the widget's own mount already did
  ([#112]). Your `atlas` default under `routing=path` opens the same way. No parameter, origin or
  CSP change.
- **An online class reads in the visitor's own time throughout.** ([#351]) Its weekday and date were the
  visitor's but its time was the host's, so a Wednesday 7:30 PM class hosted from Prague read
  "Every Thursday · 7:30 PM" in Sydney. The whole line is now the visitor's — "Every Thursday ·
  3:30 AM", as the calendar and the date filters already had it — and the faded line under
  "Hosted from Prague" gives the host's own clock, "Wed 7:30 PM", wherever the two differ — with
  no place name, since the line above it already names the city. That line used to name the visitor's region from the `ipwho.is` lookup, so an online
  class no longer starts that lookup: it runs only for the "classes near you" prompt. No
  parameter, origin or CSP change.
- **"Find my location" says when it could not get a location.** ([#321]) A declined prompt, an
  unavailable position or a timeout used to leave the button doing nothing; a short dialog now
  says so and points at the place search. A permission the visitor had already blocked before
  the map loaded still shows the control disabled, as before. Nothing to change on your side.
- **A class shows the room inside its venue.** ([#316]) Where a manager has set one, the class
  view names the room on its own line above the street address. List cards and the
  registration summary are unchanged.
- **The map credits Mapbox again, where you can see them.** ([#324]) The Mapbox wordmark sat
  in the corner the panel covers on a wide embed and the bottom sheet covers on a narrow one,
  so it was never visible, and the attribution control was switched off altogether — both are
  required by Mapbox's terms. A compact attribution button now sits in the map's top right
  corner, beneath the locate control, at every embed size, and the wordmark sits at the bottom
  right — clear of the panel on a wide embed, though the bottom sheet still covers it on a
  narrow one. Nothing to change on your side: no new origin, no new permission, and they are
  inside the widget's own element as every other control is.
- **The Register bar no longer covers a class page's other actions on a phone.** ([#320]) At the
  sheet's default height the pinned "Register Now" bar sat over the Directions / Website /
  Contact / Share row: the circles were cut in half, their labels hidden, and the covered half of
  each tap area did nothing. Those four actions now ride the bar itself, under the button, so the
  row is whole and there is only ever one of it — a visitor still reaches the class description
  and the address by dragging the sheet up, as before. The bar also leaves room for the home
  indicator on phones that have one. No parameter, origin or CSP change.
- **The calendar's Month button now shows a month on a phone, instead of a day list.** ([#331])
  Below 768px the calendar drew a day-by-day list while the switch said Month, and pressing
  Month changed nothing — the third-party grid refuses its month and week layouts at that width
  and silently substituted the list, with no way for our own header to find out. Month now opens
  a month date-picker over the chosen day's classes, and the lit button always matches what is on
  screen. Week is hidden below that width, where a seven-column time grid was never readable, so
  a narrow embed offers Month and List and a wide one offers all three; a visitor who picked Week
  on a desktop gets it back when the space returns. The settings control also reappears on a
  phone in month view, where it had been hidden. Nothing above 768px changes, and no parameter,
  origin or CSP change.
- **A class that runs past midnight shows its times, not two dates.** ([#325]) A 9:30 PM session
  ending at 12:30 AM read "10/27/2026, 9:30 PM – 10/28/2026, 12:30 AM" on the class page and the
  list cards, because the browser's own range formatter adds both calendar dates once the two
  ends fall on different days. It now reads "9:30 PM – 12:30 AM", in each language's own
  convention. No change for you to make.
- **A chosen date on the registration form looks chosen again.** ([#329]) The selected card
  filled with your brand colour, but the radio mark inside it stayed an empty ring, because the
  browser drew that mark in the same colour as the card behind it. The mark now takes the card's
  contrasting colour, in light and dark themes and under your own palette. No change for you to
  make.
- **Filling in a form no longer slides the widget off its own panel.** ([#326]) On a phone-sized
  sheet, tapping a field low in the registration form scrolled the whole panel away: the header
  left the screen, a blank band took its place, and the buttons floated over nothing, with no
  scrollbar and no gesture to bring it back. In a [contained embed][Sizing the element] the same
  tap carried the entire widget out of the box you sized, and in a [compact card] out of the
  dialog it opens. Fields now stay clear of the sticky Register bar as well. Nothing to change on
  your side.
- **Tapping a form field on a phone no longer zooms your page in.** ([#322]) iOS Safari scales
  the whole page when a focused field is under 16px, and the widget's fields were 13px (the
  place search, 14px) — so a visitor who tapped the search, a filter or the registration form
  was left on a magnified version of your page, with nothing of ours able to undo it. Every text
  field now renders at 16px on any touch device, whatever its width, and on any screen narrower
  than 768px. A desktop embed driven by a mouse keeps the 13px fields it had, so it looks exactly
  as it did; a narrow embed in a column on a desktop gets the 16px ones. A long option label in a
  dropdown now ends in an ellipsis on one line, where it used to wrap to three lines or push the
  arrow out of the field — bigger text reaches that point sooner. Nothing for you to change, and
  no CSP or parameter change.
- **The panel no longer flickers halfway down on every navigation.** ([#312]) Since the widget
  moved into its shadow root ([#236]), each change of view showed the arriving view in the lower
  half of the panel for the length of the fade, before it jumped to the top. The fade relied on a
  `<style>` element the animation library appended to your `<head>`, which cannot reach inside
  the shadow root. The views now overlap for the fade instead, so nothing is added to your
  `<head>` while the panel changes view. No change for you to make.
- **Panels have their shadows, list rows their separators, and form fields their outlines
  again.** ([#311]) Since the widget moved into its shadow root ([#236]), Chrome, Edge and other
  Chromium browsers drew it with none of them: the `@property` registrations its borders and
  shadows depend on were declared inside the shadow root, where those browsers ignore them. They
  are now registered on your document, as
  [What the widget does to your page](docs/embedding.md#what-the-widget-does-to-your-page)
  already said they were — one constructed stylesheet on `document.adoptedStyleSheets`, holding
  the same 62 `--tw-…` names and nothing else. No CSP change.
- **The calendar view shows its grid in an embed again.** ([#311]) Since [#236], the month,
  week and list views showed their header over an empty body on every host page, because the
  calendar library looked its own elements up on your document, which cannot see into the
  shadow root. With that fixed, it also stopped writing its grid sizing and calendar colours
  onto your page's `<html>` element as inline style properties — inside the widget they had
  collapsed the week grid and left online classes uncoloured.
- **Your page's text colour no longer tints the widget's copy.** ([#262]) `color` is one of the
  six inherited properties the widget restates on its own root, and for `color` the restatement
  had never worked — it named an internal variable that nothing declared, which voids the whole
  declaration and hands the property straight back to your page. So a theme setting
  `body { color: … }` recoloured every line of widget copy that carries no colour of its own.
  Widget text now renders in its own near-black, or near-white in dark mode, whatever your page
  sets. If you were relying on the widget inheriting your text colour, it no longer does, and
  that was never the documented behaviour. The other five properties were unaffected.
- **`atlas=` on the script works under `routing=path`.** ([#250]) It was ignored there: the
  widget always opened your page's root on the world list. It now navigates to your default
  when the interface first opens, as it does for a client record's home region, and outranks
  that region. Query routing is unchanged. See [`atlas`, and how the route is chosen].
- **On a regional locale, the recommended order promotes events in the visitor's own language
  again.** ([#223]) Two of the languages you can offer are regional — Brazilian Portuguese and
  Australian English — and on those every event counted as foreign, so the default order fell
  back to deciding on distance alone. A visitor on Brazilian Portuguese now sees Portuguese
  classes above equidistant ones in another language, as a visitor on any other locale already
  did. No parameter and no origin changes, and `closest` and `soonest` were never affected.

### Removed

- **The `compact` parameter is gone.** ([#161]) It was documented with three values (`auto`,
  `always`, `never`) and read by nothing, so no embed's behaviour changes by removing it; a
  stray `compact=` on your script URL is now ignored like any other unknown parameter. The
  widget measures, and there is no longer a way to override that — a knob for a measurement we
  can get right is a setting you would have to maintain forever, so a slot measured wrongly is
  a bug worth reporting instead.

### Changed

- **The widget no longer names itself anywhere a visitor can see.** ([#156]) The accessible name of
  the embed's landmark, the "on Sahaj Atlas" link on the share and registration cards, the
  app-level error title, the calendar file's `PRODID` and the typeface's family name are all
  neutral now, across all ten locales. The atlas reads as your events feature, not as a product
  inside your page.

  The event-details card on the share and registration drawers **no longer carries an outbound
  link** to the event's own atlas page. It was never correct — and once canonical URLs point at the
  owning site it would have become a link from your page back to your page.

- **Your CSS can no longer reach into the widget** — with one documented exception. ([#156]) A
  global `button { … }`, `a { color: … }`, `letter-spacing` or `font-family` on your page used to
  restyle the widget's insides; it now stops at the boundary. **A rule carrying `!important` still
  gets through**, because outranking it would mean using `!important` ourselves and beating our own
  styles too — see the note in the integrator guide.

- **You can set the widget's typeface** to one your page already loads, with the `--sy-font-sans`
  custom property. No extra request, no CSP change; unset, it uses the self-hosted face as before.

### Fixed

- **A smaller root font size on your page no longer shrinks the side panel.** ([#242]) On a theme
  that sets `html { font-size: 62.5% }` — Twenty Twenty and OceanWP both do — the panel measured
  about 220px instead of 352px, list labels wrapped (on some themes mid-word, "Kingdo/m"), and the
  map kept framing results around a 352px panel, off-centre beside the narrower one. The widget now
  sizes its layout in pixels, so your root font size no longer reaches it. The calendar view is the
  one exception: its grid comes from a third-party theme sized in `rem`, so its text renders smaller
  on such a page. Nothing to change on your side. See
  [What the widget does to your page](docs/embedding.md#what-the-widget-does-to-your-page).
- **Translating your page no longer breaks the widget.** ([#240]) Google Translate, GTranslate and
  Weglot's JavaScript mode rewrote text the widget was still managing, and its next update threw
  it onto its error screen. The widget now carries `translate="no"`, so page translators skip it:
  it stays in the language it chose, and a visitor can switch from its settings menu. A plugin
  that ignores the attribute needs `sahaj-atlas` excluded — see
  [the widget follows your page's language](docs/embedding.md#the-widget-follows-your-pages-language).
- **A widget that fails to load now says so in the console.** ([#240]) When `embed.js` or one of
  its chunks could not be fetched — a blocker, a CSP rule, a stale copy cached at your edge — the
  slot stayed empty with nothing but an anonymous unhandled rejection. The loader now logs one
  `[sahaj-atlas] could not load the widget` line, with the browser's error naming the URL.
- **The widget mounts on pages that patch `requestIdleCallback`.** ([#240]) A consent manager or
  performance script that made it throw, or never call back, left an empty slot and a silent
  console. The loader now falls back to a timer, so the widget boots at most two seconds late.
- **The compact card's full-screen overlay shows its interface again.** ([#234]) With
  `routing=path`, or a client record with no brand colours, it opened as a bare map with no
  search, list or close button: its overlays attached to your page's `<body>`, outside the
  widget's styles. In path mode its brand colours were also written onto your `<html>` as inline
  CSS variables, and so was its light/dark class once the setting changed. All of it now stays
  inside the widget's element.
- **Your site's header no longer covers the full-screen overlay.** ([#234]) A header with a
  `z-index` above 50 painted over the overlay's controls, and clicking it closed the overlay. The
  overlay now stacks above your page's chrome — see the [compact card].
- **Registering for a class, and reporting an issue, both work again.** ([#213]) The two
  addresses they posted to were deleted on the CMS side, so every registration failed with the
  generic "Something went wrong" panel and every issue report reached nobody. Both now post to
  the CMS's one submission intake. **Nothing changes for your CSP** — the same origin
  (`cloud.sydevelopers.com`) on a different path, and no new origin.

  Two things a visitor can see. A class that is full, ended, closed or run elsewhere is still
  refused by the request that tried to register, with its own sentence rather than the generic
  one — that was the property most at risk in the move. And a class that has since been deleted
  now says "something went wrong" and lets the visitor try again, where it used to fail outright.

  This also supersedes the warning on the [#195] entry below: **reports do reach us now**, wherever
  your atlas names a contact form. Since [#216] they go to that form's own recipient, or to the
  standard contact address where the form names none. An atlas naming no form offers no
  report-an-issue link at all.

- **Registering for an event works again.** ([#195]) The form posted to an address the CMS had
  removed, so every attempt failed with the generic "Something went wrong" panel. It now goes to
  the CMS's single intake. A full or ended event still says so specifically rather than failing
  generically, and the registration itself is recorded before the form answers. The confirmation
  email now goes out from a background job a moment later, with retries behind it, rather than
  being attempted once while the visitor waits. Long answers now stop at the length the CMS
  accepts, rather than failing the whole registration once it is too late to say so. Nothing about
  the snippet, the origins the widget contacts or your CSP changes.

  ⚠ **Reporting an issue was still broken at this point**, though it moved to the same intake.
  The CMS required every report to name a form, and this widget's reports had none to name — they
  were meant to reach the standard contact address. **[#213] above fixed it.** Nothing else in the
  widget ever depended on it, so the gap cost only that one fallback screen.

- **`?locale=` on your page URL now matches whatever the casing.** ([#205]) `?locale=PT-br` was
  treated as naming no language at all, so it fell through to the `locale` parameter on your
  snippet — a page URL asking for Portuguese could open in the language you had pinned instead.
  Links the widget writes itself were never affected; this is about a link you or a visitor wrote.

- **Registration forms ask the event's questions again.** ([#192]) A class whose organiser had
  enabled questions like "How did you hear about this event?" showed a form with none of them for
  roughly four weeks — the visitor was asked only for a name and an email, and the organiser
  received a registration with the answers missing. Every enabled question is back on the form, in
  the order the organiser sees them. Nothing about the snippet, the origins the widget contacts or
  your CSP changes.

  **The four questions are also worded as the organiser wrote them**, in every language the widget
  offers. The form used to ask "Have you experienced this meditation before?" while the organiser's
  notification email printed the answer under "Have you practised Sahaja Yoga meditation before?" —
  two different questions, one answer. The wording a visitor reads now matches the wording the
  organiser set up and reads back.

- **Switching language no longer re-encodes the rest of your page's URL.** ([#181]) When a visitor
  picked a language, the widget rewrote the whole query string rather than the one parameter it was
  adding — so a readable `?atlas=/gb/london` came back as `?atlas=%2Fgb%2Flondon`, and a parameter
  of your own carrying `%20` came back with a `+`. Both forms mean the same thing to any parser, so
  nothing broke; what suffered was the legibility of a link a visitor copies. The widget now edits
  only the pair it is writing and leaves every other pair byte for byte as your page had it.

- **Tapping a pin from a set of search results no longer zooms out to the whole world first.**
  The map now goes straight from the search to the class. The outgoing panel was still steering the
  camera for a moment after the visitor had left it, and reset the view to the whole planet a beat
  before the class was framed — so the map zoomed all the way out and then flew all the way back in.
  Pressing Search from inside a region no longer throws the map out to the world either.
- **Opening a link straight to a region or a class arrives there instead of flying in from space.**
  The map used to appear showing the whole world and then play a long zoom across it to reach the
  place the link named. It now loads quietly behind a blurred panel and is simply _there_ when it
  is ready. Moving between levels inside the atlas still animates, unchanged.
- **The language menu lists every language in its own language.** It was labelling the options in
  whatever language was currently on screen — so a French visitor looking for English was offered
  "anglais", and someone who could not read the current language had no way to find their own. The
  list now reads: čeština, Deutsch, English, español, français, magyar, Nederlands,
  português (Brasil), русский, українська.

- **The `theme` storage key is namespaced.** ([#156]) It was the bare string `theme`, so a page
  storing its own light/dark preference under that name had it read and overwritten by the widget —
  a collision the integrator guide has admitted for months. It is now `atlas.theme`, and the old key
  is read once (never written) so nobody loses a choice they already made.
  `sahajAtlas.geolocationPromptDismissed` becomes `atlas.geolocationPromptDismissed` at the same time.

- **Structured data no longer credits the wrong organisation.** ([#156]) The `schema.org/Event`
  JSON-LD hardcoded "We Meditate" as the organizer of every event in the world. It now takes the
  name from your client record, and **omits the field entirely** when there isn't one — an absent
  optional property being better structured data than a confidently false one.

- **The widget's route is now a query parameter on your own page's URL, not a fragment.** ([#154])

  ```
  before   your-site.example/classes#!/gb/london
  now      your-site.example/classes?atlas=/gb/london
  ```

  **This is why the rest of the SEO work is possible.** No search engine has ever treated a
  fragment as a distinct URL — the `#!` scheme was deprecated in 2015 and dropped in 2018 — so
  every event on every embed used to be the same URL to a crawler. A query string is a distinct,
  indexable URL, and it needs no server configuration from you.

  Four things change for you, all of them improvements:

  - **Your page's `#anchor` is no longer our business.** The widget never reads or writes the
    fragment. A page loading at `#respond` scrolls where you expect and the widget routes normally
    beside it — where before it had to guess which of you owned the fragment, and routed off-URL
    when it guessed you did.
  - **In-widget links are real links.** Middle-click, "copy link address" and open-in-new-tab now
    give somebody a working URL on your site. Previously they produced a URL on your origin that
    usually 404'd.
  - **Share links name the event, not the screen.** Sharing from the share or registration drawer
    used to hand over the drawer's own URL; it now resolves the event's own route.
  - **Your other query parameters are preserved.** We set and read exactly one, `atlas`.

  **Old `#!/…` links are not translated.** A visitor arriving on one gets the embed's default
  route. There is no migration shim, deliberately.

  `routing=path` shipped later in this same release — see its entry above.

- **The snippet is now a single script tag, and configuration moved onto its URL.** ([#149])

  ```html
  <!-- before -->
  <script type="module" src="https://sahajatlas.com/embed.js"></script>
  <sahaj-atlas api-key="…" map="false" locale="fr"></sahaj-atlas>

  <!-- now -->
  <script type="module" src="https://sahajatlas.com/auto.js?key=…&map=false&locale=fr"></script>
  ```

  **There is no element to add and no attribute to set.** `<sahaj-atlas>` and all nine
  attributes are gone; the script inserts the element where you put the tag, and every setting
  is a query parameter. `api-key` became **`key`**; every other name is unchanged, and the
  `false`/`0` rule for the boolean parameters is unchanged.

  Why, since it is your platform rather than our preference that forces it: WordPress strips
  `<script>` and unknown attributes from saved content for anyone below Administrator — and for
  **every** Site Administrator on multisite — while Wix gives you a bare script URL plus its own
  attribute panel. One mechanism on the URL behaves identically everywhere, and the only thing a
  sanitizer can now destroy is the whole snippet, which is a visible failure rather than a widget
  that mounts with half its settings missing.

  **The parameter list is deliberately shorter than the attribute list was.** Six in total:
  `key`, `locale`, `map`, `routing`, `atlas` and `compact`.

  - `base-path` became **`atlas`**, and it is now a _default_ rather than an override: a route
    already on your page's own URL always wins, because that is a visitor who deep-linked or
    followed a shared link.
  - **`analytics`, `geolocation` and `error-reporting` are gone.** Each flow is designed so that
    it does not need an opt-out — analytics is cookieless and aggregate, crash reports carry no
    cookies or session replay and reduce your page to origin and path, and the location lookup is
    a keyless city lookup whose answer is discarded. If one is still a problem for your privacy
    notice, it becomes a setting on your client record rather than something a page editor can
    flip.
  - **`name`, `primary-color` and `secondary-color` are gone.** Your display name and palette are
    the same on every page you embed on, so they live on your client record — making them
    per-embed only created the opportunity for two of your pages to disagree.
  - **`mount` is gone.** The path prefix for `routing=path` comes from your client record, which
    is the same value your canonical URLs are composed from — a second copy on a script tag could
    disagree with it, and a canonical that names a URL not restoring the view is the exact failure
    canonicals exist to prevent.

  A leftover value for any removed parameter is ignored rather than misread.

- **The file you load is `auto.js`, a ~3 KiB loader — not the widget.** ([#149]) It works out
  what your page supports and fetches the widget only when the embed is near the viewport. An
  embed below the fold now costs your visitors **3 KiB instead of 372 KiB** until they scroll to
  it, which is a direct improvement to your page's Core Web Vitals.

  `embed.js` still exists at the same origin but is no longer a file you reference — it is what
  `auto.js` fetches. **Pointing a snippet at `embed.js` will no longer work**, because it no
  longer reads any configuration of its own.

  Put the snippet in the body, without `async` or `defer`: the loader reads its own tag to find
  both its settings and its position.

- **The widget now observes what kind of embed your page has** — top-level or framed, whether the
  URL can be written, whether a query parameter survives your router. It is what lets us tell
  which of your pages can act as the canonical atlas page for your region without asking you to
  keep that answer up to date by hand. ([#149]) Nothing left your page for this until the
  receiving endpoint existed; see the embed report under **Added** for what is sent, and when.

- **An element removed and immediately re-added — what page builders like Elementor do when they
  rearrange a layout — no longer throws away the cached data.** Teardown now waits a moment for
  the element to come back. ([#149])

- **A second copy of the snippet now says so.** The loader marks the element it takes charge of,
  so a duplicate renders nothing and logs a console warning instead of silently adopting the first
  widget and discarding its own settings. One widget per page remains a real constraint: two would
  both write the same `?atlas=` parameter and fight over it. ([#149])

- **Both root files now revalidate instead of going stale.** ([#148]) `auto.js` and
  `embed.js` are served with `Cache-Control: public, max-age=0,
must-revalidate`, pinned rather than left to the CDN default. The production domain had been
  serving a four-hour freshness window on files that import content-hashed chunks by name — the
  stale-loader failure the guide warns about — while the `pages.dev` host every check ran against
  served `max-age=0`. Nothing for you to change; if you cache these at your own edge, don't.

### Added

- **A readiness marker on your `<html>` element**, set once the widget has actually
  mounted and removed again if it unmounts:
  `data-sahaj-atlas-ready='{"v":2,"routing":"query","topLevel":true,"urlWritable":true}'`.
  It exists so the CMS can load your page and confirm for itself that the embed works
  before treating it as your region's canonical page — what the widget claims about itself
  is not evidence. It is written after render, never on script load, and nothing on your
  page needs to read it. ([#159])
- **The embed report is now actually sent**, to `POST /api/clients/report` on the API
  origin your CSP already allows — no policy change needed. Three things a host can
  observe. It reports on **every** load rather than only when something changed, so "last
  seen" distinguishes a live embed from a removed one; repeat reports of an unchanged page
  collapse server-side into at most one write in any 6 h window. It still sends your
  **origin and path only**, with one exception: a WordPress **`?p=<number>`** permalink is preserved,
  because discarding it reported every post on a default-permalink site as the same page.
  Anything else in the query is still dropped, `?p=123&utm_source=…` included. And a
  refusal — your domain missing from the service's allowed-domains list, or the 50-mount
  cap — is a console message, never an error in your page. ([#159])
- **This changelog**, so a host can see what changed under an embed that updates itself.
  ([#94])
- **Opt-in crash reporting via Sentry**, behind the build-time `VITE_SENTRY_DSN`. With no
  DSN configured nothing is fetched or sent. The SDK is lazy-loaded, the host page's URL
  query and fragment are stripped from reports, the scope is isolated from any Sentry the
  host runs itself, and the transport latches off after a single CSP refusal rather than
  retrying per error. ([#123])
- **Add-to-calendar links** (Google, Apple/ICS, Outlook.com, Office 365, Yahoo) on the
  registration confirmation. ([#127])
- **A pause control on the image carousel**, keyboard-operable and localized; autoplay is
  suppressed entirely under `prefers-reduced-motion`. ([#119])
- **An accessible name and landmark on the widget root** — `lang`, `dir` and a localized
  `role="region"`. ([#112])

### Changed

- **The eager first-load payload fell by roughly 100 KiB gzipped** — 481.8 → 382.1 KiB
  standalone and 483.3 → 383.6 KiB for the embed — by moving the calendar, registration and
  share drawers behind lazy seams and flattening the embed's import graph so a host
  discovers the whole eager graph in one parse. A later dependency bump took both to
  ~370 KiB. ([#121], [#137])
- **Hosts must allow `script-src` for the origin the widget is loaded from.** Code splitting
  means the entry now fetches further chunks at runtime, so a policy that allows the
  `<script>` tag but not subresource fetches yields a widget that loads and then fails on
  the calendar, registration and share presses. ([#121])
- **`connect-src https://*.sentry.io` is a new (optional) ask**, only relevant to a
  DSN-configured build. Omitting it is supported. ([#123])
- **Fewer requests from the host page**: a 30-second global freshness floor, retries cut to
  one with jitter and never on a 4xx, and hover-prefetch gated behind a 150 ms dwell with at
  most two in flight. ([#118])
- **Only one `<sahaj-atlas>` per page.** A second concurrent element is now refused with a
  console warning rather than silently sharing the first element's API key and theme root,
  and a duplicated `embed.js` script tag is a no-op with a note instead of throwing a
  `NotSupportedError` into the host page. The element releases its claim when disconnected,
  so a page builder re-rendering its canvas is not locked out. ([#112])
- The results list is capped at 400 revealed rows, down from 1,000, to bound the DOM the
  widget grows inside a page it does not own. ([#125])
- Swiper upgraded from 11 to 12. ([#119])

### Fixed

- **The widget no longer restyles the host page.** Every selector it ships is confined under
  `:where(.sy-atlas)` and every `@keyframes` is namespaced by a build-time PostCSS pass,
  with a post-build gate (`pnpm assert:css`) that reads the CSS back out of the emitted
  bundle and fails the build if anything escapes. Previously Tailwind's Preflight reset
  shipped unscoped and restyled host typography, links, lists and forms. Measured at zero
  changed properties across 18,050 comparisons on a cross-origin host page. Two documented
  exceptions remain: an open modal sets `overflow: hidden` on the host `<body>`, and
  Mapbox/Swiper register a few document-global `@font-face` names. ([#113], [#119])
- **A host URL carrying a pre-existing `#anchor` no longer renders the widget blank.**
  `#respond`, `#comment-123` and similar — routine on WordPress — used to leave the widget
  rendering nothing at all. The widget now recognises a fragment that is not its own, leaves
  the URL untouched and routes in memory. On such a page the widget's own route is not
  deep-linkable and Back leaves the host page. ([#112])
- **The initial hash write no longer pushes a host history entry** — it replaces, so the
  first Back press is not swallowed. ([#112])
- **The embed no longer writes `og:locale` into the host `<head>`.** ([#112])
- Two `404`s per page load for a non-existent `/locales/en-US/*.json`. ([#120])
- i18next debug logging into every host page's console. ([#120])
- Pageviews are no longer posted into a host's own pre-existing Fathom tracker, and
  auto-tracking no longer records the host page's real URL and query string. ([#120])
- A `?locale=cimode` read off the host URL is refused — it is i18next's translator-debug
  pseudo-language and would render an embed as raw dotted key names. ([#120])
- Form errors are announced to assistive technology and focus moves to the first invalid
  field; `prefers-reduced-motion` is honoured across the animation, drawer and map layers.
  Two WCAG AA failures closed. ([#126])
- **The report-issue form actually delivers.** It previously validated, passed its captcha,
  then showed a confirmation without sending anything. It now posts to SahajCloud, and the
  thank-you screen is derived from a resolved request and nothing else. ([#135])

### Removed

- **`fonts.googleapis.com` and `fonts.gstatic.com` can be dropped from a host's CSP.**
  Raleway is self-hosted; the widget makes no request to a font CDN. ([#113])

### Security

- **The widget no longer writes `i18nextLng` to the host origin's storage.** Language
  detection reads the query string and the browser's own setting, and caches nothing. The
  widget still writes a `theme` key to `localStorage` — deliberately noted as _not_
  namespaced, so it can collide with a host's own `theme` key — plus a dismissal flag in
  `sessionStorage` and, when the map renders, two `mapbox.*` keys. ([#120])
- **CMS-authored event descriptions are genuinely allow-listed.** A misconfigured sanitizer
  option had been silently widening the policy to the full HTML profile (~117 tags), so
  authored `style` (a `position: fixed; inset: 0` overlay over the host page), `img src`
  beacons and `form`/`input` credential prompts could render into a host page. `data-*` and
  `aria-*` attributes are now off, and `target` is normalized so only `_blank` survives.
  ([#137])
- Dependency advisories cleared, including the one critical (Swiper prototype pollution) and
  the react-router and DOMPurify backlogs. A dependency-audit gate now runs in CI. ([#119],
  [#128], [#137])
- Every anchor the app renders passes one shared href predicate, closing protocol-relative
  (`//evil.com`) and non-allowlisted-scheme hrefs. Defense in depth — no live hole was
  found. ([#111], [#136])

[#568]: https://github.com/sydevs/SahajAtlasWeb/pull/568
[#566]: https://github.com/sydevs/SahajAtlasWeb/pull/566
[#560]: https://github.com/sydevs/SahajAtlasWeb/pull/560
[#556]: https://github.com/sydevs/SahajAtlasWeb/pull/556
[#555]: https://github.com/sydevs/SahajAtlasWeb/pull/555
[#509]: https://github.com/sydevs/SahajAtlasWeb/pull/509
[#538]: https://github.com/sydevs/SahajAtlasWeb/pull/538
[#492]: https://github.com/sydevs/SahajAtlasWeb/pull/492
[#485]: https://github.com/sydevs/SahajAtlasWeb/pull/485
[#592]: https://github.com/sydevs/SahajAtlasWeb/pull/592
[#601]: https://github.com/sydevs/SahajAtlasWeb/pull/601
[#483]: https://github.com/sydevs/SahajAtlasWeb/pull/483
[#478]: https://github.com/sydevs/SahajAtlasWeb/pull/478
[#469]: https://github.com/sydevs/SahajAtlasWeb/pull/469
[#192]: https://github.com/sydevs/SahajAtlasWeb/pull/192
[#187]: https://github.com/sydevs/SahajAtlasWeb/pull/187
[#159]: https://github.com/sydevs/SahajAtlasWeb/pull/159
[#148]: https://github.com/sydevs/SahajAtlasWeb/pull/148
[#156]: https://github.com/sydevs/SahajAtlasWeb/pull/156
[#161]: https://github.com/sydevs/SahajAtlasWeb/pull/161
[#154]: https://github.com/sydevs/SahajAtlasWeb/pull/154
[#149]: https://github.com/sydevs/SahajAtlasWeb/pull/149
[#94]: https://github.com/sydevs/SahajAtlasWeb/issues/94
[#111]: https://github.com/sydevs/SahajAtlasWeb/pull/111
[#112]: https://github.com/sydevs/SahajAtlasWeb/pull/112
[#113]: https://github.com/sydevs/SahajAtlasWeb/pull/113
[#118]: https://github.com/sydevs/SahajAtlasWeb/pull/118
[#119]: https://github.com/sydevs/SahajAtlasWeb/pull/119
[#120]: https://github.com/sydevs/SahajAtlasWeb/pull/120
[#121]: https://github.com/sydevs/SahajAtlasWeb/pull/121
[#123]: https://github.com/sydevs/SahajAtlasWeb/pull/123
[#125]: https://github.com/sydevs/SahajAtlasWeb/pull/125
[#126]: https://github.com/sydevs/SahajAtlasWeb/pull/126
[#127]: https://github.com/sydevs/SahajAtlasWeb/pull/127
[#128]: https://github.com/sydevs/SahajAtlasWeb/pull/128
[#135]: https://github.com/sydevs/SahajAtlasWeb/pull/135
[#136]: https://github.com/sydevs/SahajAtlasWeb/pull/136
[#137]: https://github.com/sydevs/SahajAtlasWeb/pull/137
[#164]: https://github.com/sydevs/SahajAtlasWeb/pull/164
[#170]: https://github.com/sydevs/SahajAtlasWeb/pull/170
[#173]: https://github.com/sydevs/SahajAtlasWeb/issues/173
[#181]: https://github.com/sydevs/SahajAtlasWeb/pull/181
[#184]: https://github.com/sydevs/SahajAtlasWeb/pull/184
[#195]: https://github.com/sydevs/SahajAtlasWeb/issues/195
[#205]: https://github.com/sydevs/SahajAtlasWeb/pull/205
[#213]: https://github.com/sydevs/SahajAtlasWeb/pull/213
[#216]: https://github.com/sydevs/SahajAtlasWeb/issues/216
[#220]: https://github.com/sydevs/SahajAtlasWeb/issues/220
[#223]: https://github.com/sydevs/SahajAtlasWeb/issues/223
[#234]: https://github.com/sydevs/SahajAtlasWeb/pull/234
[#251]: https://github.com/sydevs/SahajAtlasWeb/pull/251
[Parameters]: docs/embedding.md#parameters
[#250]: https://github.com/sydevs/SahajAtlasWeb/pull/250
[`atlas`, and how the route is chosen]: docs/embedding.md#atlas-and-how-the-route-is-chosen
[#242]: https://github.com/sydevs/SahajAtlasWeb/pull/242
[#240]: https://github.com/sydevs/SahajAtlasWeb/pull/240
[#246]: https://github.com/sydevs/SahajAtlasWeb/issues/246
[#107]: https://github.com/sydevs/SahajAtlasWeb/issues/107
[#232]: https://github.com/sydevs/SahajAtlasWeb/issues/232
[#236]: https://github.com/sydevs/SahajAtlasWeb/issues/236
[#262]: https://github.com/sydevs/SahajAtlasWeb/issues/262
[#147]: https://github.com/sydevs/SahajAtlasWeb/issues/147
[#283]: https://github.com/sydevs/SahajAtlasWeb/issues/283
[#311]: https://github.com/sydevs/SahajAtlasWeb/pull/311
[#374]: https://github.com/sydevs/SahajAtlasWeb/pull/374
[#380]: https://github.com/sydevs/SahajAtlasWeb/pull/380
[#370]: https://github.com/sydevs/SahajAtlasWeb/pull/370
[#392]: https://github.com/sydevs/SahajAtlasWeb/pull/392
[#399]: https://github.com/sydevs/SahajAtlasWeb/pull/399
[#371]: https://github.com/sydevs/SahajAtlasWeb/pull/371
[#393]: https://github.com/sydevs/SahajAtlasWeb/issues/393
[#363]: https://github.com/sydevs/SahajAtlasWeb/pull/363
[#369]: https://github.com/sydevs/SahajAtlasWeb/pull/369
[#351]: https://github.com/sydevs/SahajAtlasWeb/pull/351
[#312]: https://github.com/sydevs/SahajAtlasWeb/pull/312
[#320]: https://github.com/sydevs/SahajAtlasWeb/issues/320
[#326]: https://github.com/sydevs/SahajAtlasWeb/issues/326
[#343]: https://github.com/sydevs/SahajAtlasWeb/issues/343
[SahajCloud#1377]: https://github.com/sydevs/SahajCloud/pull/1377
[SahajCloud#1072]: https://github.com/sydevs/SahajCloud/issues/1072
[SahajCloud#1090]: https://github.com/sydevs/SahajCloud/pull/1090
[#322]: https://github.com/sydevs/SahajAtlasWeb/issues/322
[#329]: https://github.com/sydevs/SahajAtlasWeb/pull/329
[#325]: https://github.com/sydevs/SahajAtlasWeb/issues/325
[#331]: https://github.com/sydevs/SahajAtlasWeb/issues/331
[Sizing the element]: docs/embedding.md#sizing-the-element
[compact card]: docs/embedding.md#when-the-slot-is-too-small
[Embedding in an iframe]: docs/embedding.md#embedding-in-an-iframe
[Permissions Policy]: docs/embedding.md#permissions-policy
[#324]: https://github.com/sydevs/SahajAtlasWeb/issues/324
[#160]: https://github.com/sydevs/SahajAtlasWeb/issues/160
[#321]: https://github.com/sydevs/SahajAtlasWeb/issues/321
[#316]: https://github.com/sydevs/SahajAtlasWeb/issues/316
[#17]: https://github.com/sydevs/SahajAtlasWeb/issues/17
[#365]: https://github.com/sydevs/SahajAtlasWeb/pull/365
[#366]: https://github.com/sydevs/SahajAtlasWeb/pull/366
[SahajCloud#1085]: https://github.com/sydevs/SahajCloud/pull/1085
[#349]: https://github.com/sydevs/SahajAtlasWeb/issues/349
[If your page replaces the element]: docs/embedding.md#if-your-page-replaces-the-element
[On Wix, the script embed is a Custom Element]: docs/embedding.md#on-wix-the-script-embed-is-a-custom-element
[#387]: https://github.com/sydevs/SahajAtlasWeb/issues/387
[#409]: https://github.com/sydevs/SahajAtlasWeb/pull/409
[#476]: https://github.com/sydevs/SahajAtlasWeb/pull/476
[#456]: https://github.com/sydevs/SahajAtlasWeb/pull/456
[#471]: https://github.com/sydevs/SahajAtlasWeb/pull/471
[#411]: https://github.com/sydevs/SahajAtlasWeb/pull/411
[#418]: https://github.com/sydevs/SahajAtlasWeb/pull/418
[#424]: https://github.com/sydevs/SahajAtlasWeb/pull/424
[#428]: https://github.com/sydevs/SahajAtlasWeb/issues/428
[#432]: https://github.com/sydevs/SahajAtlasWeb/issues/432
[#442]: https://github.com/sydevs/SahajAtlasWeb/pull/442
[#445]: https://github.com/sydevs/SahajAtlasWeb/pull/445
[#449]: https://github.com/sydevs/SahajAtlasWeb/pull/449
[#450]: https://github.com/sydevs/SahajAtlasWeb/pull/450
[#448]: https://github.com/sydevs/SahajAtlasWeb/pull/448
[#446]: https://github.com/sydevs/SahajAtlasWeb/pull/446
[#447]: https://github.com/sydevs/SahajAtlasWeb/pull/447
[#470]: https://github.com/sydevs/SahajAtlasWeb/pull/470
[#482]: https://github.com/sydevs/SahajAtlasWeb/pull/482
[#488]: https://github.com/sydevs/SahajAtlasWeb/pull/488
[#490]: https://github.com/sydevs/SahajAtlasWeb/pull/490
[#498]: https://github.com/sydevs/SahajAtlasWeb/pull/498
[#502]: https://github.com/sydevs/SahajAtlasWeb/pull/502
[#495]: https://github.com/sydevs/SahajAtlasWeb/pull/495
[#500]: https://github.com/sydevs/SahajAtlasWeb/pull/500
[#496]: https://github.com/sydevs/SahajAtlasWeb/pull/496
[#506]: https://github.com/sydevs/SahajAtlasWeb/pull/506
[#510]: https://github.com/sydevs/SahajAtlasWeb/pull/510
[#514]: https://github.com/sydevs/SahajAtlasWeb/pull/514
[#518]: https://github.com/sydevs/SahajAtlasWeb/pull/518
[#531]: https://github.com/sydevs/SahajAtlasWeb/pull/531
[#540]: https://github.com/sydevs/SahajAtlasWeb/pull/540
[#549]: https://github.com/sydevs/SahajAtlasWeb/pull/549
[#525]: https://github.com/sydevs/SahajAtlasWeb/pull/525
[#530]: https://github.com/sydevs/SahajAtlasWeb/pull/530
[#528]: https://github.com/sydevs/SahajAtlasWeb/pull/528
[#529]: https://github.com/sydevs/SahajAtlasWeb/pull/529
[#542]: https://github.com/sydevs/SahajAtlasWeb/pull/542
[#565]: https://github.com/sydevs/SahajAtlasWeb/pull/565
[#579]: https://github.com/sydevs/SahajAtlasWeb/pull/579
[#572]: https://github.com/sydevs/SahajAtlasWeb/issues/572
[#588]: https://github.com/sydevs/SahajAtlasWeb/pull/588
[#591]: https://github.com/sydevs/SahajAtlasWeb/pull/591
[#599]: https://github.com/sydevs/SahajAtlasWeb/pull/599
[#603]: https://github.com/sydevs/SahajAtlasWeb/pull/603
[#607]: https://github.com/sydevs/SahajAtlasWeb/pull/607
[#609]: https://github.com/sydevs/SahajAtlasWeb/pull/609
[#610]: https://github.com/sydevs/SahajAtlasWeb/pull/610
[#615]: https://github.com/sydevs/SahajAtlasWeb/pull/615
[#620]: https://github.com/sydevs/SahajAtlasWeb/pull/620
[#628]: https://github.com/sydevs/SahajAtlasWeb/pull/628
[#602]: https://github.com/sydevs/SahajAtlasWeb/pull/602
[#645]: https://github.com/sydevs/SahajAtlasWeb/pull/645
[#731]: https://github.com/sydevs/SahajAtlasWeb/pull/731
[#651]: https://github.com/sydevs/SahajAtlasWeb/issues/651
[#660]: https://github.com/sydevs/SahajAtlasWeb/pull/660
[#661]: https://github.com/sydevs/SahajAtlasWeb/pull/661
[#662]: https://github.com/sydevs/SahajAtlasWeb/pull/662
[#666]: https://github.com/sydevs/SahajAtlasWeb/pull/666
[#669]: https://github.com/sydevs/SahajAtlasWeb/pull/669
[#679]: https://github.com/sydevs/SahajAtlasWeb/pull/679
[#691]: https://github.com/sydevs/SahajAtlasWeb/issues/691
[#692]: https://github.com/sydevs/SahajAtlasWeb/pull/692
[#693]: https://github.com/sydevs/SahajAtlasWeb/pull/693
[#695]: https://github.com/sydevs/SahajAtlasWeb/pull/695
[#702]: https://github.com/sydevs/SahajAtlasWeb/pull/702
[#705]: https://github.com/sydevs/SahajAtlasWeb/pull/705
[#706]: https://github.com/sydevs/SahajAtlasWeb/pull/706
[#707]: https://github.com/sydevs/SahajAtlasWeb/pull/707
[#712]: https://github.com/sydevs/SahajAtlasWeb/pull/712
[#718]: https://github.com/sydevs/SahajAtlasWeb/pull/718
[#719]: https://github.com/sydevs/SahajAtlasWeb/pull/719
[#721]: https://github.com/sydevs/SahajAtlasWeb/pull/721
[#724]: https://github.com/sydevs/SahajAtlasWeb/pull/724
[#725]: https://github.com/sydevs/SahajAtlasWeb/pull/725
[#727]: https://github.com/sydevs/SahajAtlasWeb/pull/727
[#729]: https://github.com/sydevs/SahajAtlasWeb/pull/729
[#730]: https://github.com/sydevs/SahajAtlasWeb/pull/730
[#732]: https://github.com/sydevs/SahajAtlasWeb/pull/732
[#734]: https://github.com/sydevs/SahajAtlasWeb/pull/734
[#736]: https://github.com/sydevs/SahajAtlasWeb/pull/736
[#738]: https://github.com/sydevs/SahajAtlasWeb/pull/738
[#739]: https://github.com/sydevs/SahajAtlasWeb/pull/739
[#749]: https://github.com/sydevs/SahajAtlasWeb/pull/749
[#759]: https://github.com/sydevs/SahajAtlasWeb/pull/759
[#761]: https://github.com/sydevs/SahajAtlasWeb/pull/761
[#763]: https://github.com/sydevs/SahajAtlasWeb/issues/763
[#766]: https://github.com/sydevs/SahajAtlasWeb/pull/766
[#771]: https://github.com/sydevs/SahajAtlasWeb/pull/771
[#768]: https://github.com/sydevs/SahajAtlasWeb/pull/768
[#770]: https://github.com/sydevs/SahajAtlasWeb/pull/770
[#772]: https://github.com/sydevs/SahajAtlasWeb/pull/772
[#773]: https://github.com/sydevs/SahajAtlasWeb/pull/773
