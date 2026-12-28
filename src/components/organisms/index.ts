// Organisms are complex, data-connected sections: React Query, the map,
// forms. This is the public import surface:
// `import { DynamicEventsList } from '@/components/organisms'`. See
// DESIGN_SYSTEM.md. This uses explicit named exports only. The Mapbox
// sub-module is reached by folder path, this barrel carrying only the place
// search (see docs/rules/mapbox.md).
export { MapSearch } from './Mapbox'

// Only the data-connected container is public: the presentational `EventsList`
// is consumed solely by `DynamicEventsList` and its own story, so per
// DESIGN_SYSTEM.md's single-use rule it stays module-private.
export { DynamicEventsList } from './EventsList'

// Fallbacks — every state that leaves a viewer with no content, from one policy table
// (issue #89). `FallbackAlert` is the shared body: a dead link, a broken query and an empty
// list are one component reading one table, not three that agree by hand. The table and its
// narrowing function stay module-private — the folder barrel says why. The eager shell takes
// `ErrorFallback` by file path, so it is not here.
export { FallbackAlert, ResetErrorBoundary } from './Fallbacks'
export type { FallbackKind } from './Fallbacks'

// SearchFilters — the controlled filter form in the phone's filter drawer: Where, Online or in person,
// Day, Time of day, Language, then Frequency and Dates under More filters.
export { SearchFilters } from './SearchFilters'

// ⚠ Nothing imports these two lines — every caller takes the component by folder path, which the
// eager shell must. Each edge keeps rolldown merging that family into a chunk beside its callers'.
// Dropping the modal's put the standalone graph 1.2 KiB over budget; dropping the filters' added
// 0.7 KiB gzipped to each lazy view, which `pnpm size` budgets no graph of (2026-12-14).
/** @chunkAnchor */
export { FilterMenus } from './FilterMenus'
/** @chunkAnchor */
export { ReportIssueModal } from './ReportIssueForm'

// NOTE: EventDetails and RegistrationForm are deliberately NOT re-exported. EventView lazy-loads
// EventDetails (`src/views/EventView/EventView.tsx`) to keep it out of the main chunk, and that
// family is reached only through that dynamic import — re-exporting here would add it back into
// every barrel consumer's static graph. Import them by direct path.
export { EventMetadata } from './EventMetadata'
