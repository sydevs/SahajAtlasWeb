import { renderToStaticMarkup } from 'react-dom/server'
import { describe, it, expect, vi } from 'vitest'

import {
  type FieldControlProps,
  FormField,
  fieldErrorId,
  fieldHelpId,
  fieldLabelId,
} from './FormField'

// Every key renders as itself, so the marker's copy is visible by name.
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }))

// Node-only SSR assertions (see `docs/testing.md`). This pins the pair of
// contracts every form atom in the app leans on: the describedby ids, and,
// since issue #102, whether a field error announces itself.

describe('FormField error semantics', () => {
  it('announces the error by default, because a failed submit is otherwise silent', () => {
    const html = renderToStaticMarkup(
      <FormField error="Enter your name" htmlFor="name" label="Name">
        <input id="name" />
      </FormField>,
    )

    expect(html).toContain('role="alert"')
    expect(html).toContain('Enter your name')
  })

  it('drops the live semantics when the caller opts out', () => {
    // This is ReportIssueForm's case. It validates on every keystroke, and
    // gates its submit on validity. So an assertive region would interrupt
    // typing to report a half-typed field, and there is no failed submit
    // for it to announce.
    const html = renderToStaticMarkup(
      <FormField announceError={false} error="Enter a valid email" htmlFor="email" label="Email">
        <input id="email" />
      </FormField>,
    )

    expect(html).not.toContain('role="alert"')
    expect(html).toContain('Enter a valid email')
  })

  it('keeps the error addressable as an aria-describedby target either way', () => {
    // The id is what connects the sentence to the control. It is a separate
    // job from announcing. So opting out of the alert must not cost it.
    for (const announceError of [true, false]) {
      const html = renderToStaticMarkup(
        <FormField announceError={announceError} error="Required" htmlFor="name" label="Name">
          <input id="name" />
        </FormField>,
      )

      expect(html).toContain(`id="${fieldErrorId('name')}"`)
    }
  })

  it('renders no error node at all when there is no error', () => {
    const html = renderToStaticMarkup(
      <FormField help="Optional" htmlFor="email" label="Email">
        <input id="email" />
      </FormField>,
    )

    // Nothing to announce means nothing mounted. That absence is what stops
    // a live region from firing on every re-render of a valid form.
    expect(html).not.toContain('role="alert"')
    expect(html).toContain(`id="${fieldHelpId('email')}"`)
  })

  it('replaces the help text with the error rather than stacking them', () => {
    const html = renderToStaticMarkup(
      <FormField error="Required" help="Optional" htmlFor="email" label="Email">
        <input id="email" />
      </FormField>,
    )

    expect(html).toContain('Required')
    expect(html).not.toContain('Optional')
  })
})

describe('the control wiring a field hands its control', () => {
  it('passes the id, the describedby ids, the required flag and the error state', () => {
    const html = renderToStaticMarkup(
      <FormField error="Enter a date" help="Any day" htmlFor="date" label="Date">
        {({ isInvalid, ...control }) => <input aria-invalid={isInvalid} {...control} />}
      </FormField>,
    )

    expect(html).toContain('id="date"')
    // The error replaces the help, so only the error is pointed at.
    expect(html).toContain('aria-describedby="date-error"')
    expect(html).toContain('aria-required="true"')
    expect(html).toContain('aria-invalid="true"')
  })

  it('points at the help while there is no error, and says the field is valid', () => {
    let wired: FieldControlProps | undefined

    renderToStaticMarkup(
      <FormField optional help="Any day" htmlFor="date" label="Date">
        {(control) => {
          wired = control

          return <input id="date" />
        }}
      </FormField>,
    )

    expect(wired).toEqual({
      id: 'date',
      'aria-labelledby': undefined,
      'aria-describedby': 'date-help',
      'aria-required': undefined,
      isInvalid: false,
    })
  })
})

