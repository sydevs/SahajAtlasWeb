// @vitest-environment jsdom
//
// A DOM, for `FileReader`.
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { useSaveFile } from './use-save-file'

import { DEFAULT_WIDGET_MODE, WidgetModeContext } from '@/config/mode'
import { saveBlob } from '@/lib/download'

vi.mock('@/lib/download', () => ({ saveBlob: vi.fn() }))

const postMessage = vi.fn()
const file = new Blob(['SUMMARY:Méditation'], { type: 'text/calendar;charset=utf-8' })

function saver(standalone: boolean) {
  let save: ReturnType<typeof useSaveFile> | undefined

  function Probe() {
    save = useSaveFile()

    return null
  }

  renderToStaticMarkup(
    <WidgetModeContext.Provider value={{ ...DEFAULT_WIDGET_MODE, standalone }}>
      <Probe />
    </WidgetModeContext.Provider>,
  )

  return save!
}

afterEach(() => {
  vi.clearAllMocks()
  Reflect.deleteProperty(window, 'SahajAtlasHost')
})

describe('useSaveFile', () => {
  it('downloads in a browser', async () => {
    await saver(true)(file, 'class.ics')

    expect(saveBlob).toHaveBeenCalledExactlyOnceWith(file, 'class.ics')
  })

  it('hands a native app the bytes in base64, under the bare type', async () => {
    Reflect.set(window, 'SahajAtlasHost', { postMessage })
    await saver(true)(file, 'class.ics')

    expect(saveBlob).not.toHaveBeenCalled()
    expect(JSON.parse(postMessage.mock.calls[0]![0])).toEqual({
      type: 'file',
      name: 'class.ics',
      mimeType: 'text/calendar',
      data: Buffer.from('SUMMARY:Méditation').toString('base64'),
    })
  })

  it('downloads in an embed, where that global is the host page’s', async () => {
    Reflect.set(window, 'SahajAtlasHost', { postMessage })
    await saver(false)(file, 'class.ics')

    expect(saveBlob).toHaveBeenCalledOnce()
    expect(postMessage).not.toHaveBeenCalled()
  })
})
