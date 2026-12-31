// ⚠ First, before any fixture is imported: see `clock.ts`.
import './clock'

import type { Decorator, Preview } from '@storybook/react-vite'
import type { Direction } from '@/components/atoms/direction'

import { type ReactNode, useCallback, useEffect, useLayoutEffect, useState } from 'react'
import { MemoryRouter } from 'react-router'
import clsx from 'clsx'
import { I18nextProvider } from 'react-i18next'
import { useArgs } from 'storybook/preview-api'
import { configure, sb } from 'storybook/test'

import { installBackend } from './backend'
import { ComponentPage } from './ComponentPage'
import { STORY_I18N } from './i18n'
import { propArgs, propArgTypes } from './prop-controls'

import Providers from '@/providers'
import { applyTheme, setThemeRoot } from '@/hooks/use-theme'
import { BrandPaletteContext, NO_BRAND_PALETTE } from '@/config/theme/brand-palette'
import { applyPalette, type PaletteRoles } from '@/config/theme/palette'
import { WIDGET_SCOPE_CLASS } from '@/lib/scope'
import {
  DEFAULT_HOST_BACKGROUND,
  HOST_BACKGROUNDS,
  type HostBackground,
  HostBackgroundContext,
} from '@/views/story-controls'

// In production the widget injects its CSS through JS, so a story has to import it directly.
import '@/styles/globals.css'
// Stories mount components without App. So this file also registers the self-hosted faces (#91).
import '@/styles/fonts'

// A story fails the QR encoder through this spy (QrPoster `Failed`); every other story gets the
// real one. Storybook resets a spy before each story.
sb.mock(import('../src/lib/share/qr.ts'), { spy: true })

// A story's script waits on the security check's frame and on lazy chunks, which a busy browser
// does not always deliver inside the library's one-second default.
configure({ asyncUtilTimeout: 5000 })

// Every SahajCloud read a story makes is answered from fixtures (`./backend.ts`).
installBackend()

// Brand presets sampled from real tenants (#16). Selecting one runs the production applyPalette
// on the story's root, so the library previews what an embed renders; the first preset applies no
// override, keeping the built-in green and coral. ⚠ Each preset is one module object, because the
// map memoises its marker colors on the palette's identity.
const PALETTES: Record<string, PaletteRoles> = {
  'wemeditate.com': NO_BRAND_PALETTE,
  'shrimataji.org': { primary: '#64032E', secondary: '#A11F0C', background: '#F0ECE2' },
  'sahajayoga.org': { primary: '#5D6F44', secondary: '#D47B2C' },
}

const PALETTE_NAMES = Object.keys(PALETTES)

type Theme = 'light' | 'dark'

/**
 * Where a Docs page's examples portal their overlays, and the theme root while one is open.
 *
 * A Docs page draws many examples in one document, and the widget has ONE theme root
 * (`use-theme.ts`), so no single example's wrapper can be it. ⚠ Never `<html>`, as the standalone
 * build has it: the scope class there would restyle the Docs page's own text and tables.
 */
let docsRoot: HTMLDivElement | undefined

const docsThemeRoot = () => {
  if (!docsRoot) {
    docsRoot = document.createElement('div')
    docsRoot.dataset.syStoryOverlays = ''
    document.body.append(docsRoot)
  }

  return docsRoot
}

type StoryRootProps = {
  /** The story's id, so each starts at `/`, not where the last one navigated. */
  id: string
  theme: Theme
  direction: Direction
  palette: PaletteRoles
  /** A Docs page, with other examples beside this one. */
  docs: boolean
  /** A host page is chosen in the backgrounds menu, so the widget's own background steps aside. */
  onHostPage: boolean
  /** A view or the whole widget: it owns its canvas edge to edge. */
  fullBleed: boolean
  children: ReactNode
}

