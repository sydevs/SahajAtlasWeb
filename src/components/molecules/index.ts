// Molecules: small compositions of atoms, taking their data through props. The
// public import surface: `import { EventCard } from '@/components/molecules'`.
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

// SummaryList — labelled lines with an action at each end: a listing read back before it is
// sent, or a correction's changes as Was and Now.
export { SummaryList } from './SummaryList'
export type { SummaryListProps, SummaryListRow } from './SummaryList'

// InputField — the label, input, and help-or-error shell every form shares; it wires the input
// inside it by context.
export { InputField } from './InputField'
export type { InputFieldProps } from './InputField'

// LanguagePicker — the languages as a checkbox list with counts, searchable when long; the
// language filter and the add-a-class form's languages field draw it.
export { LanguagePicker } from './LanguagePicker'
export type { LanguagePickerProps } from './LanguagePicker'

// EventFacts — the class page's calendar and location block. `EventWhen` and `EventWhere`, its
// parts, draw one fact each for the list card and the add-a-class read-backs.
export { EventFacts } from './EventFacts'
export type { EventFactsProps } from './EventFacts'

// EventCard — a class at a glance: title, facts and chips. In a list it is the tappable row, and
// the Register and confirmation panels box it at their top.
export { EventCard } from './EventCard'
export type { EventCardProps } from './EventCard'

// The event's triage chips. The list card and the event header share
// this, so the two never drift.
export { EventChips } from './EventChips'
export type { EventChipsProps } from './EventChips'

export { List, ListRow } from './List'

export { ListItem } from './ListItem'
export type { ListItemProps } from './ListItem'

// NOTE: EventActions, ShareContent and AddToCalendar are deliberately NOT re-exported: between
// them they own react-share, which tree-shaking cannot drop since its imports carry side effects.
// Consumers reach them by leaf path, from a lazy chunk; `index.test.ts` pins it (#96). ⚠ Nothing
// else does — the interface loads behind a lazy seam, outside the graphs `pnpm size` budgets.
