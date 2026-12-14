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
export { FilterNotice } from './FilterNotice'

// SearchFilters — the controlled filter form in the phone's filter drawer: Where, Online or in person,
// Day, Time of day, Language, then Frequency and Dates under More filters.
export { SearchFilters } from './SearchFilters'

// ⚠ Nothing imports these two lines — `App` takes `ReportIssueModal`, and three views take
// `FilterMenus`, by folder path, since the eager shell may not import a tier barrel. Each edge is
// what keeps rolldown merging that family into a chunk beside its callers'. Dropping the modal's
// put the standalone graph 1.2 KiB over budget; dropping the filters' left every budget green and
// added 0.7 KiB gzipped to each lazy view, which `pnpm size` does not measure (2026-12-14).
/** @chunkAnchor */
export { FilterMenus, FilterSidePanel } from './FilterMenus'
/** @chunkAnchor */
export { ReportIssueModal } from './ReportIssueForm'

// NOTE: EventDetails and RegistrationForm are deliberately NOT re-exported.
// The EventView drawer view lazy-loads EventDetails
// (`lazy(() => import('@/components/organisms/EventDetails'))` in
// src/views/EventView/EventView.tsx) to keep it out of the main chunk. That
// family is only reached through that dynamic import. Re-exporting them
// here would add them back into every barrel consumer's static graph, and
// defeat the code-split. Import them by direct path.