describe('a field for a group of controls', () => {
  it('is a fieldset named by its legend, which its control points back at', () => {
    let wired: FieldControlProps | undefined
    const html = renderToStaticMarkup(
      <FormField as="fieldset" error="Choose a day" label="On which day?" name="day">
        {(control) => {
          wired = control

          return <div role="radiogroup" />
        }}
      </FormField>,
    )

    expect(html).toMatch(/^<fieldset/)
    expect(html).toContain(`<legend class="mb-1 text-sm font-medium" id="${fieldLabelId('day')}">`)
    expect(html).not.toContain('<label')
    // The error is keyed by the group's name, as a control's is by its id.
    expect(html).toContain(`id="${fieldErrorId('day')}"`)
    expect(wired).toMatchObject({
      id: undefined,
      'aria-labelledby': 'day-label',
      'aria-describedby': 'day-error',
      isInvalid: true,
    })
  })
})

describe('a field around a control that labels itself', () => {
  it('keys its help and error by `name`, and hands the control no id', () => {
    let wired: FieldControlProps | undefined

    const html = renderToStaticMarkup(
      <FormField error="Tick to continue" label="Consent" name="consent">
        {(control) => {
          wired = control

          return <button type="button" />
        }}
      </FormField>,
    )

    expect(html).toContain(`id="${fieldErrorId('consent')}"`)
    // Its own label sits beside the box, so the field adds no second one.
    expect(html).not.toContain('<label')
    expect(wired).toMatchObject({ id: undefined, 'aria-describedby': 'consent-error' })
  })
})

describe('the optional Clear', () => {
  const field = (clear?: { active: boolean }) =>
    renderToStaticMarkup(
      <FormField
        as="fieldset"
        clear={clear && { label: 'Clear', active: clear.active, onClear: () => {} }}
        label="Day"
        name="days"
      >
        <span />
      </FormField>,
    )

  it('is absent unless asked for', () => {
    expect(field()).not.toContain('<button')
  })

  it('sits outside the legend, so the group keeps the question as its name', () => {
    const html = field({ active: true })

    expect(html).toMatch(/<legend[^>]*>Day<\/legend>/)
    expect(html).toMatch(/<button[^>]*>Clear<\/button>/)
  })

  it('keeps its place while the field is empty, hidden rather than unmounted', () => {
    expect(field({ active: false })).toMatch(/<button[^>]*\binvisible\b[^>]*>Clear<\/button>/)
    expect(field({ active: true })).not.toMatch(/\binvisible\b/)
  })
})

describe('needed or optional: every field is needed unless it says otherwise', () => {
  const wiring = (props: { optional?: boolean } | { filter: true }) => {
    let wired: FieldControlProps | undefined
    const html = renderToStaticMarkup(
      <FormField {...props} htmlFor="question" label="Your question">
        {(control) => {
          wired = control

          return <textarea {...control} />
        }}
      </FormField>,
    )

    return { html, wired }
  }

  it('marks a needed field nowhere on screen, and requires its control', () => {
    const { html, wired } = wiring({})

    expect(html).toMatch(/<label[^>]*for="question"[^>]*>Your question<\/label>/)
    expect(html).not.toContain('*')
    expect(wired?.['aria-required']).toBe(true)
  })

  it('leaves an optional field unrequired', () => {
    expect(wiring({ optional: true }).wired?.['aria-required']).toBeUndefined()
  })

  it('neither marks nor requires a filter question, which narrows a search', () => {
    const { html, wired } = wiring({ filter: true })

    expect(html).not.toContain('common.chrome.optional')
    expect(wired?.['aria-required']).toBeUndefined()
  })

  it('puts the translated word in brackets inside the label, after its text', () => {
    const html = renderToStaticMarkup(
      <FormField optional htmlFor="question" label="Your question">
        <textarea id="question" />
      </FormField>,
    )

    expect(html).toMatch(
      /<label[^>]*for="question"[^>]*>Your question<span[^>]*> \(common\.chrome\.optional\)<\/span><\/label>/,
    )
  })
})

describe('FormField warnings', () => {
  const field = (props: { error?: string; warning?: string }) =>
    renderToStaticMarkup(
      <FormField help="Help" htmlFor="room" label="Room" {...props}>
        {(control) => <input {...control} />}
      </FormField>,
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
