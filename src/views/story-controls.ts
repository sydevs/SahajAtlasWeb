/**
 * The host pages a view story may sit on, offered through Storybook's own backgrounds menu
 * (`.storybook/preview.tsx`) and read by `ViewHarness` and the Full widget story.
 *
 * A module of its own that imports only React: the decorator wraps every story, and through the
 * harness it would load the whole interface for these definitions.
 */
import { createContext } from 'react'

/** Each page's background, and the text it sets on it. */
export const HOST_BACKGROUNDS = {
  White: { background: '#ffffff', color: '#1f1f1f' },
  'Warm grey': { background: '#f4f2ee', color: '#1f1f1f' },
  Dark: { background: '#16181d', color: '#ececec' },
  Teal: { background: '#1e6c71', color: '#ffffff' },
} as const

export type HostBackground = keyof typeof HOST_BACKGROUNDS

export const DEFAULT_HOST_BACKGROUND: HostBackground = 'White'

/** The menu's choice, handed down by the decorator: Storybook's own hooks stop at a story. */
export const HostBackgroundContext = createContext<HostBackground>(DEFAULT_HOST_BACKGROUND)
