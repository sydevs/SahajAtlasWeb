import { useEffect, useMemo, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import {
  type ChecksProp,
  type StepProps,
  CONTACT_MAX,
  DraftField,
  GroupHeading,
  TITLE_MAX,
} from './fields'

import { reveal } from '@/components/atoms/Drawer/reveal'
import { Popover } from '@/components/atoms/Popover'
import { FieldTrigger } from '@/components/atoms/Select'
import { Switch } from '@/components/atoms/Switch'
import { CheckboxGroup } from '@/components/molecules/CheckboxGroup'
import { FormField } from '@/components/molecules/FormField'
import { USER_SUBMISSION_VALUE_MAX, userSubmissionValueMax } from '@/config/api/mutate'
import { useLanguageOptions } from '@/hooks/use-language-options'
import { useLocale } from '@/hooks/use-locale'
import { usePrefersReducedMotion } from '@/hooks/use-reduced-motion'

/**
 * Details: what to expect, its languages, its website and who to contact. The languages are
 * needed, and a contact shown on the listing needs a name and a phone. A new class is named by
 * SahajCloud from its building and time of day, so only a correction asks for a name. The name and
 * the contact's name are checked for details that belong elsewhere (`@/lib/listing-checks`), and the
 * description only for what it repeats of the listing, which never blocks.
 */
export function DetailsStep({
  draft,
  errors = {},
  languageOptions,
  correction,
  copyOffered = true,
  checks,
  onChange,
}: StepProps &
  ChecksProp & {
    /** Languages the classes nearby are held in, offered beside the ones already chosen. */
    languageOptions: string[]
    /** A correction can rename the class, and a blank name keeps the published one. */
    correction: boolean
    /**
     * Whether the class is held in the sender's language. Where it is not, its name here is the
     * auto-title and its description another language's, so a correction offers neither.
     */
    copyOffered?: boolean
  }) {
  const { t } = useTranslation()
  const { languageLabel } = useLocale()
  const codes = useMemo(
    () => [...new Set([...draft.languages, ...languageOptions])],
    [draft.languages, languageOptions],
  )
  const options = useLanguageOptions(codes)
  const contact = useRef<HTMLElement>(null)
  const revealContact = useRef(false)
  const reduceMotion = usePrefersReducedMotion()

  // Switched on, the contact's fields open below the fold, so the panel scrolls down to them.
  useEffect(() => {
    if (!draft.showContact || !revealContact.current || !contact.current) return
    revealContact.current = false
    reveal(contact.current, { smooth: !reduceMotion, gap: 16 })
  }, [draft.showContact, reduceMotion])

  return (
    <div className="flex flex-col gap-5">
      <p className="text-sm text-gray-11">{t('submit.details.intro')}</p>

      {copyOffered && (
        <DraftField
          optional
          checks={checks}
          draft={draft}
          field="description"
          label={t('submit.about.description_label')}
          textarea={{
            maxLength: userSubmissionValueMax('message'),
            placeholder: t('submit.about.description_placeholder'),
            rows: 4,
          }}
          onChange={onChange}
        />
      )}

      {correction && copyOffered && (
        <DraftField
          optional
          checks={checks}
          draft={draft}
          field="title"
          help={t('submit.details.title_keep')}
          input={{ maxLength: TITLE_MAX }}
          label={t('submit.details.name_label')}
          onChange={onChange}
        />
      )}

      <FormField
        as="fieldset"
        error={errors.languages && t('submit.errors.languages')}
        help={t('submit.details.languages_help')}
        label={t('submit.details.languages_label')}
        name="submit-languages"
      >
        <Popover
          fullWidth
          aria-label={t('submit.details.languages_label')}
          trigger={
            <FieldTrigger isInvalid={Boolean(errors.languages)}>
              {draft.languages.map(languageLabel).join(', ')}
            </FieldTrigger>
          }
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
        </Popover>
      </FormField>

      <DraftField
        optional
        draft={draft}
        error={
          (errors.website && t('submit.errors.website')) ||
          (errors.joinLink && t('submit.errors.join_link'))
        }
        field="website"
        input={{
          inputMode: 'url',
          maxLength: USER_SUBMISSION_VALUE_MAX,
          placeholder: 'https://',
          type: 'url',
        }}
        label={t('submit.details.website_label')}
        onChange={onChange}
      />

      <section ref={contact} className="flex flex-col gap-3">
        <GroupHeading help={t('submit.contact.shown_help')} title={t('submit.contact.title')} />
        <Switch
          checked={draft.showContact}
          onCheckedChange={(checked) => {
            revealContact.current = checked === true
            onChange({ showContact: checked === true })
          }}
        >
          {t('submit.contact.toggle')}
        </Switch>
        {draft.showContact && (
          <>
            <DraftField
              checks={checks}
              draft={draft}
              error={
                errors.contactName && !draft.contactName.trim()
                  ? t('submit.errors.contact_name')
                  : undefined
              }
              field="contactName"
              input={{ maxLength: CONTACT_MAX }}
              label={t('submit.contact.name_label')}
              onChange={onChange}
            />
            <DraftField
              draft={draft}
              error={errors.contactPhone && t('submit.errors.contact_phone')}
              field="contactPhone"
              input={{ inputMode: 'tel', maxLength: CONTACT_MAX, type: 'tel' }}
              label={t('submit.contact.phone_label')}
              onChange={onChange}
            />
            <DraftField
              optional
              draft={draft}
              error={errors.contactEmail && t('common.form_errors.email')}
              field="contactEmail"
              help={correction ? t('submit.contact.email_keep') : undefined}
              input={{ inputMode: 'email', maxLength: CONTACT_MAX, type: 'email' }}
              label={t('common.form.email')}
              onChange={onChange}
            />
          </>
        )}
      </section>
    </div>
  )
}
