import { renderToStaticMarkup } from 'react-dom/server'
import { Sun } from 'lucide-react'
import { describe, expect, it } from 'vitest'

import { FieldContext } from '@/components/atoms/field-context'
import { ToggleGroup, type ToggleGroupProps } from '@/components/atoms/ToggleGroup'

/** The classes of the item whose markup holds `label` (Radix renders no value attribute). */
const classesOf = (html: string, label: string) =>
  (
    html.match(new RegExp(`<button[^>]*class="([^"]*)"[^>]*>(?:(?!</button>).)*${label}`))?.[1] ??
    ''
  )
    .split(' ')
    .filter(Boolean)

const days = (props: Partial<ToggleGroupProps> = {}) =>
  renderToStaticMarkup(
    <ToggleGroup
      {...({
        type: 'single',
        value: 'tu',
        options: [
          { value: 'mo', label: 'Mo', title: 'Monday', disabled: true },
          { value: 'tu', label: 'Tu', hint: '9–12', count: 4, icon: Sun },
        ],
        ...props,
      } as ToggleGroupProps)}
    />,
  )

describe('ToggleGroup', () => {
  it('is a radio group for a single choice, with the chosen item checked', () => {
    const html = days()

    expect(html).toContain('role="radiogroup"')
    expect(html).toMatch(/<button[^>]*role="radio"[^>]*aria-checked="true"[^>]*>.*Tu/)
  })

  it('keeps the dense 32px items by default and takes the field height on request', () => {
    expect(classesOf(days(), 'Mo')).toContain('h-8')
    expect(classesOf(days({ size: 'md' }), 'Mo')).toContain('field-height')
    expect(classesOf(days({ size: 'md' }), 'Mo')).not.toContain('h-8')
  })

  it('fills its row by label width on request, under a touch floor its item count caps', () => {
    const html = days({ joined: true, proportional: true })

    expect(classesOf(html, 'Mo')).toEqual(expect.arrayContaining(['flex-auto', 'min-w-0']))
    // Two items: 47px each, less the border they share, fit a row of 93px.
    expect(html).toContain('--sy-item-min:min(47px, 100% - 46px)')
    expect(days({ joined: true })).not.toContain('--sy-item-min:')
  })

  it('reads the capped floor wherever it writes it, and a flat one where it does not', () => {
    // The variable and the class that reads it are one variant's business: `proportional` alone
    // must not emit a property no rule reads, and `joined` alone must not read one nothing sets.
    const capped = 'pointer-coarse:min-w-[var(--sy-item-min,45px)]'

    expect(classesOf(days({ joined: true, proportional: true }), 'Mo')).toContain(capped)
    expect(classesOf(days({ proportional: true }), 'Mo')).toContain(capped)
    expect(classesOf(days({ joined: true }), 'Mo')).toContain('pointer-coarse:min-w-[45px]')
    expect(classesOf(days({ joined: true }), 'Mo')).not.toContain(capped)
  })

  it('pins the text an item shortens, and leaves its count to the row', () => {
    const html = days({ joined: true, proportional: true })
    const countClasses = html.match(/<span class="([^"]*)">4<\/span>/)?.[1] ?? ''

    // The variant selects `.truncate`, which is where `ChoiceOptionContent` puts an option's
    // label and hint. Its count and its icon frame carry no such class.
    expect(classesOf(html, 'Tu')).toContain('[&amp;&gt;.truncate]:shrink-0')
    expect(html).toContain('<span class="truncate">Tu</span>')
    expect(countClasses).not.toBe('')
    expect(countClasses).not.toContain('truncate')
  })

  it('tints its resting items inside a field whose answer is in use', () => {
    const inField = (highlight: boolean) =>
      renderToStaticMarkup(
        <FieldContext value={{ highlight }}>
          <ToggleGroup
            options={[
              { value: 'mo', label: 'Mo' },
              { value: 'tu', label: 'Tu' },
            ]}
            type="single"
            value="tu"
          />
        </FieldContext>,
      )

    expect(classesOf(inField(true), 'Mo')).toContain('bg-primary-2')
    expect(classesOf(inField(false), 'Mo')).not.toContain('bg-primary-2')
  })

  it('fills on hover only where the item can be pressed and is not the chosen one', () => {
    const inField = renderToStaticMarkup(
      <FieldContext value={{ labelId: 'when', required: false, highlight: true }}>
        <ToggleGroup options={[{ value: 'mo', label: 'Mo', disabled: true }]} type="single" />
      </FieldContext>,
    )

    for (const html of [days(), inField]) {
      const hovers = classesOf(html, 'Mo').filter((name) => name.includes('hover:bg-'))

      expect(hovers.length).toBeGreaterThan(0)
      expect(hovers.every((name) => name.startsWith('data-[state=off]:enabled:'))).toBe(true)
    }
  })

  it('says a single choice is required, and takes its name from a legend', () => {
    const html = days({ 'aria-required': true, 'aria-labelledby': 'day-label' })

    expect(html).toContain('aria-required="true"')
    expect(html).toContain('aria-labelledby="day-label"')
  })

  it('draws each option’s title, disabled state, icon, hint and count', () => {
    const html = days()

    expect(html).toMatch(/<button[^>]*disabled=""[^>]*title="Monday"[^>]*>/)
    expect(html).toContain('9–12</span>')
    expect(html).toContain('>4</span>')
    expect(html).toContain('<svg')
  })

  it('puts the item class on every item', () => {
    expect(classesOf(days({ itemClassName: 'px-0' }), 'Mo')).toContain('px-0')
    expect(classesOf(days({ itemClassName: 'px-0' }), 'Tu')).toContain('px-0')
  })
})
