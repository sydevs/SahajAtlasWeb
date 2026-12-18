import { type KeyboardEvent, type Ref, useId, useState } from 'react'
import { Search, X } from 'lucide-react'
import clsx from 'clsx'

import { type Copy } from './copy'
import { type Centre, type City, type Language, cityById } from './data'
import { type SearchResult } from './search'

import { Button } from '@/components/atoms/Button'
import { Input } from '@/components/atoms/Input'
import { popoverPanel } from '@/components/atoms/Popover/panel'

type Option =
  | { kind: 'city'; key: string; city: City; label: string; detail?: string; count: number }
  | { kind: 'centre'; key: string; centre: Centre; label: string; detail: string }

const optionsOf = (result: SearchResult, language: Language, copy: Copy): Option[] => [
  ...result.cities.map(({ city, alias, count }): Option => ({
    kind: 'city',
    key: city.id,
    city,
    label: city.name[language],
    detail: alias ? copy.alsoCalled(alias) : undefined,
    count,
  })),
  ...result.centres.map(({ centre, byPin }): Option => {
    const city = cityById(centre.cityId).name[language]

    return {
      kind: 'centre',
      key: centre.id,
      centre,
      label: centre.area,
      detail: byPin ? `${copy.pin(centre.pin)} · ${city}` : `${centre.street}, ${city}`,
    }
  }),
]

/**
 * One search box for everything a visitor might type: a city by any of its names, a centre, a
 * street, or a PIN code. What it finds opens under it, cities first, each saying why it matched
 * ("Also called Bangalore", "PIN 560041"). A combobox: the arrows move through the answers, Enter
 * picks one, Escape closes them.
 */
export function SearchBox({
  value,
  onChange,
  result,
  onPickCity,
  onPickCentre,
  onClear,
  copy,
  language,
  defaultOpen = false,
  inputRef,
}: {
  value: string
  onChange: (value: string) => void
  result: SearchResult
  onPickCity: (city: City) => void
  onPickCentre: (centre: Centre) => void
  onClear: () => void
  copy: Copy
  language: Language
  defaultOpen?: boolean
  inputRef?: Ref<HTMLInputElement>
}) {
  const id = useId()
  const [open, setOpen] = useState(defaultOpen)
  const [active, setActive] = useState(0)
  const options = optionsOf(result, language, copy)
  const searching = value.trim().length >= 2
  const shown = open && searching
  const optionId = (index: number) => `${id}-option-${index}`

  const pick = (option: Option) => {
    setOpen(false)
    if (option.kind === 'city') onPickCity(option.city)
    else onPickCentre(option.centre)
  }

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') return setOpen(false)
    if (!options.length) return
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      setOpen(true)
      setActive(
        (index) => (index + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length,
      )
    }
    if (event.key === 'Enter' && shown) {
      event.preventDefault()
      pick(options[active] ?? options[0])
    }
  }

  const group = (kind: Option['kind'], title: string) => {
    const rows = options
      .map((option, index) => ({ option, index }))
      .filter(({ option }) => option.kind === kind)

    if (!rows.length) return null

    return (
      <li role="presentation">
        <p
          aria-hidden
          className="px-3 pt-2 pb-1 text-xs font-semibold tracking-wide text-gray-11 uppercase"
        >
          {title}
        </p>
        <ul aria-label={title} role="group">
          {/* `onMouseDown` runs before the input's blur, which would close the list under the
              pointer. The keys belong to the input, as a combobox's do. */}
          {rows.map(({ option, index }) => (
            // eslint-disable-next-line jsx-a11y/click-events-have-key-events -- the input takes the keys
            <li
              key={option.key}
              aria-selected={index === active}
              className={clsx(
                'flex min-h-12 cursor-pointer items-center gap-3 rounded-lg px-3 py-2',
                index === active && 'bg-gray-3',
              )}
              id={optionId(index)}
              role="option"
              onClick={() => pick(option)}
              onMouseDown={(event) => event.preventDefault()}
              onMouseMove={() => setActive(index)}
            >
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate font-medium">{option.label}</span>
                {option.detail && (
                  <span className="truncate text-sm text-gray-11">{option.detail}</span>
                )}
              </span>
              {option.kind === 'city' && (
                <span className="shrink-0 text-sm text-gray-11 tabular-nums">
                  {copy.centresCount(option.count)}
                </span>
              )}
            </li>
          ))}
        </ul>
      </li>
    )
  }

  return (
    <div className="relative min-w-0 flex-1">
      <Search
        aria-hidden
        className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-gray-11"
        size={20}
      />
      <Input
        ref={inputRef}
        aria-activedescendant={shown && options.length ? optionId(active) : undefined}
        aria-autocomplete="list"
        aria-controls={`${id}-list`}
        aria-expanded={shown}
        aria-label={copy.searchLabel}
        autoComplete="off"
        // `text-ellipsis` ends a placeholder too long for a narrow phone with "…" rather than a
        // cut-off letter; Kannada script also needs the field's full line height, kept here.
        className={clsx('ps-10 text-ellipsis', value ? 'pe-11' : 'pe-3')}
        enterKeyHint="search"
        placeholder={copy.placeholder}
        role="combobox"
        type="search"
        value={value}
        onBlur={() => setOpen(false)}
        onChange={(event) => {
          onChange(event.target.value)
          setActive(0)
          setOpen(true)
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
      />
      {value && (
        <Button
          isIconOnly
          aria-label={copy.close}
          className="absolute end-1 top-1/2 -translate-y-1/2"
          radius="full"
          size="sm"
          variant="ghost"
          onClick={onClear}
        >
          <X aria-hidden size={18} />
        </Button>
      )}
      <ul
        // The widget's own floating-panel skin, so the answers look like its other dropdowns.
        className={popoverPanel({
          surface: 'background',
          className: clsx(
            'absolute inset-x-0 top-full mt-1 max-h-[min(360px,60vh)] overflow-y-auto overscroll-contain p-1',
            !shown && 'hidden',
          ),
        })}
        id={`${id}-list`}
        role="listbox"
      >
        {group('city', copy.cities)}
        {group('centre', copy.centres)}
        {searching && !options.length && (
          <li className="px-3 py-3 text-sm text-gray-11" role="presentation">
            {copy.noMatch(value.trim())}
          </li>
        )}
      </ul>
    </div>
  )
}
