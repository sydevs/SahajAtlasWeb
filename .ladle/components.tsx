import type { GlobalProvider, GlobalState } from '@ladle/react'

import { type ReactNode, useEffect, useLayoutEffect, useState } from 'react'
import { ActionType, ThemeState, useLadleContext } from '@ladle/react'
import { MemoryRouter } from 'react-router'
import clsx from 'clsx'
import { Context as ResponsiveContext } from 'react-responsive'
import { I18nextProvider } from 'react-i18next'

import { installBackend } from './backend'
import storyI18n from './i18n'

import Providers from '@/providers'
import { DARK_SCHEME_QUERY, mediaMatches, watchMedia } from '@/config/responsive'
import { applyTheme, useTheme } from '@/hooks/use-theme'
import { BrandPaletteContext, NO_BRAND_PALETTE } from '@/config/theme/brand-palette'
import { applyPalette, type PaletteRoles } from '@/config/theme/palette'
import { WIDGET_SCOPE_CLASS } from '@/lib/scope'
import { VIEW_CONTROLS } from '@/views/story-controls'

// In production the widget injects its CSS through JS, so a story has to import it directly.
import '@/styles/globals.css'
// Stories mount components without App. So this file also registers the
// self-hosted faces (#91). Without this line, every preview renders in
// the fallback system sans-serif font.
import '@/styles/fonts'

// Ladle has no widget wrapper: `<html>` is the theme root, as in the standalone build, so it must
// carry the style scope class or no rule in the sheet matches (issue #91). At module scope, since
// an effect would let every story paint unstyled for one frame. ⚠ Not enough alone — the viewport
// control re-renders the story into an iframe this never reaches; the wrapper below carries it too.
if (typeof document !== 'undefined') {
  document.documentElement.classList.add(WIDGET_SCOPE_CLASS)
}

// Every SahajCloud read a story makes is answered from fixtures (`./backend.ts`).
if (typeof window !== 'undefined') installBackend()

// Brand presets sampled from real tenants (issue #16). Selecting one runs the production
// applyPalette on the story wrapper, so Ladle previews what an embed renders; the first preset
// applies no override, keeping the built-in green and coral. ⚠ Each preset is one module object,
// because the map memoises its marker colors on the palette's identity.
const PALETTES: Record<string, PaletteRoles> = {
  'wemeditate.com': NO_BRAND_PALETTE,
  'shrimataji.org': { primary: '#64032E', secondary: '#A11F0C', background: '#F0ECE2' },
  'sahajayoga.org': { primary: '#5D6F44', secondary: '#D47B2C' },
}

const PALETTE_NAMES = Object.keys(PALETTES)
const DEFAULT_PALETTE = PALETTE_NAMES[0]

const PALETTE_CONTROL = {
  // Ladle exports this union only as strings; its state is typed by an enum it keeps private,
  // holding the same values.
  type: 'select' as GlobalState['control'][string]['type'],
  name: 'Brand palette',
  options: PALETTE_NAMES,
  defaultValue: DEFAULT_PALETTE,
  value: DEFAULT_PALETTE,
  description: 'Tenant brand palette applied via the production applyPalette',
}

// The view stories' own controls' values (`src/views/story-controls.ts`), kept from story to
// story, so a reviewer browsing the views in one setup stays in it.
const viewControlValues: Record<string, unknown> = {}

// A view control's value from the address, so a link such as `?arg-form=Expanded` opens in it:
// Ladle seeds only a story's own args from the URL, and these are the decorator's.
const addressValue = (key: string, type: string): unknown => {
  const raw = new URLSearchParams(window.location.search).get(`arg-${key}`)

  if (raw === null) return undefined

  return type === 'boolean' ? raw === 'true' : decodeURI(raw)
}

