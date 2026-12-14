// Organisms are complex, data-connected sections: React Query, the map,
// forms. This is the public import surface:
// `import { DynamicEventsList } from '@/components/organisms'`. See
// DESIGN_SYSTEM.md. This uses explicit named exports only. The Mapbox
// sub-module's layer and theme helpers are internal, and this file does not
// re-export them (see docs/rules/mapbox.md).
export { MapSearch } from './Mapbox'

// Only the data-connected container is public: the presentational `EventsList`
// is consumed solely by `DynamicEventsList` and its own story, so per
// DESIGN_SYSTEM.md's single-use rule it stays module-private.
export { DynamicEventsList } from './EventsList'
export { FilterNotice } from './FilterNotice'

// SearchFilters — the controlled filter form in the phone's filter drawer: Where, Online or in person,
// Day, Time of day, Language, then Frequency and Dates under More filters.
export { SearchFilters } from './SearchFilters'

// ⚠ Nothing imports this line — `App` takes `ReportIssueModal` by folder path, since the eager
// shell may not import a tier barrel. It stays because the edge is what keeps rolldown merging
// the modal's chunk into the eager cluster: dropping it split `Modal`, `Textarea` and
// `use-turnstile` out, taking the standalone graph from 15 chunks to 18 and 0.8 KiB over its
// budget (measured 2026-12-14). Re-measure with `pnpm build && pnpm size` before removing it.
/** @chunkAnchor */
export { ReportIssueModal } from './ReportIssueForm'

// NOTE: EventDetails and RegistrationForm are deliberately NOT re-exported.
// The EventView drawer view lazy-loads EventDetails
// (`lazy(() => import('@/components/organisms/EventDetails'))` in
// src/views/EventView/EventView.tsx) to keep it out of the main chunk. That
// family is only reached through that dynamic import. Re-exporting them
// here would add them back into every barrel consumer's static graph, and
// defeat the code-split. Import them by direct path.
