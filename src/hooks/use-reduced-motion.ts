import { useMediaQuery } from 'react-responsive'

/**
 * Whether this viewer wants motion kept to a minimum (#104).
 *
 * Built on `react-responsive`, the media-query mechanism `src/config/responsive.ts` already uses,
 * for two properties: it is LIVE, so a viewer turning the preference on mid-session sees the motion
 * settle, and it never touches `window`, so the node lane renders "motion is allowed" not a throw.
 *
 * **Not framer-motion's `useReducedMotion`**, though framer is already a dependency: it reads the
 * preference ONCE at mount, so it would disagree with the live seams beside it for the rest of any
 * session the viewer flipped the setting in. `providers.tsx` therefore computes `MotionConfig`'s
 * value from THIS hook, never `reducedMotion="user"` (#102). Seams: `src/components/AGENTS.md`.
 */
export function usePrefersReducedMotion() {
  return useMediaQuery({ query: '(prefers-reduced-motion: reduce)' })
}
