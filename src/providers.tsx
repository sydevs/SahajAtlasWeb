import { QueryClientProvider } from '@tanstack/react-query'
import { HelmetProvider } from 'react-helmet-async'
import { LazyMotion, MotionConfig, domMin } from 'framer-motion'
import { StrictMode } from 'react'
import { useTranslation } from 'react-i18next'

import { DirectionProvider } from './components/atoms/direction'
import { queryClient } from './config/query-client'
import { usePrefersReducedMotion } from './hooks/use-reduced-motion'

/**
 * One switch for every `m.*` in the tree — today the drawer-content cross-fade (issue #102). Driven
 * by our own `usePrefersReducedMotion`, not framer's `reducedMotion="user"`, which reads the media
 * query once at mount: a viewer who turns the preference on mid-session would keep the motion, and
 * disagree with the map and the vaul CSS, which are both live (`src/components/AGENTS.md`).
 */
function ReducedMotion({ children }: { children: React.ReactNode }) {
  const reduce = usePrefersReducedMotion()

  return <MotionConfig reducedMotion={reduce ? 'always' : 'never'}>{children}</MotionConfig>
}

/**
 * The page language's reading direction, for Radix and `useDirection`. Here rather than beside a
 * root's `dir`, because the embed (`Widget.tsx`) and the standalone site (`App.tsx`) each write
 * their own, and the report dialog sits outside `AppShell`.
 */
function ReadingDirection({ children }: { children: React.ReactNode }) {
  const { i18n } = useTranslation()

  // ⚠ Never a bare `dir()`, which follows the copy: until that lands, a Persian page's menus would
  // read left to right inside a root already reading right to left.
  return <DirectionProvider dir={i18n.dir(i18n.language)}>{children}</DirectionProvider>
}

/**
 * All of framer-motion this app ships: an `m.*` draws its engine from here, where a `motion.*` one
 * bundles every feature — 17.5 KiB gz more eager graph. ⚠ **`domMin` is `initial`, `animate`, `exit`
 * and `transition`, only**: a `whileHover`, `drag` or `layout` prop renders and does nothing — move
 * to `domAnimation`. ⚠ **An `m.*` with no `LazyMotion` above it never leaves its `initial` values.**
 */
const MOTION_FEATURES = domMin

// No Radix provider but the direction's is mounted here — links route through react-router's own
// <Link>/useNavigate, and each Radix overlay (Dialog/Select) is given a `container`
// pointing at the widget wrapper so it portals inside the brand-themed,
// light/dark-scoped root rather than to document.body. ⚠ Tooltip is the one primitive
// that demands a provider, and carries its own: `Button/Tooltip.tsx` says why not here.
export default function Providers({ children }: { children: React.ReactNode }) {
  return (
    <StrictMode>
      <QueryClientProvider client={queryClient}>
        <HelmetProvider>
          <LazyMotion strict features={MOTION_FEATURES}>
            <ReducedMotion>
              <ReadingDirection>{children}</ReadingDirection>
            </ReducedMotion>
          </LazyMotion>
        </HelmetProvider>
      </QueryClientProvider>
    </StrictMode>
  )
}
