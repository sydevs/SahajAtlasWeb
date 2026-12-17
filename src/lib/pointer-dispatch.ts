/**
 * Arms the listener iOS Safari wants before it will send a touch's pointer events into the widget,
 * and returns the teardown. ⚠ **A host document carrying no touch or pointer listener of its own
 * gets none**, so no menu opens at all — seen on wemeditate.com (iOS 26.2 and 27.2) and
 * sahajayoga.nl (26.2), never on Wix's pages, which arm one themselves. Every embed needs it: the
 * only listener the widget used to arm was the bottom sheet's, and an inline embed has no sheet.
 */
export function armPointerDispatch(): () => void {
  const listener = () => {}

  document.addEventListener('pointerdown', listener)

  return () => document.removeEventListener('pointerdown', listener)
}
