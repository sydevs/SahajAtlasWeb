import type { ListingChecks } from '@/lib/listing-checks'

import { useEffect, useMemo, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { type StepProps, CONTACT_MAX, GroupHeading, TITLE_MAX } from './fields'
import { useTextChecks } from './use-checks'

import { Checkbox } from '@/components/atoms/Checkbox'
import { reveal } from '@/components/atoms/Drawer/reveal'
import { Dropdown } from '@/components/atoms/Dropdown'
import { Input } from '@/components/atoms/Input'
import { FieldTrigger } from '@/components/atoms/Select'
import { Textarea } from '@/components/atoms/Textarea'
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
  checks,
  onChange,
}: StepProps & {
  /** Languages the classes nearby are held in, offered beside the ones already chosen. */
  languageOptions: string[]
  /** A correction can rename the class, and a blank name keeps the published one. */
  correction: boolean
  /** The flow's checks, or null while they load. */
  checks: ListingChecks | null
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

  const titleChecks = useTextChecks(checks, 'title', draft)
  const descriptionChecks = useTextChecks(checks, 'description', draft)
  const contactNameChecks = useTextChecks(checks, 'contactName', draft)

  return (
    <div className="flex flex-col gap-5">
      <p className="text-sm text-gray-11">{t('submit.details.intro')}</p>

      <FormField
        optional
        htmlFor="submit-description"
        {...descriptionChecks}
        label={t('submit.about.description_label')}
      >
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

      {correction && (
        <FormField
          optional
          {...titleChecks}
          help={t('submit.details.title_keep')}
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
      )}

      <FormField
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
        </Dropdown>
      </FormField>

      <FormField
        optional
        error={
          (errors.website && t('submit.errors.website')) ||
          (errors.joinLink && t('submit.errors.join_link'))
        }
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

      <section ref={contact} className="flex flex-col gap-3">
        <GroupHeading help={t('submit.details.contact_help')} title={t('submit.contact.title')} />
        <Checkbox
          checked={draft.showContact}
          onCheckedChange={(checked) => {
            revealContact.current = checked === true
            onChange({ showContact: checked === true })
          }}
        >
          {t('submit.contact.toggle')}
        </Checkbox>
        {draft.showContact && (
          <>
            <FormField
              {...contactNameChecks}
              error={
                errors.contactName && !draft.contactName.trim()
                  ? t('submit.errors.contact_name')
                  : contactNameChecks.error
              }
              htmlFor="submit-contact-name"
              label={t('submit.contact.name_label')}
            >
              {(control) => (
                <Input
                  {...control}
                  maxLength={CONTACT_MAX}
                  value={draft.contactName}
                  onChange={(event) => onChange({ contactName: event.target.value })}
                />
              )}
            </FormField>
            <FormField
              error={errors.contactPhone && t('submit.errors.contact_phone')}
              htmlFor="submit-contact-phone"
              label={t('submit.contact.phone_label')}
            >
              {(control) => (
                <Input
                  {...control}
                  inputMode="tel"
                  maxLength={CONTACT_MAX}
                  type="tel"
                  value={draft.contactPhone}
                  onChange={(event) => onChange({ contactPhone: event.target.value })}
                />
              )}
            </FormField>
            <FormField
              optional
              error={errors.contactEmail && t('common.form_errors.email')}
              help={correction ? t('submit.contact.email_keep') : undefined}
              htmlFor="submit-contact-email"
              label={t('submit.contact.email_label')}
            >
              {(control) => (
                <Input
                  {...control}
                  inputMode="email"
                  maxLength={CONTACT_MAX}
                  type="email"
                  value={draft.contactEmail}
                  onChange={(event) => onChange({ contactEmail: event.target.value })}
                />
              )}
            </FormField>
          </>
        )}
      </section>
    </div>
  )
}
