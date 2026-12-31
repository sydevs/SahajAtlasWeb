/**
 * The parameters of a story that needs a frame of its own on a Docs page, where examples otherwise
 * share one: a modal then covers that frame alone, and a window patch or a seeded store reaches no
 * other example (STORYBOOK.md).
 */
export const OWN_FRAME_STORY = { docs: { story: { inline: false, height: '420px' } } } as const