/**
 * The widget's own root around one example, as `src/providers.tsx` builds it, plus a Router and
 * i18n with bundled resources (`./i18n`). Alone on its canvas the example's wrapper is the theme
 * root, as `Widget.tsx`'s is in an embed. On a Docs page the shared `docsThemeRoot` is, and each
 * wrapper carries the scope class, the theme and the brand variables for its own subtree.
 */
function StoryRoot({
  id,
  theme,
  direction,
  palette,
  docs,
  onHostPage,
  fullBleed,
  children,
}: StoryRootProps) {
  const [wrapper, setWrapper] = useState<HTMLElement | null>(null)

  // `overlayContainer()` is read in a render body, so the root is published as the wrapper
  // attaches: `children` wait for it, and an effect would run only after their first render,
  // sending an overlay that opens at once to the page instead.
  const attach = useCallback(
    (node: HTMLElement | null) => {
      if (node) setThemeRoot(docs ? docsThemeRoot() : node)
      setWrapper(node)
    },
    [docs],
  )

  useLayoutEffect(() => {
    if (!wrapper) return

    const root = docs ? docsThemeRoot() : wrapper

    if (docs) {
      root.className = clsx(WIDGET_SCOPE_CLASS, theme)
      root.dir = direction
    }
    setThemeRoot(root)
    applyTheme(theme)
    applyPalette(root, palette, theme)
    if (docs) applyPalette(wrapper, palette, theme)

    return () => {
      if (!docs) setThemeRoot(null)
    }
  }, [wrapper, docs, theme, direction, palette])

  // The canvas takes the theme's background, so a dark story scrolled past its first screen
  // never shows a light page behind it. A Docs page keeps Storybook's own.
  useEffect(() => {
    if (!wrapper || docs || onHostPage || fullBleed) return

    const page = wrapper.ownerDocument

    page.body.style.backgroundColor = getComputedStyle(wrapper).backgroundColor

    return () => {
      page.body.style.backgroundColor = ''
    }
  }, [wrapper, docs, onHostPage, fullBleed, palette, theme])

  return (
    <I18nextProvider i18n={STORY_I18N[direction]}>
      <MemoryRouter key={id}>
        <Providers>
          <div
            ref={attach}
            // Inline styles on purpose: this file sits outside what Tailwind scans for classes.
            className={clsx(WIDGET_SCOPE_CLASS, theme)}
            dir={direction}
            style={{
              color: 'var(--color-foreground)',
              backgroundColor: onHostPage || fullBleed ? undefined : 'var(--color-background)',
              minHeight: fullBleed && !docs ? '100vh' : undefined,
              // On a Docs page Storybook's own frame pads the example.
              padding: docs && !fullBleed ? '1rem' : undefined,
            }}
          >
            <BrandPaletteContext.Provider value={palette}>
              {wrapper && children}
            </BrandPaletteContext.Provider>
          </div>
        </Providers>
      </MemoryRouter>
    </I18nextProvider>
  )
}

const withWidgetRoot: Decorator = (Story, context) => {
  const { globals, parameters } = context
  const palette = PALETTES[globals.palette] ?? NO_BRAND_PALETTE
  const chosen = globals.backgrounds?.value as HostBackground | undefined
  const host = chosen && chosen in HOST_BACKGROUNDS ? chosen : undefined
  // A `default…` setting (`defaultOpen`) is read once, on mount, so changing one remounts the story.
  const seeds = Object.entries(context.args)
    .filter(([name]) => name.startsWith('default'))
    .map(([name, value]) => `${name}:${String(value)}`)
    .join()

  return (
    <StoryRoot
      direction={globals.direction === 'rtl' ? 'rtl' : 'ltr'}
      docs={context.viewMode === 'docs'}
      fullBleed={parameters.layout === 'fullscreen'}
      id={context.id}
      palette={palette}
      theme={globals.theme === 'dark' ? 'dark' : 'light'}
      onHostPage={host !== undefined}
    >
      <HostBackgroundContext.Provider value={host ?? DEFAULT_HOST_BACKGROUND}>
        {parameters.frame === 'panel' ? (
          // A component that fills its container, shown at the side panel's width.
          <div style={{ width: 384, maxWidth: '100%' }}>
            <Story key={seeds} />
          </div>
        ) : (
          <Story key={seeds} />
        )}
      </HostBackgroundContext.Provider>
    </StoryRoot>
  )
}

