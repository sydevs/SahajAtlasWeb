import type { ListingDraft } from '@/lib/event-submission'
import type { ListingChecks, ListingErrors, TextField } from '@/lib/listing-checks'
import type { ComponentProps, ElementType, ReactNode } from 'react'

import { useTextChecks } from './use-checks'

import { Button } from '@/components/atoms/Button'
import { Input } from '@/components/atoms/Input'
import { Textarea } from '@/components/atoms/Textarea'
import {
  type FieldControlProps,
  type FormFieldProps,
  FormField,
} from '@/components/molecules/FormField'

/** The Events title's own bound. */
export const TITLE_MAX = 100
/** The contact and room fields' bound on an Event. */
export const CONTACT_MAX = 100

export type StepProps = {
  draft: ListingDraft
  errors?: ListingErrors
  onChange: (patch: Partial<ListingDraft>) => void
}

/**
 * The flow's checks, or null while their chunk loads. A step that asks for free text takes them
 * and hands them to each {@link DraftField}; one that asks for none does not take them at all.
 */
export type ChecksProp = { checks: ListingChecks | null }

/** A step's own heading, with the one line under it that says what the step is for. */
export function StepHeading({ title, intro }: { title: string; intro?: string }) {
  return (
    <div className="flex flex-col gap-1">
      <h3 className="text-lg leading-snug font-semibold">{title}</h3>
      {intro && <p className="text-sm text-gray-11">{intro}</p>}
    </div>
  )
}

/**
 * A heading for a group of fields inside a step. `level` 4 sits under a `StepHeading`; 3 is for a
 * step that opens on its first question and so carries no heading of its own, where a group at 4
 * would be the step's first heading and skip a level (WCAG 1.3.1).
 */
export function GroupHeading({
  title,
  help,
  level = 3,
}: {
  title: string
  help?: string
  level?: 3 | 4
}) {
  const Heading = level === 3 ? 'h3' : 'h4'

  return (
    <div className="flex flex-col gap-0.5">
      <Heading className="text-base font-semibold">{title}</Heading>
      {help && <p className="text-sm text-gray-11">{help}</p>}
    </div>
  )
}

/**
 * A step's part of the listing, read back as the class page will show it, once the fields above
 * hold enough to read back. Polite, so a screen reader hears the line change as the fields do; the
 * region stays mounted while it is empty, so the first line is announced too.
 */
export function ListingPreview({ children }: { children?: ReactNode }) {
  return (
    <div aria-live="polite">
      {children && (
        <div className="flex flex-col gap-2 rounded-lg bg-gray-2 px-3 py-3">{children}</div>
      )}
    </div>
  )
}

/**
 * A quiet action at the end of a row — Edit, Add, Undo, Remove, Change. Its accessible name is the
 * word it shows, then what it acts on ("Edit: Where"), so a speech-input visitor can say the word
 * they see (WCAG 2.5.3) and a screen reader hears which row it belongs to.
 */
export function RowAction({
  word,
  name,
  className,
  onClick,
}: {
  word: string
  name: string
  className?: string
  onClick: () => void
}) {
  return (
    <Button
      aria-label={`${word}: ${name}`}
      className={className}
      color="primary"
      size="sm"
      variant="ghost"
      onClick={onClick}
    >
      {word}
    </Button>
  )
}

/** The draft's plain-string fields: the ones a single text control owns end to end. */
type DraftTextField = {
  [K in keyof ListingDraft]: string extends ListingDraft[K] ? K : never
}[keyof ListingDraft]

/**
 * Which field, and whether the checks reach it: passing `checks` narrows the field to one they
 * cover, so no other field can be scanned by the rules for a title or a room.
 */
type DraftFieldTarget =
  { field: DraftTextField; checks?: never } | { field: TextField; checks: ListingChecks | null }

type DraftControl =
  | { input?: ControlAttributes<typeof Input>; textarea?: never }
  | { textarea: ControlAttributes<typeof Textarea>; input?: never }

/** A control's own attributes: everything but the wiring the field hands it and the value it holds. */
type ControlAttributes<C extends ElementType> = Omit<
  ComponentProps<C>,
  keyof FieldControlProps | 'value' | 'onChange'
>

/**
 * One draft field, label to control: the shell, the control's id, what belongs elsewhere
 * (`useTextChecks`), and the write back into the draft. Every text field in the flow goes through
 * it, so the id convention and the check's place in the shell are each defined once.
 *
 * The id is `submit-` plus the field in kebab case, which is what the flow's specs and SahajCloud
 * both key on. An `error` passed in takes the check's place, so a needed field left empty reads as
 * that rather than as a misplaced detail.
 */
export function DraftField({
  checks,
  draft,
  field,
  input,
  textarea,
  error,
  onChange,
  onSet,
  ...shell
}: Omit<FormFieldProps, 'as' | 'children' | 'filter' | 'htmlFor' | 'name'> &
  DraftFieldTarget &
  DraftControl & {
    draft: ListingDraft
    onChange: (patch: Partial<ListingDraft>) => void
    /** Writes more than the field — TimeStep's start time, which moves the end with it. */
    onSet?: (value: string) => void
  }) {
  const htmlFor = `submit-${field.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}`
  // Only a covered field is given `checks`, and with none the field never reaches the rules.
  const checked = useTextChecks(checks ?? null, field as TextField, draft)
  const write = onSet ?? ((value: string) => onChange({ [field]: value }))

  return (
    <FormField
      {...shell}
      error={error || checked.error}
      htmlFor={htmlFor}
      warning={shell.warning ?? checked.warning}
    >
      {(control) =>
        textarea ? (
          <Textarea
            {...control}
            {...textarea}
            value={draft[field]}
            onChange={(event) => write(event.target.value)}
          />
        ) : (
          <Input
            {...control}
            {...input}
            value={draft[field]}
            onChange={(event) => write(event.target.value)}
          />
        )
      }
    </FormField>
  )
}
