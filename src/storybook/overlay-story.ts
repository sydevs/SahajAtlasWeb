/**
 * The parameters of a story that opens an overlay. On a Docs page it draws in its own frame, so a
 * modal or an open menu covers that frame and not the page around it (STORYBOOK.md).
 */
export const OVERLAY_STORY = { docs: { story: { inline: false, height: '420px' } } } as const
