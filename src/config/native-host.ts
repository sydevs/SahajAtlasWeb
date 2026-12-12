/**
 * A native app showing the atlas in its own WebView (`docs/embedding.md` § "In a mobile app").
 *
 * **The app announces itself by injecting one JavaScript channel, `window.SahajAtlasHost`**, and
 * its presence is the whole signal: there is no URL parameter for it. A WebView injects a channel
 * before any page script runs, so it is already there when this is read.
 *
 * ⚠ The channel takes one JSON string with a `type`, and installed app releases cannot be updated:
 * add message types, never change a shipped one.
 */
export const NATIVE_HOST_CHANNEL = 'SahajAtlasHost'

/** What the atlas sends its native host. `share`: open the device's own share sheet. */
export type NativeHostMessage = { type: 'share'; url: string; title?: string }

type Channel = { postMessage: (message: string) => unknown }

/** The host's channel, or `undefined` outside a native app's WebView. */
export function nativeHost(): Channel | undefined {
  if (typeof window === 'undefined') return undefined
  const channel: unknown = Reflect.get(window, NATIVE_HOST_CHANNEL)

  return typeof channel === 'object' &&
    channel !== null &&
    typeof (channel as Partial<Channel>).postMessage === 'function'
    ? (channel as Channel)
    : undefined
}

/** Sends `message` to the native host. False when there is none, or the bridge threw. */
export function postToNativeHost(message: NativeHostMessage): boolean {
  const channel = nativeHost()

  if (!channel) return false

  try {
    channel.postMessage(JSON.stringify(message))

    return true
  } catch {
    return false
  }
}
