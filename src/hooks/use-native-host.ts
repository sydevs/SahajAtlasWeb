import { useWidgetMode } from '@/config/mode'
import { hasNativeHost } from '@/lib/native-host'

/**
 * True inside a native app's WebView, which opens the atlas as its own page.
 *
 * ⚠ A script embed shares the host page's `window`, so anywhere but our own page a global of that
 * name is the host's, and posting to it would hand a host script every Share and file.
 */
export function useInNativeHost(): boolean {
  return useWidgetMode().standalone && hasNativeHost()
}
