import type { i18n as I18n, PostProcessorModule } from 'i18next'

import livePreview from './protocol'
import { createTranslationHighlighter } from './translation-highlight'
import {
  TRANSLATION_FOCUS_MESSAGE,
  TRANSLATION_FOCUS_RESULT_MESSAGE,
  markText,
} from './translation-marks'

/**
 * The SahajCloud `sy-atlas-translations` preview session, on the standalone page only.
 *
 * Three things a translator gets beside the panel:
 *
 * - **A screen to look at.** A tab whose strings live on one class names a `?sample=`, which
 *   `sample.ts` turns into that class's path before the router reads the URL.
 * - **Their unsaved words, as they type.** Payload posts the whole form on every change; the
 *   strings are merged over the fetched bundle, which already holds the fallback for anything left
 *   empty.
 * - **Where a key is.** Every string carries an invisible mark of its key
 *   (`translation-marks.ts`), and focusing a row in the admin outlines it here.
 *
 * ⚠ **Nothing here may enter `Widget.tsx`'s import graph** (`src/Widget.standalone.test.ts`): a
 * host page opens no session, and must never carry marked copy.
 *
 * ⚠ **`main.tsx` hands it what it needs rather than this module importing it.** It is a lazy
 * chunk, and an import of an eager module from here made the bundler re-cut the eager chunks
 * around that module: 1.4 KiB more on every page load, for a session almost none of them open.
 */
export type TranslationsPreviewContext = {
  i18n: I18n
  /** Payload's handshake, `ready` from `@payloadcms/live-preview`. */
  ready: (args: { serverURL: string }) => void
  /** The tabs the widget reads: `TRANSLATION_SELECT`. */
  select: object
  serverOrigin: string
}

const GLOBAL_SLUG = 'sy-atlas-translations'

/**
 * Keys whose words are data rather than text on screen: a comma list the form splits, and the
 * first lines of notes our team receives. A mark would end up inside the value.
 */
const UNMARKED = new Set([
  'submit.misplaced.free_words',
  'correction.note.stopped_default',
  'correction.note.nobody_default',
  'correction.note.nobody_default_on',
  'submit.duplicate.note',
  'submit.duplicate.note_class',
])

export const keyMarks: PostProcessorModule = {
  type: 'postProcessor',
  name: 'translationKeyMark',
  process(value, _key, options) {
    const key = (options as { i18nResolved?: { usedKey?: string } }).i18nResolved?.usedKey

    if (typeof value !== 'string' || !key || key.includes('.a11y.') || UNMARKED.has(key))
      return value

    return markText(value, key)
  },
}

const sessionOpen = () => livePreview.active && livePreview.scope === GLOBAL_SLUG

/** Only the tabs the widget reads, with every empty field left to the fetched fallback. */
export function liveStrings(data: unknown, select: object): Record<string, unknown> {
  const out: Record<string, unknown> = {}

  if (!data || typeof data !== 'object') return out

  for (const [name, value] of Object.entries(data)) {
    const wanted = (select as Record<string, unknown>)[name]

    if (!wanted) continue
    if (typeof value === 'string') {
      if (value.trim()) out[name] = value
    } else if (value && typeof value === 'object') {
      out[name] = wanted === true ? liveStrings(value, allOf(value)) : liveStrings(value, wanted)
    }
  }

  return out
}

const allOf = (value: object) => Object.fromEntries(Object.keys(value).map((key) => [key, true]))

type Incoming = {
  data?: unknown
  globalSlug?: string
  key?: unknown
  locale?: unknown
  type?: string
}

export function startTranslationsPreview({
  i18n,
  ready,
  select,
  serverOrigin,
}: TranslationsPreviewContext): () => void {
  if (!sessionOpen()) return () => {}

  i18n.use(keyMarks)
  i18n.options.postProcess = ['translationKeyMark']
  // The processor needs the key a string RESOLVED from, not the list it was asked for.
  i18n.options.postProcessPassResolved = true

  const highlighter = createTranslationHighlighter(document)

  // The form's strings, kept so a bundle the widget fetches after them cannot take them back:
  // Payload answers the handshake at once, and the locale's own read is often still in flight.
  const unsaved = new Map<string, Record<string, unknown>>()
  let applying = false

  const apply = (locale: string) => {
    applying = true
    i18n.addResourceBundle(locale, 'translation', unsaved.get(locale), true, true)
    applying = false
  }

  const onAdded = (locale: string) => {
    if (!applying && unsaved.has(locale)) apply(locale)
  }

  i18n.store.on('added', onAdded)

  const onMessage = (event: MessageEvent<Incoming>) => {
    if (event.origin !== serverOrigin) return

    const message = event.data

    if (message?.type === 'payload-live-preview' && message.globalSlug === GLOBAL_SLUG) {
      const locale = typeof message.locale === 'string' ? message.locale : i18n.language

      unsaved.set(locale, liveStrings(message.data, select))
      apply(locale)

      return
    }

    if (message?.type === TRANSLATION_FOCUS_MESSAGE) {
      const key = typeof message.key === 'string' ? message.key : null
      const count = highlighter.focus(key)

      window.parent.postMessage(
        { count, key, type: TRANSLATION_FOCUS_RESULT_MESSAGE },
        serverOrigin,
      )
    }
  }

  window.addEventListener('message', onMessage)

  // Payload posts the form once it hears this, so the preview opens on the words the translator
  // is looking at rather than the saved ones.
  ready({ serverURL: serverOrigin })

  return () => {
    window.removeEventListener('message', onMessage)
    i18n.store.off('added', onAdded)
    highlighter.destroy()
  }
}
