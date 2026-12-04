// @imoaazahmed originally wrote this file.
// This version reworks it to observe a configurable root class.
// So a single theme signal drives Tailwind, the Radix tokens, and the Mapbox basemap.

import { useSyncExternalStore } from 'react'

import { ancestors, hostTheme } from '@/config/theme/host-background'

const ThemeProps = {
  light: 'light',
  dark: 'dark',
  auto: 'auto',
} as const

// This is the resolved theme, written to the root class. Tailwind, the tokens, and Mapbox all read it.
type Theme = typeof ThemeProps.light | typeof ThemeProps.dark
// What a host asks for: a resolved theme, or `'auto'` to follow the page (or, standalone, the system).
export type ThemeSetting = Theme | typeof ThemeProps.auto

/**
 * How the widget reads `theme`, off the loader script's URL or the frame's: `light` or `dark`
 * forces one, and anything else — absent, `auto`, a typo — is `auto` (`resolveTheme`).
 *
 * ⚠ **Matched case-insensitively, like `locale` on the same URL.** This parameter is the only way
 * off the automatic answer, so a host writing `theme=Light` to guard a light page would
 * otherwise get the dark atlas it was guarding against, with nothing to say so.
 */
export const themeSetting = (value?: string | null): ThemeSetting => {
  const asked = value?.toLowerCase()

  return asked === ThemeProps.light || asked === ThemeProps.dark ? asked : ThemeProps.auto
}

// The theme root's class is the single source of truth.
// Tailwind, through `darkMode: 'class'`, the semantic tokens, and the Mapbox basemap, through `MAP_STYLES[theme]`, all key off it.
// In the standalone app, the root is the host page's `<html>` element.
// Embedded, the widget scopes it to its own wrapper, through `setThemeRoot`.
// So the widget never mutates the host page's `<html>` element. Its brand variables and theme class stay inside the widget.
let themeRoot: HTMLElement | null = null

// This is the element the theme machinery reads and writes.
// It is the single source of truth for "what is the theme root."
// `useTheme` and `BrandTheme`'s palette paint both share it.
export const getThemeRoot = (): HTMLElement => themeRoot ?? document.documentElement

// These are subscriptions that must re-observe when the root element changes. See `subscribe` below.
// This is a Set, so each live `useTheme` caller re-attaches its own observer.
const rootListeners = new Set<() => void>()

// This points the theme machinery at a specific element, the widget wrapper.
// Pass null to fall back to `<html>`.
// This notifies live subscribers, so they re-observe the new root and re-read the current theme.
export const setThemeRoot = (el: HTMLElement | null) => {
  if (themeRoot === el) return
  themeRoot = el
  rootListeners.forEach((notify) => notify())
}

// `useTheme` observes the root's class.
// So every consumer reacts to a change made anywhere, such as the system watcher or the Ladle theme toggle.
// The observer follows the active root.
// If `setThemeRoot` swaps that root, each subscription re-attaches.
const subscribe = (onChange: () => void) => {
  let observer: MutationObserver | null = null

  const attach = () => {
    observer?.disconnect()
    observer = new MutationObserver(onChange)
    observer.observe(getThemeRoot(), { attributes: true, attributeFilter: ['class'] })
  }

  const onRootChange = () => {
    attach()
    onChange()
  }

  rootListeners.add(onRootChange)
  attach()

  return () => {
    rootListeners.delete(onRootChange)
    observer?.disconnect()
  }
}

const getSnapshot = (): Theme =>
  getThemeRoot().classList.contains(ThemeProps.dark) ? ThemeProps.dark : ThemeProps.light

// Stories and unit tests render through `renderToStaticMarkup`, with no DOM. This defaults to light.
const getServerSnapshot = (): Theme => ThemeProps.light

// This is the single seam for writing the theme to the root class.
// `initTheme`, the system watcher, live preview and the Ladle decorator all use it, so the mechanism never drifts.
export const applyTheme = (theme: Theme) => {
  const root = getThemeRoot()

  root.classList.remove(ThemeProps.light, ThemeProps.dark)
  root.classList.add(theme)
  // NB: this deliberately does NOT write the style scope class. See issue #91.
  // That class belongs on the same element as the theme class, so writing it here looks right.
  // But `getThemeRoot()` falls back to `document.documentElement`, and the widget releases the module-level root on unmount.
  // With two embeds on a page, the survivor's next theme write would then stamp `sy-atlas` onto the HOST page's `<html>` element.
  // That would apply the entire widget stylesheet, Preflight, `.container`, and everything else, to the host's own site.
  // So each owner applies the class to an element it actually owns instead.
  // Those owners are the wrapper in `Widget.tsx`, `<html>` in `index.html`, and the Ladle decorator.
}