// The global decorator, mirroring src/providers.tsx: React Query and Helmet, with no UI-library
// provider — Radix primitives are headless and need none. It adds the two things the app entry
// supplies and a story otherwise lacks: a Router, for the components that call react-router hooks,
// and i18n with bundled resources (`./i18n`).
//
// The brand palette is a native Ladle control registered on every story. It applies a tenant
// preset to the story wrapper through the production applyPalette, and hands it down through
// BrandPaletteContext as BrandTheme does, so the map's markers follow it.
export const Provider: GlobalProvider = ({ children }) => {
  const { globalState, dispatch } = useLadleContext()
  const ladleTheme = globalState.theme

  // Ladle's light, dark and auto toggle drives the whole canvas: this maps it onto the root class
  // through the same applyTheme seam `useTheme` uses, which Tailwind (`darkMode: 'class'`) and
  // `useTheme` both read, so the toggle re-themes every story including the Mapbox basemap.
  // Ladle's own chrome keeps Ladle's theme, which is expected.
  useEffect(() => {
    if (ladleTheme === ThemeState.Auto) {
      const sync = () => applyTheme(mediaMatches(DARK_SCHEME_QUERY) ? 'dark' : 'light')

      sync()

      return watchMedia(DARK_SCHEME_QUERY, sync)
    }

    applyTheme(ladleTheme === ThemeState.Dark ? 'dark' : 'light')
  }, [ladleTheme])

  const [wrapper, setWrapper] = useState<HTMLElement | null>(null)
  const { theme } = useTheme()

  // View stories are full-view drawer pages, each owning the whole canvas
  // through the ViewHarness, and the whole widget's story is a host page. So
  // both fill Ladle's main area edge to edge: no component-preview padding of
  // ours, and none of Ladle's own around it. Every other tier keeps both.
  const isView = globalState.story?.startsWith('views--')
  const fullBleed = isView || globalState.story?.startsWith('interactive--')

  useEffect(() => {
    if (!fullBleed) return

    const root = document.documentElement.style

    root.setProperty('--ladle-main-padding', '0')
    root.setProperty('--ladle-main-padding-mobile', '0')

    return () => {
      root.removeProperty('--ladle-main-padding')
      root.removeProperty('--ladle-main-padding-mobile')
    }
  }, [fullBleed])

  const { control, controlInitialized } = globalState

  useEffect(() => {
    for (const key of Object.keys(VIEW_CONTROLS)) {
      if (control[key]) viewControlValues[key] = control[key].value
    }
  }, [control])

  // Ladle wipes control state on each story change, and the args provider only re-seeds a story's
  // own args, so this re-adds the palette control whenever it is missing — after the story's
  // controls initialize, and merging onto them rather than overwriting. The args provider's own
  // effect runs once per story, so it never wipes it back out. Views, and only views, get theirs.
  useEffect(() => {
    if (!controlInitialized) return

    const missing = isView
      ? Object.entries(VIEW_CONTROLS)
          .filter(([key]) => !control[key])
          .map(([key, def]) => [
            key,
            {
              ...def,
              value: viewControlValues[key] ?? addressValue(key, def.type) ?? def.defaultValue,
            },
          ])
      : []

    if (control.palette && missing.length === 0) return

    dispatch({
      type: ActionType.UpdateControl,
      value: {
        ...control,
        palette: control.palette ?? PALETTE_CONTROL,
        ...Object.fromEntries(missing),
      },
    })
  }, [control, controlInitialized, isView, dispatch])

  const palette = PALETTES[control.palette?.value ?? DEFAULT_PALETTE] ?? NO_BRAND_PALETTE

  // This repaints the wrapper when the chosen palette or the resolved
  // theme changes. applyPalette resets the managed variables before it
  // applies new ones. So switching back to the default restores the
  // built-in palette on its own.
  useEffect(() => {
    if (wrapper) applyPalette(wrapper, palette, theme)
  }, [wrapper, palette, theme])

  // The story's own page takes the theme's background, so a dark story scrolled past its first
  // screen, or framed at a fixed width, never shows the light page behind it.
  useEffect(() => {
    if (!wrapper) return

    const page = wrapper.ownerDocument
    const background = getComputedStyle(wrapper).backgroundColor

    page.documentElement.style.backgroundColor = background
    page.body.style.backgroundColor = background

    return () => {
      page.documentElement.style.backgroundColor = ''
      page.body.style.backgroundColor = ''
    }
  }, [wrapper, palette, theme])

  return (
    <I18nextProvider i18n={storyI18n}>
      {/* Keyed on the story, so each one starts at `/`, not where the last one navigated. */}
      <MemoryRouter key={globalState.story}>
        <Providers>
          {/* The scope class sits on both this wrapper and <html>: in viewport mode the story
              renders into an iframe the module-scope class never reaches, and only an ancestor
              inside the tree travels with it. The theme class travels too, or the palette's bare
              `:where(.sy-atlas)` `:root` arm re-declares the LIGHT palette below this element. */}
          <main
            ref={setWrapper}
            className={clsx(
              WIDGET_SCOPE_CLASS,
              theme,
              'min-h-screen bg-background text-foreground',
              !fullBleed && 'p-4 md:p-12',
            )}
          >
            <StoryDevice element={wrapper}>
              <BrandPaletteContext.Provider value={palette}>
                {children}
              </BrandPaletteContext.Provider>
            </StoryDevice>
          </main>
        </Providers>
      </MemoryRouter>
    </I18nextProvider>
  )
}

/**
 * At a fixed story width Ladle renders the story into an iframe from this same script, so
 * `window` and its media queries are still the outer page's, and a phone-sized story laid out as a
 * desktop. Every width question in the app goes through react-responsive (`config/responsive.ts`),
 * which answers from this context's size instead when one is given: the story's own window.
 */
function StoryDevice({ element, children }: { element: HTMLElement | null; children: ReactNode }) {
  const [device, setDevice] = useState<{ width: number; height: number }>()

  useLayoutEffect(() => {
    const frame = element?.ownerDocument.defaultView

    if (!frame || frame === window) {
      setDevice(undefined)

      return
    }

    const measure = () => setDevice({ width: frame.innerWidth, height: frame.innerHeight })

    measure()
    frame.addEventListener('resize', measure)

    return () => frame.removeEventListener('resize', measure)
  }, [element])

  return <ResponsiveContext.Provider value={device}>{children}</ResponsiveContext.Provider>
}
