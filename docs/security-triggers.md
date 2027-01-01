# Why the security-review trigger list looks like this

`.claude/workflow.json`'s `securityReview.triggerPattern` decides when `/finalize-pr` runs a
security review. The pattern is config. **This file is the reasoning** JSON cannot carry. It
moved here when the workflow skills became the shared `sydevs/workflow` plugin: paths vary per
repo, but the reasoning does not travel with them. The same file's `securityReview.rationale`
only points here — **advisory only**, enforced by no script.

This widget ships a **public bundle embedded in untrusted host pages**, so the risky surface is
client-side: the API-key/auth data layer, the widget's host-prop trust boundary, the guards on
where a data-driven `href` may point, untrusted-HTML (XSS) sinks, the styles we ship into
somebody else's page (a stylesheet adopted by the widget's shadow root, and the `@font-face` rules
still installed in their `<head>`), what leaves a visitor's browser, dependencies, and anything
touching secrets or env.

**Widen the list on purpose, never to the maximum.** A trigger that fires on everything stops
getting read, which makes it worth no more than one that never fires.

Each entry names somewhere a change reaches a host page's visitors, mostly because something got
through there before:

| Entry                                                                           | Why                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `shape/path`, `shape/href`, `atoms/Link/`                                       | The same-origin/scheme guard. `//evil.com` walked past an `href.startsWith('/')` check in **#100** — on a branch this grep did _not_ match, which is why it was widened.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `shape/routing`                                                                 | Picks the query router vs memory from whether the host's URL is writable — an untrusted input choosing a branch (**#92**).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `src/styles/`, `lib/scope`, the PostCSS scoping script and config               | Keep our injected stylesheet off the host's DOM (**#91**, **#104**).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `lib/report`                                                                    | Decides what leaves the visitor's browser at all (**#95**, **#108**).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `lib/embed-report/`                                                             | Reduces the host page's address, and the pages it names, to what may leave it: a query string can hold a reset token (**#153**, **#691**).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `pnpm-lock.yaml`, `patches/`                                                    | The supply-chain pair — a transitive bump that never touches `package.json`, and arbitrary code applied to a dependency. This is why `patches/vaul@1.1.2.patch` exists.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `worker/`                                                                       | Builds `/geo.js` from request data, as JavaScript the loader runs in every host page, and decides how much of the visitor's location any page can read there (**#525**). It sets its own CORS, caching and `noindex`, because `public/_headers` does not reach a response the Worker builds. Specs pin those headers, but none fails when the module gains a field, such as a postcode.                                                                                                                                                                                                                                                                     |
| `wrangler*.jsonc`, `public/_headers`, `public/_redirects`, `.storybook/static/` | Decide what each Worker serves, what it rewrites, and which headers reach a host page. `.storybook/static/` holds the design Worker's own `_headers` and `robots.txt`, since Storybook copies no `public/`. `_headers` carries the site-wide `Access-Control-Allow-Origin: *` that makes every file in both build outputs cross-origin readable (**#279**), so a non-public file landing in `dist/` or `build/` is published to every origin. ⚠ `public/_redirects` was deleted by **#283** and no ticket plans it back since **#252** withdrew its `/map  /  301` rule; the pattern still covers the path, because a Worker reads the file if one returns. |
| `eslint.components.js`                                                          | The shared component lint. Once WeMeditateWeb adopts it (sydevs/WeMeditateWeb#183), an unattended contract sync copies it and its ESLint runs it, so a change here becomes code executed in a second repo.                                                                                                                                                                                                                                                                                                                                                                                                                                                  |

**Module entries stay unanchored on purpose, so a spec travels with its module** — the
`src/lib/shape/path` entry matches `path.test.ts` as well as `path.ts`. An assertion enforces
several of these guards, not a reader: `href.test.ts` pins the JSX anchor inventory to exactly
one component (`atoms/Link/`) and fails if it stops calling
`isSafeHref`. `path.test.ts` pins `//evil.com` and the tab/LF/CR forms.
Deleting one of those assertions is precisely the diff worth seeing.

So **prefer adding the assertion over adding the path** — a red unit lane is faster and surer
than a review. That is why `src/config/i18n.ts` is deliberately absent: its one privacy property is
that nothing writes `i18nextLng` onto the host's origin (**#95**), which only i18next's language
detector would do, and the closed package list in `src/Widget.standalone.test.ts` fails if that
library comes back.

## The content trigger

`securityReview.contentPattern` catches a newly introduced HTML sink wherever it lands, which no
path list can anticipate:

```
dangerouslySetInnerHTML|dompurify|DOMPurify|\.innerHTML
```

Either trigger firing runs the review. If neither fires, the report must say so out loud — "no
security-relevant paths changed" — rather than silently skip it.
