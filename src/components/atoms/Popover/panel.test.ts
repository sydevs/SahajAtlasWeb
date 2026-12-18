import { describe, it, expect } from 'vitest'

import { popoverPanel } from './panel'

// Each surface's WHOLE class list, because the recipe is shared: an edit to one variant otherwise
// repaints a surface the editor was not looking at, with every gate green (#367). `overlay.popper.test.ts`
// holds the other half — that no file spells the run itself.
const sorted = (classes: string) => classes.split(' ').sort()

describe('popoverPanel', () => {
  it("skins the Popover atom's own panel, which pads nothing and takes the subtle surface", () => {
    expect(sorted(popoverPanel({ width: 'md', fitHeight: false }))).toEqual(
      sorted('z-above-host rounded-lg border border-gray-6 bg-gray-2 shadow-xl min-w-64'),
    )
  })

  it("skins the Share button's fallback networks, which name all three of their differences", () => {
    expect(
      sorted(popoverPanel({ surface: 'background', padded: true, fitViewport: true })),
    ).toEqual(
      sorted(
        'z-above-host max-w-[calc(100vw-16px)] rounded-lg border border-gray-6 bg-background p-3 shadow-xl',
      ),
    )
  })

  it("skins the Select atom's listbox, which adds its own layout through `className`", () => {
    expect(
      sorted(
        popoverPanel({
          surface: 'background',
          fitHeight: true,
          className: 'max-h-72 w-[var(--radix-select-trigger-width)] overflow-hidden',
        }),
      ),
    ).toEqual(
      sorted(
        'z-above-host flex max-h-72 w-[var(--radix-select-trigger-width)] flex-col overflow-hidden rounded-lg border border-gray-6 bg-background shadow-xl',
      ),
    )
  })
})
