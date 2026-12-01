import type { Story, StoryDefault } from '@ladle/react'

import { StoryWrapper, StorySection } from '../../ladle'

import { SettingsMenu } from './SettingsMenu'

export default { title: 'Molecules' } satisfies StoryDefault

/**
 * SettingsMenu — the cog that carries language and theme. It renders the `Menu`
 * atom rather than the `Dropdown` atom: it needs a submenu (language), a radio
 * group and a checkmark slot, none of which a popover shell models.
 *
 * The menu portals into the theme root, so open it to inspect the panel — it
 * renders outside this section's box. Language and theme changes are live: they
 * drive i18next and the theme class for the whole Ladle canvas.
 */
export const Default: Story = () => (
  <StoryWrapper>
    <StorySection
      description="The trigger is an icon-only Button with an accessible name: `floating` (the default) over the map, `ghost` in a row of controls such as a header. Opening it reveals the theme radio group and the language submenu."
      title="Variants"
    >
      <div className="flex items-center gap-10 py-3">
        <StorySection title='variant="floating"' variant="subsection">
          <SettingsMenu />
        </StorySection>
        <StorySection title='variant="ghost"' variant="subsection">
          <SettingsMenu variant="ghost" />
        </StorySection>
      </div>
    </StorySection>

    <StorySection
      description="`side` points the panel away from the trigger's screen position — bottom for the cog atop the map's control column, top for the bottom-left cog when map-less. On the map it also takes `align` `end`, so the panel lines up under the right-hand column."
      title="Sides"
    >
      <div className="flex items-center gap-10 py-3">
        <StorySection title='side="bottom"' variant="subsection">
          <SettingsMenu side="bottom" />
        </StorySection>
        <StorySection title='side="top"' variant="subsection">
          <SettingsMenu side="top" />
        </StorySection>
      </div>
    </StorySection>

    <StorySection
      description="The cog floats over whatever is behind it (the map, or a filled panel), so it is a `floating` Button: its own surface, border and shadow rather than the surface under it."
      inContext={true}
      title="Examples"
    >
      <div className="relative h-32 w-full overflow-hidden rounded-lg bg-gray-4">
        <SettingsMenu className="absolute start-3 bottom-3" side="top" />
      </div>
    </StorySection>

    <div />
  </StoryWrapper>
)

Default.storyName = 'Settings Menu'
