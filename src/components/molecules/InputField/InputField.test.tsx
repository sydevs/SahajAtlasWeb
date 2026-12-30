import { renderToStaticMarkup } from 'react-dom/server'
import { describe, it, expect, vi } from 'vitest'

import { InputField } from './InputField'

import { Checkbox } from '@/components/atoms/Checkbox'
import { Input } from '@/components/atoms/Input'
import { RadioGroup } from '@/components/atoms/RadioGroup'
import { Textarea } from '@/components/atoms/Textarea'
import { ToggleGroup } from '@/components/atoms/ToggleGroup'
import { LanguagePicker } from '@/components/molecules/LanguagePicker'

// Every key renders as itself, so the marker's copy is visible by name.
vi.mock('react-i18next', () => {
  const i18n = { on() {}, store: { on() {} } }

  return { useTranslation: () => ({ t: (key: string) => key, i18n }) }
})

// Node-only SSR assertions (see `docs/testing.md`). This pins the contracts every form atom leans
// on: the wiring a field hands the input inside it, and, since issue #102, whether a field error
// announces itself.

describe('InputField error semantics', () => {
  it('announces the error by default, because a failed submit is otherwise silent', () => {
    const html = renderToStaticMarkup(
      <InputField error="Enter your name" label="Name" name="name">
        <Input />
      </InputField>,
    )

    expect(html).toContain('role="alert"')
    expect(html).toContain('Enter your name')
  })

  it('drops the live semantics when the caller opts out', () => {
    // This is ReportIssueForm's case. It validates on every keystroke, and gates its submit on
    // validity, so an assertive region would interrupt typing to report a half-typed field.
    const html = renderToStaticMarkup(
      <InputField silent error="Enter a valid email" label="Email" name="email">
        <Input />
      </InputField>,
    )

    expect(html).not.toContain('role="alert"')
    expect(html).toContain('Enter a valid email')
  })

  it('keeps the error addressable as an aria-describedby target either way', () => {
    // The id is what connects the sentence to the control. It is a separate job from announcing,
    // so opting out of the alert must not cost it.
    for (const silent of [false, true]) {
      const html = renderToStaticMarkup(
        <InputField error="Required" label="Name" name="name" silent={silent}>
          <Input />
        </InputField>,
      )

      expect(html).toContain('id="name-error"')
      expect(html).toContain('aria-describedby="name-error"')
    }
  })

  it('renders no error node at all when there is no error', () => {
    const html = renderToStaticMarkup(
      <InputField help="Optional" label="Email" name="email">
        <Input />
      </InputField>,
    )

    // Nothing to announce means nothing mounted. That absence is what stops a live region from
    // firing on every re-render of a valid form.
    expect(html).not.toContain('role="alert"')
    expect(html).toContain('id="email-help"')
  })

  it('replaces the help text with the error rather than stacking them', () => {
    const html = renderToStaticMarkup(
      <InputField error="Required" help="Optional" label="Email" name="email">
        <Input />
      </InputField>,
    )

    expect(html).toContain('Required')
    expect(html).not.toContain('Optional')
  })
})

describe('the wiring an input takes from its field', () => {
  it('gets the label’s id, the describedby ids, the required flag and the error state', () => {
    const html = renderToStaticMarkup(
      <InputField required error="Enter a date" help="Any day" label="Date" name="date">
        <Input />
      </InputField>,
    )

    expect(html).toMatch(/<label[^>]*for="date"[^>]*id="date-label"/)
    expect(html).toMatch(/<input[^>]*\bid="date"/)
    // The error replaces the help, so only the error is pointed at.
    expect(html).toContain('aria-describedby="date-error"')
    expect(html).toContain('aria-required="true"')
    expect(html).toContain('aria-invalid="true"')
  })

  it('points at the help while there is no error, and says the field is valid', () => {
    const html = renderToStaticMarkup(
      <InputField help="Any day" label="Date" name="date">
        <Textarea />
      </InputField>,
    )

    expect(html).toContain('aria-describedby="date-help"')
    expect(html).not.toContain('aria-invalid')
    expect(html).not.toContain('aria-required')
  })

  it('points at the warning beside an error, the error second', () => {
    const html = renderToStaticMarkup(
      <InputField error="Put it elsewhere" label="Room" name="room" warning="Check the day">
        <Input />
      </InputField>,
    )

    expect(html).toContain('aria-describedby="room-help room-error"')
  })

  it('lets a prop on the input win over the field', () => {
    const html = renderToStaticMarkup(
      <InputField error="Bad" label="Date" name="date">
        <Input aria-describedby="mine" id="own" invalid={false} />
      </InputField>,
    )

    expect(html).toContain('id="own"')
    expect(html).toContain('aria-describedby="mine"')
    expect(html).not.toContain('aria-invalid')
  })

  it('leaves an input outside any field as it was', () => {
    const html = renderToStaticMarkup(<Input aria-label="Name" />)

    expect(html).not.toMatch(/\b(id|aria-describedby|aria-required|aria-invalid)=/)
  })

  it('makes its own ids when it has no name, and still joins the label to the input', () => {
    const html = renderToStaticMarkup(
      <InputField label="Date">
        <Input />
      </InputField>,
    )
    const labelFor = html.match(/<label[^>]* for="([^"]+)"/)?.[1]

    expect(labelFor).toBeTruthy()
    expect(html).toContain(`id="${labelFor}"`)
  })
})

