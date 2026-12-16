import type { i18n as I18n, PostProcessorModule } from 'i18next'

import livePreview from './protocol'
import {
  answerTranslationFocus,
  createTranslationHighlighter,
  markText,
} from './translation-preview'

/**
 * The SahajCloud `sy-atlas-translations` preview session, on the standalone page only. A tab whose
 * strings live on one class names a `?sample=` that `sample.ts` turns into that class's path;
 * Payload posts the whole form on every change, merged over the fetched bundle; and every string
 * carries an invisible mark of its key (`translation-preview.ts`) the admin can focus a row on.
 *
 * ⚠ **Nothing here may enter `Widget.tsx`'s import graph** (`src/Widget.standalone.test.ts`): a
 * host page opens no session, and must never carry marked copy.
 *
 * ⚠ **`main.tsx` hands it what it needs rather than importing it here.** This is a lazy chunk, and
 * an eager import from it re-cut the eager chunks: 1.4 KiB on every page load, for a rare session.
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

    const answer = answerTranslationFocus(message, highlighter)

    if (answer) window.parent.postMessage(answer, serverOrigin)
  }

  window.addEventListener('message', onMessage)

  // Payload posts the form once it hears this, so the preview opens on the words the translator
  // is looking at rather than the saved ones.
  ready({ serverURL: serverOrigin })

  return () => {
    window.removeEventListener('message', onMessage)
    i18n.store.off('added', onAdded)
    highlighter.focus(null)
  }
}
