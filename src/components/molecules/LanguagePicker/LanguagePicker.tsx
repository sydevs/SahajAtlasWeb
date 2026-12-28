import type { ValueProps } from '@/components/atoms/props'

import { useState } from 'react'
import { Search } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Checkbox } from '@/components/atoms/Checkbox'
import { ChoiceOptionContent } from '@/components/atoms/choice-option'
import { FieldEnd, useFieldGroup } from '@/components/atoms/field-context'
import { Input } from '@/components/atoms/Input'
import { useLocale } from '@/hooks/use-locale'
import { foldAccents } from '@/lib/shape'
import { tv } from '@/styles/tv'

export type LanguagePickerProps = {
  /**
   * The languages offered, in the order shown. A `count` is how many classes use one, and a
   * language with a count of 0 cannot be newly checked.
   */
  languages: { code: string; count?: number }[]
} & Required<Pick<ValueProps<string[]>, 'value' | 'onChange'>> & {
    /** Names the group for a screen reader. */
    'aria-label': string
  }

/** Past this many languages the list gets a search box and keeps what is checked at its top. */
const SEARCHABLE_ABOVE = 10

const picker = tv({
  slots: {
    base: 'flex flex-col gap-1',
    search: 'relative mb-1',
    searchIcon: 'pointer-events-none absolute start-2.5 top-1/2 -translate-y-1/2 text-gray-11',
    row: 'w-full rounded-lg px-2 py-1.5 hover:bg-gray-3',
    rowLabel: 'flex w-full items-baseline gap-3',
  },
})

/**
 * A checkbox list of languages by name, each with an optional count of classes at its end. A long
 * list gets a search box and keeps what is checked at its top, so the visitor's own choices stay
 * in view as they pick. For one of many other choices use `Select`.
 */
export function LanguagePicker({
  languages,
  value,
  onChange,
  'aria-label': ariaLabel,
}: LanguagePickerProps) {
  const { t } = useTranslation()
  const { languageLabel } = useLocale()
  const {
    invalid,
    'aria-describedby': describedBy,
    'aria-labelledby': labelledBy,
  } = useFieldGroup({ 'aria-label': ariaLabel })
  const slots = picker()
  const long = languages.length > SEARCHABLE_ABOVE
  const [query, setQuery] = useState('')
  const ordered = long
    ? [
        ...languages.filter(({ code }) => value.includes(code)),
        ...languages.filter(({ code }) => !value.includes(code)),
      ]
    : languages
  const shown = query
    ? ordered.filter(({ code }) => foldAccents(languageLabel(code)).includes(foldAccents(query)))
    : ordered

  const toggle = (code: string) =>
    onChange(value.includes(code) ? value.filter((v) => v !== code) : [...value, code])

  return (
    <div
      aria-describedby={describedBy}
      aria-label={ariaLabel}
      aria-labelledby={labelledBy}
      className={slots.base()}
      role="group"
    >
      {/* The boxes and the search are the group's parts, not the field's control. */}
      <FieldEnd>
        {long && (
          <div className={slots.search()}>
            <Search aria-hidden className={slots.searchIcon()} size={16} />
            <Input
              aria-label={t('filters.a11y.search_languages')}
              className="w-full ps-8"
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
        )}
        {shown.map(({ code, count }) => (
          <Checkbox
            key={code}
            checked={value.includes(code)}
            className={slots.row()}
            disabled={count === 0 && !value.includes(code)}
            invalid={invalid}
            onChange={() => toggle(code)}
          >
            <span className={slots.rowLabel()}>
              <ChoiceOptionContent
                end
                stacked
                option={{ value: code, label: languageLabel(code), count }}
              />
            </span>
          </Checkbox>
        ))}
      </FieldEnd>
    </div>
  )
}
