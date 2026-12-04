/**
 * The controls every view story shows, read by `ViewHarness` (`story-harness.tsx`). The Ladle
 * decorator adds them to each `views--` story and keeps their values from story to story
 * (`.ladle/components.tsx`), so no view declares them and none can be left without them.
 *
 * A module of its own that imports nothing: the decorator wraps every story, and through the
 * harness it would load the whole interface for these definitions.
 */
/**
 * Host pages a story's widget may sit on: their background, and the text they set on it. The
 * Full widget story and the view stories share them, so a page is the same page in both.
 */
export const HOST_BACKGROUNDS = {
  'Warm grey': { background: '#f4f2ee', color: '#1f1f1f' },
  White: { background: '#ffffff', color: '#1f1f1f' },
  Dark: { background: '#16181d', color: '#ececec' },
  Teal: { background: '#1e6c71', color: '#ffffff' },
} as const

export type HostBackground = keyof typeof HOST_BACKGROUNDS

export const VIEW_CONTROLS = {
  form: {
    type: 'radio',
    name: 'Form',
    // Inline in a host's page, or in the expanded map's panel.
    options: ['Inline', 'Expanded'],
    defaultValue: 'Inline',
    description: 'Inline in a host page, or the expanded map panel',
  },
  map: {
    type: 'boolean',
    name: 'Map',
    defaultValue: true,
    description: 'The live map a map embed draws. Off is a map=false embed, always inline',
  },
  host: {
    type: 'radio',
    name: 'Host background',
    options: Object.keys(HOST_BACKGROUNDS),
    defaultValue: 'White',
    description:
      "Inline only: the host page's own background, which the widget shows through where its text reads on it",
  },
}