// ── Auto resolution + watching ───────────────────────────────────────────────────

const prefersDark = (): boolean => {
  try {
    return (
      typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-color-scheme: dark)').matches
    )
  } catch {
    return false
  }
}

// The embed's `<sahaj-atlas>` element. While one is set, `auto` follows the host page's
// background behind it, not the visitor's system: a dark atlas on a white page (or the reverse)
// is the mismatch this exists to stop. The standalone app has no host, and keeps the system's.
let themeHost: Element | null = null

/** Points `auto` at the host page behind `element`; `null` returns it to the system setting. */
export const setThemeHost = (element: Element | null) => {
  themeHost = element
}

/** The theme a setting paints right now, resolved without touching the DOM. */
export const resolveTheme = (setting: ThemeSetting): Theme => {
  if (setting !== ThemeProps.auto) return setting
  // Unreadable (an image behind the widget): the system decides.
  const fromHost = themeHost && hostTheme(themeHost)

  return fromHost || (prefersDark() ? ThemeProps.dark : ThemeProps.light)
}

// While the preference is `'auto'`, this re-applies the resolved theme whenever its inputs move:
// the system's scheme, and with a host, the host restyling anything the widget sits in (a site's
// own dark mode toggles a class on its root) or the element first coming on screen, where the
// layers a site builder paints beside it become readable. Idempotent, and a no-op without a DOM.
let stopAuto: (() => void) | null = null

const watchAuto = (enabled: boolean) => {
  if (typeof window === 'undefined' || !window.matchMedia) return
  if (!enabled) {
    stopAuto?.()
    stopAuto = null

    return
  }
  if (stopAuto) return

  const reapply = () => applyTheme(resolveTheme(ThemeProps.auto))
  const media = window.matchMedia('(prefers-color-scheme: dark)')
  const host = themeHost
  const mutations = host ? new MutationObserver(reapply) : null
  const sighted =
    host && typeof IntersectionObserver !== 'undefined'
      ? new IntersectionObserver((entries) => {
          if (entries.some((entry) => entry.isIntersecting)) reapply()
        })
      : null

  media.addEventListener('change', reapply)
  if (host) {
    for (const at of ancestors(host))
      mutations?.observe(at, { attributeFilter: ['class', 'style', 'data-theme'] })
    sighted?.observe(host)
  }

  stopAuto = () => {
    media.removeEventListener('change', reapply)
    mutations?.disconnect()
    sighted?.disconnect()
  }
}

// `bindThemeRoot` calls this where the wrapper's callback ref releases the theme root.
// So a torn-down embed leaves no listener firing against a detached wrapper or the host page's `<html>` element.
export const stopSystemWatch = () => watchAuto(false)

// ── Startup (used by main / Widget) ──────────────────────────────────────────────

// There is no stored preference and no picker: the host decides, through `theme=` on the loader
// script or the frame URL, and `auto` is the default — the host page's background for an embed,
// the operating system's setting standalone. The widget therefore writes nothing to the host
// page's storage.

/**
 * Applies a setting to the root class, and watches its inputs while it is `auto`. The one way to
 * pick a mode: a forced one stops the watcher, so it cannot repaint over the choice.
 * A no-op outside the browser.
 */
export const initTheme = (setting: ThemeSetting) => {
  if (typeof document === 'undefined') return

  applyTheme(resolveTheme(setting))
  watchAuto(setting === ThemeProps.auto)
}

/**
 * The theme root's whole lifecycle, for the widget wrapper's callback ref: binding a root engages
 * the watcher an `auto` setting needs, and releasing it (`null`) stops the watcher first.
 * So the two cannot outlive each other, and a stray listener can never write a theme class onto
 * the host's `<html>`, which is where `getThemeRoot()` falls back once the root is released.
 */
export const bindThemeRoot = (element: HTMLElement | null, setting: ThemeSetting) => {
  if (element) {
    setThemeRoot(element)
    initTheme(setting)
  } else {
    stopSystemWatch()
    setThemeRoot(null)
  }
}

// ── Hooks ────────────────────────────────────────────────────────────────────────

// This returns the resolved theme, light or dark, read from the root class. The map and tokens use it.
export const useTheme = () => {
  const theme = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)

  return { theme }
}
