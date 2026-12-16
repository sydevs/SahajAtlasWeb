import { renderToStaticMarkup } from 'react-dom/server'
import { describe, it, expect, vi } from 'vitest'

import { FallbackActions } from './FallbackActions'
import { OnwardLink } from './FallbackPanel'
import { ERROR_POLICY, visibleActions } from './policy'

// Mocks the i18n boundary, so the SSR markup asserts on real copy — the Ruby-style %{country}
// interpolation included — without booting i18next (`docs/testing.md`). `initReactI18next` must be
// stubbed alongside `useTranslation`: these components reach the recovery-offer hook's module
// graph, which pulls in `@/config/api`, then `@/config/i18n`, which calls `.use()` at import time.
vi.mock('react-i18next', () => ({
  initReactI18next: { type: '3rdParty', init: () => {} },
  useTranslation: () => ({
    t: (key: string, opts?: { country?: string; region?: string }) =>
      ({
        'search.country_site.cta': `Visit the ${opts?.country} website`,
        'errors.page.see_region': `See classes in ${opts?.region}`,
        'errors.page.retry': 'Try again',
        'errors.report.title': 'Report an issue',
      })[key] ?? key,
    i18n: { resolvedLanguage: 'en', on: () => {}, off: () => {} },
  }),
}))

// `OnwardLink` is where every recovery rung renders, and the country site is the one destination
// outside the widget, so it must stay a safe new-tab link. Nothing here needs a Router, because
// this rung is EXTERNAL and the `Link` atom renders a plain <a> for it; an in-widget rung takes
// the react-router branch, which the browser lane covers rather than this spec.
describe('OnwardLink — the country-site rung', () => {
  const html = renderToStaticMarkup(
    <OnwardLink
      offer={{
        kind: 'country-site',
        path: 'https://sahajayoga.is/',
        name: 'Iceland',
        countryCode: 'IS',
      }}
    />,
  )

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

describe('FallbackActions', () => {
  it('renders the retry and report buttons at different weights', () => {
    // They sit in the same wrappable row. So the one likelier to help has
    // to look different from the one of last resort. A regression here is
    // invisible in a diff.
    const row = renderToStaticMarkup(
      <FallbackActions
        actions={visibleActions(ERROR_POLICY.unknown, { canRetry: true })}
        reportContext="boom"
        resetErrorBoundary={() => {}}
      />,
    )

    expect(row).toContain('Try again')
    expect(row).toContain('Report an issue')
    expect(row).toContain('bg-primary-3')
    expect(row).toContain('bg-gray-3')
  })

  it('offers no way to report when the atlas names no form', () => {
    // The CMS hides the report path when the field is empty, and a `contact` row naming no form
    // is refused outright — so the button would lead to a send that cannot succeed.
    const row = renderToStaticMarkup(
      <FallbackActions
        actions={visibleActions(ERROR_POLICY.unknown, { canRetry: true, canReport: false })}
        reportContext="boom"
        resetErrorBoundary={() => {}}
      />,
    )

    expect(row).toContain('Try again')
    expect(row).not.toContain('Report an issue')
  })

  it('renders nothing at all when the row would be empty', () => {
    // `not-found` and the empty rows put their only control inside the
    // banner. So an always-rendered row would leave a stray flex gap under
    // the sentence, visible as an off-centre panel, since the column
    // centres on its own height.
    const row = renderToStaticMarkup(
      <FallbackActions
        actions={visibleActions(ERROR_POLICY['not-found'], { canRetry: false })}
        reportContext="unused"
      />,
    )

    expect(row).toBe('')
  })
})
