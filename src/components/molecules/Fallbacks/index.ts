// This exports only what is actually consumed outside this folder. The
// policy table, the narrowing function, the action row, the region
// wrapper, and the display hooks are deliberately NOT here. Each would
// license a future view to read the table and hand-roll its own panel,
// which is the drift the unification exists to remove (DESIGN_SYSTEM.md:
// "single-use internals are NOT exported"). The co-located tests and
// stories reach them by module path.
export { LoadingFallback, ErrorFallback } from './Fallbacks'
export { FallbackPanel } from './FallbackPanel'
export { ResetErrorBoundary } from './ResetErrorBoundary'
export { CENTERED_BODY } from './FallbackRegion'
export type { FallbackAlign } from './FallbackRegion'
export type { FallbackKind } from './policy'
