#!/usr/bin/env node

/**
 * Serves the built widget as a REAL embed, on host pages, for browser
 * review.
 *
 *   pnpm build && pnpm review:embed
 *
 * `--port`, `--dist` and `--key` override the defaults below. The browser lane
 * (`tests/browser/`, `pnpm test:browser`) starts this same server over its own
 * build, so the pages a reviewer opens and the pages CI drives are one source.
 *
 * Browser verification is where this repo's embedding bugs actually get
 * found. Issue #161's inverted bottom sheet, its collapsed card fetching
 * the whole feed, and the `all: revert` rule that erased every icon were
 * all invisible to lint, typecheck, and a green unit lane. This script
 * exists because standing up that environment by hand costs a dozen
 * turns, and it has four traps in it. The session that produced this
 * script hit every one of them.
 *
 * ## The four traps, and how this script avoids them
 *
 * **1. `<sahaj-atlas>` observes NO attributes.** Config rides on the
 * *script URL* — `auto.js?key=…&map=…` — and this widget parses it once
 * at load (`src/loader/config.ts`). A hand-written
 * `<sahaj-atlas apikey="…" map="true">` is inert. The element mounts, the
 * CSS injects, and React renders nothing, which reads exactly like a
 * crash. Every page below uses the loader form instead.
 *
 * **2. Every string comes from SahajCloud** (#198), not from this
 * origin. The bundle carries an English snapshot and fetches the rest
 * from `VITE_SAHAJCLOUD_URL` with the widget's API key, so a review page
 * must be opened with a key that origin accepts — otherwise the widget
 * renders its configuration-error screen and nothing below is reviewable.
 * There is no longer a locale file to serve, which is what traps 2 and 3
 * used to be about: the bundle hard-coded `VITE_HOST` and fetched
 * `/locales/<lng>/*.json` from it, so a host page on another port, or one
 * without CORS, left i18next retrying forever and the element empty.
 *
 * **4. A stale server on the port you guessed.** A leftover `vite preview`
 * serves the SPA shell for any path it does not have — its own fallback,
 * which `dist/_redirects` spelled out for the deploy too, until #283 deleted
 * the file. So a request for a host page that server does not have returns
 * **200 with the app shell**, and a reviewer reads the wrong document
 * without noticing. This script refuses to start on an occupied port, rather
 * than assuming the occupant is ours.
 *
 * ## What you still need, and what currently blocks it
 *
 * ⚠ **Unstyled drawers or dialogs on `document.body` mean the theme root
 * was not adopted**, not a scoping regression — see `docs/rules/mapbox.md`.
 *
 * The widget reads SahajCloud on boot (`clients/me`). So a rendered
 * *interface* needs a backend, and a key that backend accepts. As of
 * 2026-08-20, the seeded local backend answers `403` — "Not
 * authenticated as an Atlas client" — for both keys in `.env.local`. So
 * the interface falls through to its error panel. What needs no backend
 * at all: which chunks are fetched (mapbox-gl in particular), CSS
 * scoping, and icon rendering. The browser lane needs none either: it
 * answers SahajCloud from `src/mocks/sahajcloud.ts`.
 */

import { createReadStream, existsSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname, join, normalize, resolve } from 'node:path'
import { parseArgs } from 'node:util'

import { loadEnv } from 'vite'

import { MIME } from './_mime.mjs'
import { GEO_PATH, geoModule } from '../worker/geo.mjs'

/**
 * One origin for the built app and every host page, which keeps the
 * review pages same-origin with `embed.js` and `auto.js`. It matches the
 * dev server's port so a reviewer's bookmarks and any CSP note in
 * `docs/embedding.md` keep meaning the same thing.
 */
const DEFAULT_PORT = 5174

const { values: args } = parseArgs({
  options: {
    port: { type: 'string', default: String(DEFAULT_PORT) },
    dist: { type: 'string', default: 'dist' },
    key: { type: 'string' },
  },
})

const port = Number(args.port)
const DIST = resolve(args.dist)

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  console.error(`✖ --port ${args.port} is not a port number.`)
  process.exit(1)
}

// ---------------------------------------------------------------------------
// The host pages. Each one is a shape that has actually produced a bug.
// ---------------------------------------------------------------------------

/**
 * `full` is a full-bleed page, with no centred column: the shape of a site's own atlas page.
 */
