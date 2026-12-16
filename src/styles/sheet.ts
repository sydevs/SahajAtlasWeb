/**
 * Where the built stylesheet lives, now that the widget renders inside a shadow root (#236): a
 * stylesheet in the DOCUMENT cannot reach into one, so `vite.config.ts` hands every CSS chunk to
 * this module's sink on `globalThis` and each entry adopts it into the root it owns — the shadow
 * root for the embed (`Widget.tsx`), the document for the standalone shell (`main.tsx`).
 *
 * ⚠ **`SINK_KEY` and the sink's shape are a contract with a stringified `injectCodeFunction`
 * that cannot import them**, so a rename here is silent; `sheet.test.ts` fails on drift.
 *
 * `@font-face` is NOT here and must not be: a face registered inside a shadow root is never
 * applied, so `styles/fonts.ts` keeps its own tag in `document.head`.
 */

/** The property the build's `injectCodeFunction` writes to on `globalThis`. */
export const SINK_KEY = '__syAtlasCss'

/**
 * One emitted CSS chunk. `id` is Vite's `data-vite-dev-id`, present only under `pnpm dev`, where
 * an HMR edit re-sends the same module's text: keying on it is what makes an edit REPLACE a chunk
 * rather than stack a second copy behind it. A production build sends each chunk once, with no id.
 */
type Chunk = { id: string | null; css: string }

type Sink = {
  chunks: Chunk[]
  /** Re-sync callbacks, one per adopted root. */
  listeners: (() => void)[]
}

function sink(): Sink {
  const scope = globalThis as unknown as Record<string, Sink | undefined>

  return (scope[SINK_KEY] ??= { chunks: [], listeners: [] })
}

/** One `@property` rule, as the minifier emits it: a name, then a brace-free body. */
const PROPERTY_RULE = /@property\s+--[\w-]+\s*\{[^}]*\}/g

/** Every `@property` rule in a chunk's CSS, in order. */
export function propertyRules(css: string): string[] {
  return css.match(PROPERTY_RULE) ?? []
}

/** The one document-level sheet holding the hoisted registrations, shared by every root. */
let propertySheet: CSSStyleSheet | null = null

/**
 * Register the sheet's `@property` rules on the document that owns `root` — document-global either
 * way, as `docs/embedding.md` declares, and a constructed sheet so `style-src` is not asked again.
 * ⚠ **An `@property` rule inside a shadow root is ignored** (Chromium 143), and Tailwind 4 composes
 * every border, shadow and ring through `--tw-*` names, so the embed shipped with none of them.
 */
function hoistProperties(root: DocumentOrShadowRoot, chunks: Chunk[]): void {
  if (!(root instanceof ShadowRoot)) return

  const rules = chunks.flatMap((chunk) => propertyRules(chunk.css))

  if (rules.length === 0) return

  const owner = root.host.ownerDocument

  propertySheet ??= new CSSStyleSheet()
  propertySheet.replaceSync(rules.join('\n'))

  if (!owner.adoptedStyleSheets.includes(propertySheet)) {
    owner.adoptedStyleSheets = [...owner.adoptedStyleSheets, propertySheet]
  }
}

/**
 * Adopt the widget's stylesheet into one root, and keep it adopted as later chunks
 * arrive.
 *
 * Lazy chunks are the reason this subscribes rather than reading once: `vite.config.ts`
 * sets `relativeCSSInjection`, so a route's CSS lands when that chunk is imported —
 * long after the first root adopted anything.
 *
 * A root adopted twice is not a second copy: the sheets this call owns are replaced in
 * place, and sheets adopted by anybody else keep their order ahead of ours.
 */
export function adoptStyles(root: DocumentOrShadowRoot): void {
  const live = sink()
  const owned = new Map<string, CSSStyleSheet>()

  const sync = () => {
    const mine = live.chunks.map((chunk, index) => {
      // A build chunk has no id, so its position IS its identity. That is sound
      // because the sink only ever appends: index `n` is the same chunk it was.
      const key = chunk.id ?? `@${index}`
      let sheet = owned.get(key)

      if (!sheet) {
        sheet = new CSSStyleSheet()
        owned.set(key, sheet)
      }

      sheet.replaceSync(chunk.css)

      return sheet
    })

    const foreign = root.adoptedStyleSheets.filter((sheet) => !mine.includes(sheet))

    root.adoptedStyleSheets = [...foreign, ...mine]
    hoistProperties(root, live.chunks)
  }

  sync()
  live.listeners.push(sync)
}
