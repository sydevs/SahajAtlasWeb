// This exports only what is actually consumed outside this folder. The
// policy table, the narrowing function, the action row, the shell with its
// region and postures, and the display hooks are deliberately NOT
// here. Each would license a future view to read the table and hand-roll
// its own panel, which is the drift the unification exists to remove
// (DESIGN_SYSTEM.md: "single-use internals are NOT exported"). The
// co-located tests and stories reach them by module path.
// ⚠ `ErrorFallback` is the eager shell's, which takes it by file path:
// through this barrel it would load `FallbackAlert` and the data it reads with every embed.
export { FallbackAlert } from './FallbackAlert'
export { ResetErrorBoundary } from './ResetErrorBoundary'
export type { FallbackKind } from './policy'
