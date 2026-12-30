import type { ChoiceOption } from '@/components/atoms/props'

import { Check } from 'lucide-react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import { ChoiceOptionContent } from './choice-option'
import { RadioGroup } from './RadioGroup'
import { ToggleGroup } from './ToggleGroup'

// Node-only SSR assertions (see `docs/testing.md`). `Select` draws the same part inside a
// portal, which only a browser renders, so the part itself is checked here.
const full: ChoiceOption = {
  value: 'a',
  label: 'In person',
  hint: 'At a venue',
  icon: Check,
  count: 7,
  title: 'Meet at a venue',
}

describe('ChoiceOptionContent', () => {
  it('draws the icon, label, hint and count, in that order', () => {
    const html = renderToStaticMarkup(<ChoiceOptionContent option={full} />)

    expect(html).toMatch(/data-icon[\s\S]*In person[\s\S]*At a venue[\s\S]*>7</)
  })

  it('draws a bare option as its label alone', () => {
    const html = renderToStaticMarkup(
      <ChoiceOptionContent option={{ value: 'a', label: 'In person' }} />,
    )

    expect(html).not.toContain('data-icon')
    expect(html).not.toContain('text-xs')
  })

  it.each([
    [
      'ToggleGroup',
      <ToggleGroup key="t" aria-label="Where" options={[full]} type="single" value="" />,
    ],
    ['RadioGroup', <RadioGroup key="r" aria-label="Where" options={[full]} value="" />],
  ])('is how %s draws a choice', (_name, element) => {
    const html = renderToStaticMarkup(element)

    expect(html).toContain('data-icon')
    expect(html).toContain('At a venue')
    expect(html).toContain('>7<')
    expect(html).toContain('title="Meet at a venue"')
  })
})
