import { onTestFinished, vi } from 'vitest'

/**
 * Makes a case call that names no locale answer as it does in a Turkish browser, where `I` lowers
 * to a dotless `ı` and `i` raises to a dotted `İ`.
 * It lasts until the test ends.
 */
export function turkishBrowser(): void {
  const { toLocaleLowerCase, toLocaleUpperCase } = String.prototype

  vi.spyOn(String.prototype, 'toLocaleLowerCase').mockImplementation(function (this: string, tag) {
    return toLocaleLowerCase.call(this, tag ?? 'tr')
  })
  vi.spyOn(String.prototype, 'toLocaleUpperCase').mockImplementation(function (this: string, tag) {
    return toLocaleUpperCase.call(this, tag ?? 'tr')
  })
  onTestFinished(() => void vi.restoreAllMocks())
}
