// Molecules: small compositions of atoms, taking their data through props. The
// public import surface: `import { EventListItem } from '@/components/molecules'`.
// DESIGN_SYSTEM.md has the rules; a folder surfaces what an outside caller takes.
//
// ⚠ For the views, never for the shell: the two entries, `App.tsx` and
// whatever they import statically take a molecule by its folder path. The
// bundler follows every re-export edge below, used or not, so one import
// of this barrel from the shell puts all of it in the first download:
// 30.9 KiB gz, measured. `src/Widget.standalone.test.ts` pins it.

// ActiveFilterChips — the applied filters as removable chips at the top
// of the search results, rendered by the events list. It takes no props.
// It reads the filters from the URL itself.
export { ActiveFilterChips } from './ActiveFilterChips'

// ListToolbar — the controls row above a results list: a Filters
// button, and on the search results an inline Calendar. A thin
// layout row: the views supply the controls.
export { ListToolbar } from './ListToolbar'

// CheckboxGroup — a list of checkboxes with counts; a long one is searchable and keeps its checked
// options at the top.
export { CheckboxGroup } from './CheckboxGroup'
export type { CheckboxGroupOption, CheckboxGroupProps } from './CheckboxGroup'

// SummaryList — labelled lines with an action at each end: a listing read back before it is
// sent, or a correction's changes as Was and Now.
export { SummaryList } from './SummaryList'
export type { SummaryListProps, SummaryListRow } from './SummaryList'
export type { ListToolbarProps } from './ListToolbar'

// Fallbacks — every state that leaves a viewer with no content, from one policy table
// (issue #89). `FallbackPanel` is the shared body: a dead link, a broken query and an empty
// list are one component reading one table, not three that agree by hand. The table and its
// narrowing function stay module-private — the folder barrel says why.
export { LoadingFallback, ErrorFallback, FallbackPanel, ResetErrorBoundary } from './Fallbacks'
export type { FallbackAlign, FallbackKind } from './Fallbacks'

// FormField — the label, control, and help-or-error shell every form shares, and the one
// definition of the aria-describedby id convention.
export { FormField } from './FormField'
export type { FieldControlProps, FormFieldProps } from './FormField'

// EventFacts — the shared calendar and location fact block for an
// event. It builds and renders the when/where lines, for the panel and,
// through EventSummary, everywhere else.
export { EventFacts } from './EventFacts'
export type { EventFactsProps } from './EventFacts'

// EventSummary — a class at a glance: title, facts and chips. The list
// card renders it, and the Share, Register and confirmation panels box it
// at their top.
export { EventSummary } from './EventSummary'
export type { EventSummaryProps } from './EventSummary'

// The event's triage chips. The list card and the event header share
// this, so the two never drift. The `card` surface trims the list card.
export { EventChips } from './EventChips'
export type { EventChipsProps } from './EventChips'

export { List, ListRow } from './List'

export { ListItem } from './ListItem'
export type { ListItemProps } from './ListItem'

export { EventListItem } from './EventListItem'
export type { EventListItemProps } from './EventListItem'

// NOTE: EventActions, ShareContent and AddToCalendar are deliberately NOT re-exported: between
// them they own react-share, which tree-shaking cannot drop since its imports carry side effects.
// Consumers reach them by leaf path, from a lazy chunk; `index.test.ts` pins it (#96). ⚠ Nothing
// else does — the interface loads behind a lazy seam, outside the graphs `pnpm size` budgets.

export { EventMetadata } from './EventMetadata'
export type { EventMetadataProps } from './EventMetadata'