const page = (title, body, note, full = false, head = '') => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>${title}</title>
<style>
  body { font: 16px/1.6 system-ui, sans-serif; margin: 0; color: #111; }
  .wrap { max-width: ${full ? 'none' : '1100px'}; margin: 0 auto; padding: ${full ? '0' : '32px'}; }
  .note { background: #fffbe6; border-left: 4px solid #e6b800; padding: 12px 16px; margin-bottom: 24px; font-size: 14px; }
  aside { border: 2px solid #333; }
</style>${head}</head>
<body><div class="wrap"><div class="note"><strong>${title}</strong> — ${note}</div>
${body}</div></body></html>`

/**
 * Not markup: the server stops the response here and finishes it
 * `STREAM_PAUSE_MS` later. Only `classic-head.html` carries one.
 */
const STREAM_PAUSE = '<!--pause-->'

/**
 * ⚠ Long enough that `loader.js` is fetched, parsed and run before the
 * rest of the document arrives — which is the entire bug. Served whole,
 * the body is already parsed by then and the page passes either way: a
 * build with the `DOMContentLoaded` guard removed still claimed the
 * element, so this page is a gate only because of the pause.
 */
const STREAM_PAUSE_MS = 400

function pages(src) {
  const loader = (params) => `<script type="module" src="${src}?${params}"></script>`
  const classicLoader = (params) => `<script src="${src}?${params}"></script>`

  return {
    // The shape #410 was filed for, and the only one here that is not a
    // module tag in the body. Wix's Custom Element writes a CLASSIC
    // `auto.js` into `<head>`, where the bridge appends `loader.js`
    // force-async — so the entry can run before `<body>` exists, find no
    // element, and leave the host's own one unclaimed. Watch for a widget
    // INSIDE the element below and an empty console: "could not find a
    // place to render" is the regression this page exists to catch.
    'classic-head.html': page(
      'Classic auto.js in the head',
      `${STREAM_PAUSE}<h1>An article whose snippet sits in the head</h1>
    <p>The element below is the host's own markup, not one the loader inserted. It arrives
    ${STREAM_PAUSE_MS}ms after the head does, so the loader runs while the page is still parsing.</p>
    <sahaj-atlas style="display:block;height:640px;border:2px solid #333"></sahaj-atlas>`,
      'expect the widget INSIDE the bordered element and NOTHING in the console.',
      false,
      classicLoader('key=KEY&map=false'),
    ),

    // A site's own atlas page: nothing else on it. Inline, then "Expand map" opens the map with
    // its drawers over the page. At phone width the expanded drawer is a bottom sheet with snap
    // points — the shape whose offsets #161 inverted, by handing vaul a `display: contents`
    // element to measure. Resize to about 390px wide to see it.
    'full-map.html': page(
      'Full-page embed',
      `<sahaj-atlas></sahaj-atlas>${loader('key=KEY&map=true')}`,
      'inline, full page. Expand the map at ~390px: the bottom sheet must sit at the BOTTOM.',
      true,
    ),

    // A site's own sticky header and heading, then the atlas, which the host sized at 640px the
    // way #169 told every host to. Check four things: the widget grows past that height to its
    // content, its heading steps down to an h2 under the page's own h1, the map sticks below the
    // header while the list scrolls, and "Expand map" opens below the header, never over it.
    'contained-map.html': page(
      'Inline embed, under a sticky header',
      `<header style="position:sticky;top:0;z-index:100;background:#1E6C71;color:#fff;padding:16px 24px;font-weight:600">
      A host site's own sticky header (z-index: 100)</header>
    <div style="padding:24px">
      <h1>Find a class near you</h1>
      <p>The atlas below is part of the page. Scroll: the map stays in view below the header.</p>
      <sahaj-atlas style="display:block;height:640px;border:2px solid #333"></sahaj-atlas>
      <p style="height:80vh">Content below the atlas, to scroll against.</p>
    </div>${loader('key=KEY&map=true')}`,
      'the bordered box must grow to fit, and the expanded map must start below the green header.',
      true,
    ),

    // A site builder's page, the shape of Wix's: a fixed header, an h1 hidden from everyone, the
    // page's background painted in a layer BESIDE the widget's ancestors rather than on one, and
    // no padding at the page's sides. Check: the widget's own heading shows, as the h1; it starts
    // clear of the header and keeps off the window's sides; and it frames itself on the texture
    // rather than painting white strips over it.
    'page-builder.html': page(
      'Site-builder page',
      `<header style="position:fixed;inset:0 0 auto;height:64px;z-index:100;background:#fff;box-shadow:0 1px 4px #0003;display:flex;align-items:center;padding:0 24px;font-weight:600">A site builder's fixed header</header>
    <div style="position:relative;padding-top:64px">
      <div style="position:absolute;inset:0;background:repeating-linear-gradient(45deg,#f6e9ec 0 12px,#f1e1e6 12px 24px)"></div>
      <section style="position:relative">
        <h1 style="visibility:hidden;position:absolute;width:0;margin:0">Free Meditation Classes Near You</h1>
        <sahaj-atlas></sahaj-atlas>
      </section>
    </div>${loader('key=KEY&map=true')}`,
      'the heading shows, clear of the header and the sides, framed on the striped background.',
      true,
    ),

    // WeMeditate's own atlas page: a shell that never scrolls — a fixed height and `overflow:
    // hidden` around a full-height `<main>`. Growing there only clips, so the widget keeps
    // `<main>`'s height and scrolls inside it.
    'app-shell.html': page(
      'App shell that never scrolls',
      `<div style="display:flex;flex-direction:column;height:480px;overflow:hidden;border:2px solid #333">
      <header style="flex:none;background:#1E6C71;color:#fff;padding:16px 24px;font-weight:600">A page that never scrolls</header>
      <main style="flex:1;min-height:0"><sahaj-atlas style="display:block;height:100%"></sahaj-atlas></main>
    </div>${loader('key=KEY&map=true')}`,
      'the atlas must fill the box under the header and scroll inside it, down to its last row.',
    ),

    // A narrow column: the inline embed's phone layout, a short map strip above the list, on a
    // desktop, because the widget measures its own box. The host's 520px height gives way.
    'sidebar-map.html': page(
      'Narrow sidebar, map mode',
      `<div style="display:flex;gap:32px;align-items:flex-start">
      <div style="flex:1"><h1>An article on somebody else's site</h1>
      <p>The widget is in the 300px sidebar with map mode on, so it takes its narrow layout: a map
      strip above the list.</p></div>
      <aside style="width:300px;flex:none"><sahaj-atlas style="display:block;height:520px"></sahaj-atlas></aside>
    </div>${loader('key=KEY&map=true')}`,
      'expect the narrow layout, and the box grown past its 520px to fit the list.',
    ),

    // A column too narrow to browse in: the atlas shows its heading and "Expand map" alone, says
    // so in the console, and records the box on its readiness marker for SahajCloud.
    'too-narrow.html': page(
      'Too narrow to browse in',
      `<div style="display:flex;gap:32px;align-items:flex-start">
      <div style="flex:1"><h1>An article on somebody else's site</h1>
      <p>The widget is in a 220px sidebar, under the width the atlas needs.</p></div>
      <aside style="width:220px;flex:none"><sahaj-atlas></sahaj-atlas></aside>
    </div>${loader('key=KEY&map=true')}`,
      'expect only the heading and "Expand map", which opens the map over the page.',
    ),

    // Map-less, which is container-relative and is what most hosts should embed.
    'sidebar-mapless.html': page(
      'Narrow column, map=false',
      `<div style="display:flex;gap:32px">
      <div style="flex:1"><h1>Article</h1><p>A map-less embed adapts to its own box (#107).</p></div>
      <aside style="width:360px;flex:none"><sahaj-atlas style="display:block;height:640px"></sahaj-atlas></aside>
    </div>${loader('key=KEY&map=false')}`,
      'the interface should fit the 360px box, not the window.',
    ),

    // Trap: host CSS lands in the same cascade as ours. Since #236 the
    // widget renders in a shadow root, so NONE of these selectors can
    // match inside it — anything here that wins is a real leak.
    //
    // ⚠ The second block is the one this page was missing, and the gap
    // is why #236 went unseen for months: every rule here used to carry
    // `!important` and target a single element, which the old reset
    // happened to survive. The measured fleet failure was neither —
    // `body h2 { font-family }` is (0,0,2) with no `!important` at all,
    // and it beat a (0,0,0) reset on 24 of 72 page checks. Keep both
    // blocks: they fail in different ways.
    'hostile-css.html': page(
      'Hostile host CSS',
      `<style>
      * { box-sizing: content-box !important; }
      button { background:#f0f !important; border:6px dashed #0f0 !important; font-size:28px !important; padding:30px !important; }
      a { color:#f00 !important; text-decoration: underline wavy #00f !important; }
      div, p, span { font-family:"Comic Sans MS", cursive !important; letter-spacing:6px !important; line-height:4 !important; }
      img, svg { filter: invert(1) !important; opacity:.25 !important; }

      /* No \`!important\` anywhere below. Specificity above zero is the whole attack. */
      body h2 { font-family: serif; color: #b88383; }
      body h3, body p { font-family: Georgia, serif; color: #7a2d2d; }
      body a { color: #b00; text-decoration: underline; }
      body button { border-radius: 0; background: #ffe; }
      body input { font-family: monospace; }
    </style>
    <button>a host button</button>
    <h2>a host heading, in the theme's serif</h2>
    <sahaj-atlas style="display:block;height:640px"></sahaj-atlas>${loader('key=KEY&map=false')}`,
      'nothing here may reach inside the widget. Compare the host h2 above with the widget’s own text.',
    ),

    // A frame is an embed, so it opens inline, scrolling inside the frame's own box. Its "Expand
    // map" opens the fallback in a NEW TAB, since an overlay could only cover the frame.
    'iframe.html': page(
      'Iframe embeds',
      `<h1>Two framed embeds</h1>
    <p>Both open inline and scroll inside their frame. Neither can grow, so the frame is the box.</p>
    <div style="display:flex;gap:24px;align-items:flex-start">
      <iframe allow="geolocation; clipboard-write; web-share" height="600" src="/?key=KEY&map=false" style="border:2px solid #333" title="Sahaj Atlas" width="420"></iframe>
      <iframe allow="geolocation; clipboard-write; web-share" height="360" src="/?key=KEY&map=false" style="border:2px solid #333" title="Sahaj Atlas (small)" width="300"></iframe>
    </div>`,
      'do NOT sandbox these — target="_blank" needs allow-popups, and the router needs allow-same-origin.',
    ),

    // Path routing. ⚠ This page is the ONE exception to trap 4's 404
    // rule. The server serves it for everything under
    // `/__review/pathmode`, because that wildcard IS what path routing
    // asks of a host. The exception is narrow on purpose: exactly this
    // prefix, nothing else.
    //
    // Its script deliberately sends no `base`, so it exercises the
    // deprecated record fallback: query routing until a client record
    // carries a matching `canonical.embed`
    // (`localhost:<port>/__review/pathmode`), which the seeded backend
    // does not. Add `&base=/__review/pathmode` to the script URL to see
    // path mode engage with no record (`tests/browser/landing.spec.ts`).
    'pathmode.html': page(
      'Path routing',
      `<sahaj-atlas></sahaj-atlas>${loader('key=KEY&map=false&routing=path')}`,
      'served for the whole /__review/pathmode subtree. Sends no base=, so expect console warnings asking for it.',
    ),

    // A deep link on the PAGE url mounts eagerly, inline, on its route. The script-URL `atlas`
    // parameter is a configured default, and stays lazy.
    'deep-link.html': page(
      'Deep link on the page URL',
      `<h1>Scroll down</h1><p style="height:120vh">The embed is below the fold. Because the PAGE
    url carries <code>?atlas=</code>, it must mount immediately rather than waiting to be
    scrolled to, inline on that route.</p>
    <aside style="width:300px"><sahaj-atlas style="display:block;height:520px"></sahaj-atlas></aside>
    ${loader('key=KEY&map=true')}`,
      'open this WITH ?atlas=/gb, then again without it, and compare.',
    ),
  }
}

// ---------------------------------------------------------------------------

if (!existsSync(join(DIST, 'auto.js'))) {
  console.error(
    `✖ No ${args.dist}/auto.js — run \`pnpm build\` first (\`pnpm build:browser\` for the browser lane's).`,
  )
  process.exit(1)
}

/**
 * This uses Vite's own env loader, not a hand-rolled one. It applies
 * `.env` then `.env.local` precedence, and it handles quoting and inline
 * comments correctly. A 15-line reader here once got both subtly wrong.
 * `fallback-url.ts` on this same branch is the cautionary tale for
 * validating one string and using another.
 */
const key = args.key ?? loadEnv('development', process.cwd(), 'VITE_').VITE_SAHAJCLOUD_API_KEY ?? ''

if (!key) console.warn('⚠ No VITE_SAHAJCLOUD_API_KEY in .env.local — the widget will not boot.')

const written = pages(`http://localhost:${port}/auto.js`)

// This index page is served from memory, never written to disk. An
// earlier version wrote the index into `dist/`, which left a stray file
// for `assert-no-sourcemaps` to scan on the next build. It also implied
// the same-origin property came from living there. It actually comes
// from the server, as every other page already demonstrates.
const index = page(
  'Embed review',
  '<ul>' +
    Object.keys(written)
      .map((name) => `<li><a href="/__review/${name}">${name}</a></li>`)
      .join('') +
    '</ul>',
  'each page is a shape that has produced a real bug.',
)

const server = createServer((req, res) => {
  const url = new URL(req.url ?? '/', `http://localhost:${port}`)
  let pathname

  try {
    pathname = decodeURIComponent(url.pathname)
  } catch {
    // `decodeURIComponent('/%')` throws. An unguarded throw in this
    // listener becomes an uncaughtException that kills the server,
    // leaving a dead port and no message. That is trap 4 wearing a
    // different hat.
    res.writeHead(400, { 'content-type': 'text/plain' })
    res.end('400 malformed path')
    return
  }

  if (pathname === '/' && !url.search) {
    res.writeHead(200, { 'content-type': MIME['.html'] })
    res.end(index)
    return
  }

  // ⚠ This is the single wildcard, and it stays single. Path routing
  // requires the host to serve one document for a whole subtree, so the
  // page demonstrating it cannot be reached any other way. But a general
  // fallback here would re-arm trap 4, which is the whole reason this
  // server returns 404 for everything else.
  if (pathname === '/__review/pathmode' || pathname.startsWith('/__review/pathmode/')) {
    res.writeHead(200, { 'content-type': MIME['.html'] })
    res.end(written['pathmode.html'].replaceAll('KEY', key))
    return
  }

  const review = pathname.startsWith('/__review/') && pathname.slice('/__review/'.length)

  if (review && written[review]) {
    res.writeHead(200, { 'content-type': MIME['.html'] })

    const [head, rest] = written[review].replaceAll('KEY', key).split(STREAM_PAUSE)

    if (rest === undefined) {
      res.end(head)
    } else {
      res.write(head)
      setTimeout(() => res.end(rest), STREAM_PAUSE_MS)
    }

    return
  }

  // The app Worker's one route: no location here, as for a visitor Cloudflare cannot place, so
  // no review page or browser-lane scenario depends on where it is run.
  if (pathname === GEO_PATH) {
    res.writeHead(200, { 'content-type': 'text/javascript', 'cache-control': 'no-store' })
    res.end(geoModule(null))

    return
  }

  // The standalone app, for the iframe pages (they pass a query string, so they land here).
  if (pathname === '/') pathname = '/index.html'

  const file = join(DIST, normalize(pathname).replace(/^(\.\.[/\\])+/, ''))

  // ⚠ This checks `isFile`, not only `existsSync`. A directory EXISTS,
  // so `existsSync` alone waves it through. This code would then send a
  // 200, and `createReadStream(dir)` would emit an unhandled `EISDIR` —
  // an uncaughtException that kills the server. `/assets` and `/locales`
  // are both real directories in `dist/`, so one speculative fetch was
  // enough to hit this. It is the same dead-port-and-no-message failure
  // as the malformed escape above, and it was the second of the two
  // crash paths.
  if (!file.startsWith(DIST) || !existsSync(file) || !statSync(file).isFile()) {
    // Deliberately NOT the SPA fallback: a 404 that says so beats a 200 of the wrong document.
    res.writeHead(404, { 'content-type': 'text/plain' })
    res.end(`404 ${pathname}\n\nThis review server serves no SPA fallback — see trap 4.`)
    return
  }

  res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream' })
  // A backstop: a read that fails after the headers are out must not become an uncaughtException.
  createReadStream(file)
    .on('error', () => res.end())
    .pipe(res)
})

server.on('error', (/** @type {NodeJS.ErrnoException} */ error) => {
  if (error.code !== 'EADDRINUSE') throw error

  console.error(
    `✖ Port ${port} is already in use.\n` +
      '  Refusing to start: a leftover server answers 200 with the app shell for a page it does\n' +
      '  not have, so you would review the wrong document (trap 4).\n' +
      `  Free it first:  lsof -ti tcp:${port} | xargs kill -9`,
  )
  process.exit(1)
})

// ⚠ Loopback ONLY. Without the host argument, Node binds `0.0.0.0`, and
// every page here has the client API key substituted into it. So on
// shared Wi-Fi, the whole subnet could read the key and browse `dist/`.
// The key is a published client credential rather than a secret, but
// there is no reason to hand it out. A bind that answers only
// `127.0.0.1` costs nothing.
server.listen(port, '127.0.0.1', () => {
  console.log(`\n  Embed review → http://localhost:${port}/\n`)
  console.log(`  Serving ${args.dist}/ and every host page on ${port}, from one origin.`)
  for (const name of Object.keys(written)) console.log(`    /__review/${name}`)
  console.log('\n  Ctrl-C to stop.\n')
})
