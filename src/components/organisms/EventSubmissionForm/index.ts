// Reached only through the lazily loaded submit views, so this is NOT in the organisms barrel —
// the same code-split rule as `RegistrationForm`. Import it by folder path.
export { EventSubmissionForm } from './EventSubmissionForm'
export type { EventSubmissionFormProps } from './EventSubmissionForm'
export type { PossibleDuplicate } from './CheckStep'
