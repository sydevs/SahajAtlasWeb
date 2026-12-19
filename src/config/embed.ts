/**
 * The configuration the loader handed us, and what it observed about the host page (#149).
 *
 * A mutable module singleton, mirroring `config/api/auth.ts` and `config/live-preview/protocol.ts`:
 * page-global BOOT SESSION-STATE decided once before React exists, not a `WidgetMode` axis the
 * tree branches on, for the same reason live preview is not one.
 *
 * Configuration arrives on the loader's script URL, so there is nothing for the element to observe
 * and the values are known before it is created. Passing them through attributes to read them back
 * would reintroduce the attribute surface this removes, and put them within a host sanitizer's
 * reach. One widget runs per page (`Widget.tsx` enforces it), which makes a singleton honest.
 */
import type { LoaderConfig } from '@/loader/config'
import type { EmbedFingerprint } from '@/loader/detect'

/**
 * This is the default the widget renders under when nothing booted it: the standalone dev entry, and every Ladle story.
 * Every field deliberately holds the permissive answer.
 * So a surface that never heard of the loader behaves exactly as it did before the loader existed.
 */
export const DEFAULT_EMBED_CONFIG: LoaderConfig = {
  key: null,
  map: true,
  routing: 'query',
  alias: false,
  routeFromPage: false,
  filters: 'buttons',
}

/** The script's `intro`: on only where a host wrote `true` or `1`, the reverse of `map`. */
export const introShown = (value: string | undefined): boolean => value === 'true' || value === '1'

type EmbedBoot = {
  config: LoaderConfig
  /**
   * What the loader measured about this page, or `null` outside a loader-driven boot.
   *
   * **This is ONE observation, not two.** A second copy of it, captured on loader idle, drifted and
   * still named the first page after a host SPA navigated away. The mount is read at the send site
   * instead (`lib/mount.ts`) and joined to this field there.
   */
  observed: EmbedFingerprint | null
}

const embed: EmbedBoot = {
  config: DEFAULT_EMBED_CONFIG,
  observed: null,
}

export default embed
