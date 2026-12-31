// The one reading direction every component answers to, from the page's language (`providers.tsx`).
// ⚠ Radix reads this context, never the DOM. With no provider it writes `dir="ltr"` on each toggle
// row, menu and select, which undoes the root's own.
export { DirectionProvider, useDirection } from '@radix-ui/react-direction'
