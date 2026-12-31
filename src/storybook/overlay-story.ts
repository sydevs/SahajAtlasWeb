/**
 * The parameters of a story that opens an overlay, or that makes SahajCloud or the security check
 * fail. On a Docs page it draws in its own frame, so a modal covers that frame and not the page
 * around it, and a failure reaches no other example, since both patch the window (STORYBOOK.md).
 */
export const OVERLAY_STORY = { docs: { story: { inline: false, height: '420px' } } } as const
