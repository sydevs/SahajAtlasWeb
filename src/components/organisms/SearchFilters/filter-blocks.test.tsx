import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

import { FilterQuestion, Highlight } from './filter-blocks'

import { Input } from '@/components/atoms/Input'
import { ToggleGroup } from '@/components/atoms/ToggleGroup'

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }))

const options = [
  { value: 'a', label: 'A' },
  { value: 'b', label: 'B' },
]

const question = (active: boolean, children = <ToggleGroup options={options} type="single" />) =>
  renderToStaticMarkup(
    <FilterQuestion active={active} label="Format" onClear={() => {}}>
      {children}
    </FilterQuestion>,
  )

describe('a filter question', () => {
  it('names the group it holds by its label, and is neither needed nor optional', () => {
    const html = question(true)
    const labelId = html.match(/<label[^>]*id="([^"]+)"[^>]*>Format<\/label>/)?.[1]

    expect(labelId).toBeTruthy()
    expect(html).toContain(`aria-labelledby="${labelId}"`)
    expect(html).not.toContain('<fieldset')
    expect(html).not.toContain('aria-required')
    expect(html).not.toContain('common.chrome.optional')
  })

  it('keeps its Clear in place, hidden, while there is no answer', () => {
    expect(question(false)).toMatch(
      /<button[^>]*\binvisible\b[^>]*>filters\.chrome\.clear_question/,
    )
    expect(question(true)).not.toMatch(/\binvisible\b/)
  })
})

describe('highlight', () => {
  const tinted = (html: string) => html.includes('border-primary-7')

  it('tints the input of an answered question, and of no other', () => {
    expect(tinted(question(true, <Input aria-label="From" />))).toBe(true)
    expect(tinted(question(false, <Input aria-label="From" />))).toBe(false)
  })

  it('lets one part of a question say for itself whether its answer is in use', () => {
    const part = (active: boolean) =>
      question(
        true,
        <Highlight active={active}>
          <Input aria-label="From" />
        </Highlight>,
      )

    expect(tinted(part(true))).toBe(true)
    expect(tinted(part(false))).toBe(false)
  })

  it('tints no input outside a filter', () => {
    expect(tinted(renderToStaticMarkup(<Input aria-label="From" />))).toBe(false)
  })
})
