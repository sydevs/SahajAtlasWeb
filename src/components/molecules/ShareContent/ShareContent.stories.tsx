import type { Story, StoryDefault } from '@ladle/react'

import { StoryWrapper, StorySection } from '../../ladle'

import { ShareContent, ShareRow } from './ShareContent'
import { ShareTargets } from './platform-buttons'

import { popoverPanel } from '@/components/atoms/Popover/panel'

export default { title: 'Molecules' } satisfies StoryDefault

// In flow rather than floating, so it takes its content's width in place of the viewport cap.
const panel = popoverPanel({ surface: 'background', padded: true, className: 'w-max max-w-full' })

const label = 'Saturday Morning Meditation'
const url = 'https://atlas.example/e/1'

// The regions whose targets differ most visibly from the default set.
const REGIONS: { code?: string; name: string }[] = [
  { name: 'Default — unknown region' },
  { code: 'RU', name: 'Russia — VK · OK · Telegram' },
  { code: 'JP', name: 'Japan — LINE first' },
  { code: 'IN', name: 'India — WhatsApp first' },
  { code: 'US', name: 'United States — X · Facebook' },
]

/**
 * ShareContent — the share block on the registration
 * confirmation. Share opens the device's own share sheet (Safari, and phones); where there is
 * none, as in desktop Chrome, it opens the region's networks in a popover instead. Copy link
 * says "Link copied" on the button itself.
 */
export const Default: Story = () => (
  <StoryWrapper>
    <StorySection
      description="As on the registration confirmation. Press Share: a browser with a share sheet opens it; any other opens the networks in a popover."
      title="Share Content"
    >
      <div className="max-w-sm">
        <ShareContent country="GB" label={label} url={url} />
      </div>
    </StorySection>

    <StorySection
      description="Beside the inline map on a class page: Copy link, the region's messaging app, Email, and More, which opens the share sheet or the full popover. Telegram leads in Ukraine."
      title="Share row"
    >
      <div className="flex max-w-sm flex-col gap-6">
        <ShareRow country="GB" label={label} url={url} />
        <ShareRow country="UA" label={label} url={url} />
      </div>
    </StorySection>

    <StorySection
      description="What the Share button's popover holds where there is no share sheet: the region's networks, each named under its disc in its brand colours, then Copy link. X's black disc carries a hairline in dark mode."
      title="Fallback popover"
    >
      <div className={panel}>
        <ShareTargets country="GB" title={label} url={url} />
      </div>
    </StorySection>

    <StorySection
      description="platformsForCountry picks and orders the networks to the viewer's region. Email always comes last."
      title="Region ordering"
    >
      <div className="flex flex-col gap-4">
        {REGIONS.map(({ code, name }) => (
          <div key={name} className="flex max-w-sm flex-col gap-2">
            <span className="text-xs text-gray-11">{name}</span>
            <ShareTargets country={code} title={label} url={url} />
          </div>
        ))}
      </div>
    </StorySection>

    <div />
  </StoryWrapper>
)

Default.storyName = 'Share Content'