describe('a group inside a field', () => {
  const options = [
    { value: 'a', label: 'A' },
    { value: 'b', label: 'B' },
  ]

  it('is named by the field’s label and sits in no fieldset', () => {
    const html = renderToStaticMarkup(
      <InputField error="Choose a day" label="On which day?" name="day">
        <RadioGroup options={options} />
      </InputField>,
    )

    expect(html).not.toContain('<fieldset')
    expect(html).not.toContain('<legend')
    expect(html).toContain('id="day-label"')
    expect(html).toMatch(/<div[^>]*aria-labelledby="day-label"[^>]*role="radiogroup"/)
    expect(html).toContain('aria-describedby="day-error"')
    // Nothing in the group is the label's control.
    expect(html).not.toMatch(/<div[^>]*\bid="day"/)
  })

  it('keeps a name of its own, which names it instead of the label', () => {
    const html = renderToStaticMarkup(
      <InputField label="Days" name="days">
        <ToggleGroup aria-label="Weekdays" options={options} type="multiple" />
      </InputField>,
    )

    expect(html).toContain('aria-label="Weekdays"')
    expect(html).not.toContain('aria-labelledby')
  })

  it('wires a list of checkboxes as a group and leaves its boxes to the group', () => {
    const html = renderToStaticMarkup(
      <InputField error="Pick one" label="Languages" name="languages">
        <LanguagePicker
          aria-label="Languages"
          languages={[{ code: 'en' }, { code: 'fr' }]}
          value={[]}
          onChange={() => {}}
        />
      </InputField>,
    )

    expect(html.match(/aria-describedby="languages-error"/g)).toHaveLength(1)
    expect(html).not.toMatch(/<button[^>]*\bid="languages"/)
    expect(html).not.toContain('aria-required')
  })
})

describe('a field around a control that draws its own label', () => {
  it('shows no label of its own, and keys the help and error by name', () => {
    const html = renderToStaticMarkup(
      <InputField error="Tick to continue" name="consent">
        <Checkbox>I agree</Checkbox>
      </InputField>,
    )

    expect(html).not.toContain('id="consent-label"')
    expect(html).toContain('id="consent-error"')
    expect(html).toMatch(/<button[^>]*\bid="consent"/)
    expect(html).toContain('aria-describedby="consent-error"')
  })
})

describe('needed or optional: every field is optional unless it says it is needed', () => {
  it('marks a `required` field nowhere on screen, and requires its control', () => {
    const html = renderToStaticMarkup(
      <InputField required label="Your question" name="question">
        <Textarea />
      </InputField>,
    )

    expect(html).toMatch(/<label[^>]*for="question"[^>]*>Your question<\/label>/)
    expect(html).not.toContain('*')
    expect(html).toContain('aria-required="true"')
  })

  it('puts the translated word in brackets inside the label of a field not `required`, and leaves the control unrequired', () => {
    const html = renderToStaticMarkup(
      <InputField label="Your question" name="question">
        <Textarea />
      </InputField>,
    )

    expect(html).toMatch(
      /<label[^>]*for="question"[^>]*>Your question<span[^>]*> \(common\.chrome\.optional\)<\/span><\/label>/,
    )
    expect(html).not.toContain('aria-required')
  })
})

describe('InputField warnings', () => {
  const field = (props: { error?: string; warning?: string }) =>
    renderToStaticMarkup(
      <InputField help="Help" label="Room" name="room" {...props}>
        <Input />
      </InputField>,
    )

  it('takes the help’s place in the contrast colour, never the error’s', () => {
    const html = field({ warning: 'Check the day' })

    expect(html).toContain('Check the day')
    expect(html).not.toContain('>Help<')
    expect(html).toContain('text-contrast-11')
    expect(html).not.toContain('text-danger-11')
  })

  it('stands beside an error, the error first, and both describe the control', () => {
    const html = field({ error: 'Put the time in the Time step.', warning: 'Check the day' })

    expect(html.indexOf('Put the time')).toBeLessThan(html.indexOf('Check the day'))
    expect(html).toContain('aria-describedby="room-help room-error"')
  })
})
