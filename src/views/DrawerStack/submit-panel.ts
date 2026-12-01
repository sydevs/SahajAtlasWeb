import type { DrawerDirection } from '@/components/atoms/Drawer'

/**
 * The vaul chrome — direction and classes — for the add-a-class panel (#147), over the page it
 * was opened on (`isSubmitOverlay`).
 *
 * Which edge it comes from is a fit question, so it reads the same container signal that picks
 * the left panel over the bottom sheet: a wide widget docks the panel at the map's bottom right,
 * leaving the map between it and the page; a narrow one raises it from the bottom, over the
 * lower part of the page.
 *
 * Either way the panel is sized to its content and bounded, never the full-height sheet the
 * snap ladder needs: the page behind it stays in view.
 */
export function submitSheetChrome(isWide: boolean): {
  direction: DrawerDirection
  className: string
} {
  if (!isWide) return { direction: 'bottom', className: '!h-auto max-h-[70%]' }

  // Docked to the bottom corner, and as tall as its step up to the map's control row: 16px inset
  // above that row, its 40px, a 16px gap, and the 16px inset below the panel. `lg` re-states the
  // top because the right variant's own `lg:inset-y-4` would otherwise put it back.
  // shortcut: the row's height is a constant here; measure the column if it ever grows a second
  // row on a wide map (the find-me button only steps back in where the filter buttons hide).
  return {
    direction: 'right',
    className: '!top-auto !h-auto max-h-[calc(100%-88px)] lg:!top-auto',
  }
}
