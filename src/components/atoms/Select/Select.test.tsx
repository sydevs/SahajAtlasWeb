import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import { FieldTrigger, Select, fieldChrome } from './Select'

import { FieldContext } from '@/components/atoms/field-context'

const classes = (props: Parameters<typeof fieldChrome>[0]) => fieldChrome(props).split(' ')

// `field-height` is our own utility, so only its registration in `@/styles/tv` lets a height
// replace it; otherwise the two ship side by side and stylesheet order picks the winner.
describe('the field height', () => {
  it('sizes every single-line field', () => {
    expect(classes({})).toContain('field-height')
    expect(classes({ trigger: true })).toContain('field-height')
  })

  it('gives way to a textarea, which grows with its content', () => {
    expect(classes({ multiline: true })).toContain('h-auto')
    expect(classes({ multiline: true })).not.toContain('field-height')
  })
})

// A closed Radix Select renders its trigger and nothing else, so the trigger's own markup is
// readable here — the listbox is a portal, and `docs/testing.md` holds why that is jsdom's job.
const fieldTrigger = renderToStaticMarkup(
  <FieldContext value={{ highlight: true }}>
    <FieldTrigger>Any language</FieldTrigger>
  </FieldContext>,
)
const selectTrigger = renderToStaticMarkup(
  <Select options={[{ value: 'a', label: 'A' }]} placeholder="Any language" />,
)

const chevronIn = (markup: string) => markup.match(/<svg[^>]*lucide-chevron-down[^>]*>/)?.[0]

describe('a field trigger', () => {
  it('ellipsises a long value rather than pushing the chevron out', () => {
    // `min-w-0` is what this asserts: a flex item's `min-width: auto` refuses to shrink below its
    // text, so `truncate` on its own leaves a long label pushing the chevron out of the trigger.
    expect(fieldTrigger).toContain('<span class="min-w-0 truncate">')
    expect(selectTrigger).toContain('<span class="min-w-0 truncate">')
  })

  it('renders the same inside as a Select trigger, which is why the part exists', () => {
    // Loudly, rather than by vacuum, if either render stops carrying a chevron at all.
    expect(chevronIn(fieldTrigger)).toBeTruthy()
    expect(chevronIn(selectTrigger)).toEqual(chevronIn(fieldTrigger))
  })

  it('takes the field chrome, and tints an active filter', () => {
    expect(fieldTrigger).toContain('field-height')
    expect(fieldTrigger).toContain('inline-flex items-center justify-between gap-2')
    expect(fieldTrigger).toContain('bg-primary-2')
  })
})
