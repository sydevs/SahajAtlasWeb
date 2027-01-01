// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'

import { hostHtmlLang } from './i18n-options'

import { WIDGET_SCOPE_CLASS } from '@/lib/scope'

/**
 * This tests `<html lang>` as a language signal, and the one document it must refuse to read.
 *
 * This uses jsdom, because every branch is a question about a real `document.documentElement`: what its `lang` says, and whether it is OUR shell or a host's page.
 */
afterEach(() => {
  document.documentElement.removeAttribute('lang')
  document.documentElement.classList.remove(WIDGET_SCOPE_CLASS)
})

describe('hostHtmlLang', () => {
  it('reads a host page’s declared language', () => {
    document.documentElement.setAttribute('lang', 'nl')

    expect(hostHtmlLang()).toBe('nl')
  })

  it('is absent when the host declares nothing', () => {
    expect(hostHtmlLang()).toBeUndefined()
  })

  it('ignores a blank or whitespace lang rather than resolving it', () => {
    document.documentElement.setAttribute('lang', '   ')

    expect(hostHtmlLang()).toBeUndefined()
  })

  /**
   * Our standalone shell is `<html class="sy-atlas" lang="en">`, a hard-coded placeholder that describes nothing.
   * Read, it would pin every standalone visitor to English, silently undoing the browser's own language.
   * The scope class marks a document as ours. A host's page never carries it on `<html>`.
   */
  it('refuses to read our OWN shell, which declares a placeholder', () => {
    document.documentElement.classList.add(WIDGET_SCOPE_CLASS)
    document.documentElement.setAttribute('lang', 'en')

    expect(hostHtmlLang()).toBeUndefined()
  })
})
