import { useCallback } from 'react'

import { useInNativeHost } from './use-native-host'

import { postToNativeHost } from '@/lib/native-host'
import { saveBlob } from '@/lib/download'

function base64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()

    reader.onerror = () => reject(reader.error)
    // `data:<type>;base64,<data>`
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '')
    reader.readAsDataURL(blob)
  })
}

/**
 * Hands the visitor a file the widget made: a download in a browser, or the device's share sheet
 * in a native app, whose WebView cannot save one.
 */
export function useSaveFile(): (blob: Blob, fileName: string) => Promise<void> {
  const inApp = useInNativeHost()

  return useCallback(
    async (blob, fileName) => {
      if (!inApp) return saveBlob(blob, fileName)

      postToNativeHost({
        type: 'file',
        name: fileName,
        // Without `;charset=…`: an Android app matches the bare type.
        mimeType: blob.type.split(';')[0]!,
        data: await base64(blob),
      })
    },
    [inApp],
  )
}