// A setting the component reports back, and the callback that reports it.
const BOUND = [
  ['checked', 'onChange'],
  ['value', 'onChange'],
  ['open', 'onOpenChange'],
] as const

/**
 * Keeps a controlled setting and its control in step, so no story wraps its component to do it:
 * where a story sets `value`, `checked` or `open`, what the component reports goes back to that
 * setting. The story's own callback still runs, and a `render` that passes its own wins.
 */
const withBoundControls: Decorator = (Story, { args }) => {
  // eslint-disable-next-line react-hooks/rules-of-hooks -- Storybook's hook, which a decorator may call
  const [, updateArgs] = useArgs()
  const bound: Record<string, unknown> = {}

  for (const [setting, callback] of BOUND) {
    if (!(setting in args) || callback in bound) continue

    const own: unknown = args[callback]

    bound[callback] = (next: unknown, ...rest: unknown[]) => {
      // A native field reports the event, and every other input the value itself.
      const target = (next as { target?: Record<string, unknown> } | null)?.target

      updateArgs({ [setting]: target && setting in target ? target[setting] : next })
      if (typeof own === 'function') own(next, ...rest)
    }
  }

  return <Story args={{ ...args, ...bound }} />
}

const preview: Preview = {
  decorators: [withBoundControls, withWidgetRoot],
  argTypesEnhancers: [propArgTypes],
  argsEnhancers: [propArgs],
  // Every component gets a Docs page, generated from its own code (sydevs/SahajCloud#902).
  tags: ['autodocs'],
  parameters: {
    // Storybook's own centring. A view fills its window instead (`VIEW_META`).
    layout: 'centered',
    // Each setting's description shows beside its control on a story, as on the Docs page.
    // Attributes that change nothing a person can see have no control anywhere, nor has a unit
    // spec's way into a state (`initialSubmitted`), which a story reaches by its `play` script.
    controls: {
      expanded: true,
      exclude: /^(className|ref|id|name|dir|autoComplete|aria-.*|data-.*|initial[A-Z].*)$/,
    },
    // The host pages a widget may sit on, in Storybook's own backgrounds menu. With none chosen
    // a component sits on the widget's own background, and a view on a white page.
    backgrounds: {
      options: Object.fromEntries(
        Object.entries(HOST_BACKGROUNDS).map(([name, page]) => [
          name,
          { name, value: page.background },
        ]),
      ),
    },
    docs: {
      page: ComponentPage,
      // The code under an example is the example with its settings filled in, never the story's
      // source: a designer copies code that works.
      source: { type: 'dynamic' },
    },
  },
  globalTypes: {
    theme: {
      description: 'Light or dark, on every example',
      toolbar: {
        title: 'Theme',
        icon: 'mirror',
        dynamicTitle: true,
        items: [
          { value: 'light', title: 'Light', icon: 'sun' },
          { value: 'dark', title: 'Dark', icon: 'moon' },
        ],
      },
    },
    direction: {
      description: 'The reading direction, as the page language sets it in an embed',
      toolbar: {
        title: 'Direction',
        icon: 'transfer',
        dynamicTitle: true,
        items: [
          { value: 'ltr', title: 'Left to right' },
          { value: 'rtl', title: 'Right to left' },
        ],
      },
    },
    palette: {
      description: 'Tenant brand palette, applied through the production applyPalette',
      toolbar: {
        title: 'Brand palette',
        icon: 'paintbrush',
        dynamicTitle: true,
        items: PALETTE_NAMES,
      },
    },
  },
  initialGlobals: {
    theme: 'light',
    direction: 'ltr',
    palette: PALETTE_NAMES[0],
  },
}

export default preview
