import { createInstance } from 'i18next'

import { bootResources, i18nSharedOptions } from '@/config/i18n-options'

/**
 * A real i18next instance booted the way the widget boots it.
 *
 * One place for those three lines, so a spec cannot keep booting last year's options after
 * `i18nSharedOptions` or `bootResources` moves — which is the whole value, since a spec that
 * boots a stale shape still passes.
 */
export async function englishInstance() {
  const i18n = createInstance()

  await i18n.init({ ...i18nSharedOptions, lng: 'en', resources: bootResources })

  return i18n
}

/**
 * The widget's boot English, for a spec whose copy takes a plural form (`_one` / `_other`), which
 * a dotted-path lookup into the declaration cannot pick.
 */
export async function englishT() {
  return (await englishInstance()).t
}
