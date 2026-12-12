import { useWidgetMode } from '@/config/mode'
import { inNativeHost } from '@/lib/native-host'

/**
 * True inside a native app's WebView, which opens the atlas as its own page
 * (`docs/embedding.md` § "In a mobile app").
 *
 * ⚠ A script embed shares the host page's `window`, so anywhere but our own page a global of that
 * name is the host's: reading `inNativeHost()` directly would hand a host script every Share and
 * hide both download controls. Ask this instead.
 */
export function useInNativeHost(): boolean {
  return useWidgetMode().standalone && inNativeHost()
}
