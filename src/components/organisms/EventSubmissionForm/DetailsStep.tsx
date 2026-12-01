import type { TextIssue } from '@/lib/event-submission'
import type { TranslationKey } from '@/types/i18next'

import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import {
  type StepProps,
  CONTACT_MAX,
  GroupHeading,
  StepHeading,
  TITLE_MAX,
  useAutoTitle,
} from './fields'

import { Dropdown } from '@/components/atoms/Dropdown'
import { Input } from '@/components/atoms/Input'
import { FieldTrigger } from '@/components/atoms/Select'
import { Textarea } from '@/components/atoms/Textarea'
import { CheckboxGroup } from '@/components/molecules/CheckboxGroup'
import { FormField } from '@/components/molecules/FormField'
import { USER_SUBMISSION_VALUE_MAX, userSubmissionValueMax } from '@/config/api/mutate'
import { useLanguageOptions } from '@/hooks/use-language-options'
import { useLocale } from '@/hooks/use-locale'
import { textIssues } from '@/lib/event-submission'

const ISSUE_WORDS = {
  link: 'submit.details.issue_link',
  time: 'submit.details.issue_time',
  free: 'submit.details.issue_free',
} as const satisfies Record<TextIssue, TranslationKey>

/**
 * Details: the class's name, its languages, its website, who to contact and what to expect. Only
 * the language is needed. A time, a link or "free" in the name brings a hint that never blocks:
 * a class called "Free Spirit Hall" must still be sendable.
 */
export function DetailsStep({
  draft,
  errors = {},
  languageOptions,
  correction,
  onChange,
}: StepProps & {
  /** Languages the classes nearby are held in, offered beside the ones already chosen. */
  languageOptions: string[]
  /** A correction's blank name keeps the published one, rather than taking the auto-title. */
  correction: boolean
}) {
  const { t } = useTranslation()
  const { languageLabel } = useLocale()
  const autoTitle = useAutoTitle(draft)
  const codes = useMemo(
    () => [...new Set([...draft.languages, ...languageOptions])],
    [draft.languages, languageOptions],
  )
  const options = useLanguageOptions(codes)
  const issues = textIssues(draft.title)
  const titleHelp = issues.length
    ? t('submit.details.name_warning', {
        parts: issues.map((issue) => t(ISSUE_WORDS[issue])).join(', '),
      })
    : correction
      ? t('submit.details.title_keep')
      : !draft.title.trim() && autoTitle
        ? t('submit.details.title_blank', { name: autoTitle })
        : t('submit.details.title_guidance')

  return (
    <div className="flex flex-col gap-5">
      <StepHeading intro={t('submit.details.intro')} title={t('submit.details.title')} />

      <FormField
        optional
        help={<span aria-live="polite">{titleHelp}</span>}
        htmlFor="submit-title"
        label={t('submit.details.name_label')}
      >
        {(control) => (
          <Input
            {...control}
            maxLength={TITLE_MAX}
            value={draft.title}
            onChange={(event) => onChange({ title: event.target.value })}
          />
        )}
      </FormField>

      <FormField
        required
        as="fieldset"
        error={errors.languages && t('submit.errors.languages')}
        help={t('submit.details.languages_help')}
        label={t('submit.details.languages_label')}
        name="submit-languages"
      >
        <Dropdown
          fullWidth
          aria-label={t('submit.details.languages_label')}
          role="dialog"
          trigger={<FieldTrigger>{draft.languages.map(languageLabel).join(', ')}</FieldTrigger>}
        >
          <div className="max-h-56 overflow-y-auto p-1">
            <CheckboxGroup
              aria-label={t('submit.details.languages_label')}
              options={options}
              searchLabel={t('filters.a11y.search_languages')}
              value={draft.languages}
              onChange={(languages) => onChange({ languages })}
            />
          </div>
        </Dropdown>
      </FormField>

      <FormField
        optional
        error={errors.website && t('submit.errors.online_url')}
        htmlFor="submit-website"
        label={t('submit.details.website_label')}
      >
        {(control) => (
          <Input
            {...control}
            inputMode="url"
            maxLength={USER_SUBMISSION_VALUE_MAX}
            placeholder="https://"
            type="url"
            value={draft.website}
            onChange={(event) => onChange({ website: event.target.value })}
          />
        )}
      </FormField>

      <section className="flex flex-col gap-3">
        <GroupHeading help={t('submit.details.contact_help')} title={t('submit.contact.title')} />
        <FormField optional htmlFor="submit-contact-name" label={t('submit.contact.name_label')}>
          {(control) => (
            <Input
              {...control}
              autoComplete="name"
              maxLength={CONTACT_MAX}
              value={draft.contactName}
              onChange={(event) => onChange({ contactName: event.target.value })}
            />
          )}
        </FormField>
        <FormField optional htmlFor="submit-contact-phone" label={t('submit.contact.phone_label')}>
          {(control) => (
            <Input
              {...control}
              autoComplete="tel"
              inputMode="tel"
              maxLength={CONTACT_MAX}
              type="tel"
              value={draft.contactPhone}
              onChange={(event) => onChange({ contactPhone: event.target.value })}
            />
          )}
        </FormField>
      </section>

      <FormField optional htmlFor="submit-description" label={t('submit.about.description_label')}>
        {(control) => (
          <Textarea
            {...control}
            maxLength={userSubmissionValueMax('message')}
            placeholder={t('submit.about.description_placeholder')}
            rows={4}
            value={draft.description}
            onChange={(event) => onChange({ description: event.target.value })}
          />
        )}
      </FormField>
    </div>
  )
}
