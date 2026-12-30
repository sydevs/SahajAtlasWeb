import { renderToStaticMarkup } from 'react-dom/server'
import { describe, it, expect, vi } from 'vitest'

import { type FallbackActionsOptions, useFallbackActions } from './FallbackActions'
import { ERROR_POLICY, visibleActions } from './policy'

import { Alert } from '@/components/atoms/Alert'

// Mocks the i18n boundary, so the SSR markup asserts on real copy — the Ruby-style %{country}
// interpolation included — without booting i18next (`docs/testing.md`). `initReactI18next` must be
// stubbed alongside `useTranslation`: these components reach the recovery-offer hook's module
// graph, which pulls in `@/config/api`, then `@/config/i18n`, which calls `.use()` at import time.
vi.mock('react-i18next', () => ({
  initReactI18next: { type: '3rdParty', init: () => {} },
  useTranslation: () => ({
    t: (key: string, opts?: Record<string, string>) =>
      ({
        'search.country_site.cta': `Visit the ${opts?.country} website`,
        'errors.page.see_region': `See classes in ${opts?.region}`,
        'errors.page.retry': 'Try again',
        'errors.page.call_named': `Call ${opts?.name} (${opts?.phone})`,
        'errors.page.call': `Call ${opts?.phone}`,
        'errors.report.title': 'Report an issue',
      })[key] ?? key,
    i18n: { resolvedLanguage: 'en', on: () => {}, off: () => {}, store: { on: () => {} } },
  }),
}))

// The banner as `FallbackShell` draws it, without its own icon so every glyph counted is an action's.
function Banner({ danger, ...options }: FallbackActionsOptions & { danger?: boolean }) {
  return (
    <Alert
      actions={useFallbackActions(options)}
      color={danger ? 'danger' : 'neutral'}
      icon={false}
    />
  )
}

const ONWARD = { ...visibleActions(ERROR_POLICY['not-found'], { resettable: false }), onward: true }

const offered = (offer: FallbackActionsOptions['offer']) =>
  renderToStaticMarkup(<Banner actions={ONWARD} offer={offer} reportContext="" />)

// The country site is the one destination outside the widget, so it must stay a safe new-tab
// link. Nothing here needs a Router, because this rung is EXTERNAL and the `Link` atom renders a
// plain <a> for it; an in-widget rung takes the react-router branch, which the browser lane covers.
describe('useFallbackActions — the country-site rung', () => {
  const html = offered({
    kind: 'country-site',
    path: 'https://sahajayoga.is/',
    name: 'Iceland',
    countryCode: 'IS',
  })

  it('links out to the country site safely in a new tab', () => {
    expect(html).toContain('href="https://sahajayoga.is/"')
    expect(html).toContain('target="_blank"')
    expect(html).toContain('rel="noopener noreferrer"')
  })

  it('names the country in the viewer’s language, not the raw code', () => {
    expect(html).toContain('Visit the Iceland website')
  })

  it('flags the country from the lowercased code', () => {
    // CircleFlag's asset names are lowercase. The app's canonical form is upper.
    expect(html).toContain('/is.svg')
  })
})

describe('useFallbackActions — the caller’s own action', () => {
  it('draws the label as a button, not a link', () => {
    const html = offered({ kind: 'action', label: 'Next class: 5 Jan', onClick: () => {} })

    expect(html).toContain('<button')
    expect(html).toContain('Next class: 5 Jan')
    expect(html).not.toContain('<a ')
  })
})

describe('useFallbackActions — the organiser to call', () => {
  const call = (name?: string) => offered({ kind: 'contact', phone: '+44 20 1234 5678', name })

  it('dials the organiser, with the name and the number in its visible text', () => {
    expect(call('Anna')).toContain('href="tel:')
    expect(call('Anna')).toContain('Call Anna (+44 20 1234 5678)')
  })

  it('still shows the number where no name is known', () => {
    expect(call()).toContain('Call +44 20 1234 5678')
  })
})

describe('useFallbackActions', () => {
  const actions = (kind: keyof typeof ERROR_POLICY, limits: Parameters<typeof visibleActions>[1]) =>
    renderToStaticMarkup(
      <Banner
        actions={visibleActions(ERROR_POLICY[kind], limits)}
        danger={ERROR_POLICY[kind].color === 'danger'}
        reportContext="boom"
        resetErrorBoundary={() => {}}
      />,
    )

  it('offers the retry before the report, each as a link with an icon', () => {
    const row = actions('unknown', { resettable: true })

    expect(row.indexOf('Try again')).toBeLessThan(row.indexOf('Report an issue'))
    expect(row.match(/<svg/g)).toHaveLength(2)
    // On the red banner the links take its own darkest step, not the brand's.
    expect(row).toContain('text-danger-12')
    expect(row).not.toContain('bg-primary-3')
  })

  it('offers no way to report when the atlas names no form', () => {
    // The CMS hides the report path when the field is empty, so the link would lead to a send
    // that cannot succeed.
    const row = actions('unknown', { resettable: true, reportable: false })

    expect(row).toContain('Try again')
    expect(row).not.toContain('Report an issue')
  })

  it('offers nothing at all when there is nothing to offer', () => {
    // A stray empty block would leave a gap under the sentence.
    for (const kind of ['no-nearby', 'not-found'] as const) {
      const row = actions(kind, { resettable: false, reportable: false })

      expect(row).not.toContain('<button')
      expect(row).not.toContain('flex-col')
    }
  })
})
