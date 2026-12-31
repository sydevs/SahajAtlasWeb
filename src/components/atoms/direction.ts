// The one reading direction every component answers to, from the page's language (`providers.tsx`).
// ⚠ Radix reads this context, never the DOM. With no provider it writes `dir="ltr"` on each toggle
// row, menu and select, which undoes the root's own.
import type { ComponentProps } from 'react'

import { DirectionProvider, useDirection } from '@radix-ui/react-direction'

export { DirectionProvider, useDirection }

// Radix declares this union and exports neither it nor the props holding it, so it is read back off
// the provider rather than re-spelled at each call site.
export type Direction = ComponentProps<typeof DirectionProvider>['dir']
