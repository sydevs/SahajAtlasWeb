import type { Meta, StoryObj } from '@storybook/react-vite'

import {
  ArrowUpRight,
  CalendarClock,
  CalendarDays,
  CalendarPlus,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleOff,
  Copy,
  Download,
  Ellipsis,
  Expand,
  Flag,
  Funnel,
  FunnelX,
  Globe,
  Info,
  Link,
  List,
  LoaderCircle,
  LocateFixed,
  MapIcon,
  MapPin,
  MessageCircle,
  MessageSquare,
  Monitor,
  Moon,
  MoonStar,
  Navigation,
  PanelRightClose,
  Phone,
  PhoneOutgoing,
  Plus,
  Search,
  Share,
  Sun,
  Sunrise,
  TriangleAlert,
  UserRound,
  UserX,
  X,
} from 'lucide-react'

import { Button } from '@/components/atoms/Button'
import { MeditateFigure } from '@/components/atoms/Icons'

const meta = {
  component: MeditateFigure,
  args: { size: 24 },
} satisfies Meta<typeof MeditateFigure>

export default meta

type Story = StoryObj<typeof meta>

/** The meditating figure beside the first screen's Online classes row, in the text colour. */
export const Default: Story = {}

/**
 * The gallery shows the icons the app ACTUALLY RENDERS, never a curated subset of Lucide: an icon
 * earns its row by being used, and the button below covers everything else.
 *
 * ⚠ Keep this list in step with the imports in app code, excluding stories and tests. Watch
 * `Video` and `Calendar`: both appear in `Chip.stories.tsx` only, so neither belongs here.
 */
const ICONS = [
  { name: 'ArrowUpRight', Icon: ArrowUpRight },
  { name: 'CalendarClock', Icon: CalendarClock },
  { name: 'CalendarDays', Icon: CalendarDays },
  { name: 'CalendarPlus', Icon: CalendarPlus },
  { name: 'Check', Icon: Check },
  { name: 'ChevronDown', Icon: ChevronDown },
  { name: 'ChevronLeft', Icon: ChevronLeft },
  { name: 'ChevronRight', Icon: ChevronRight },
  { name: 'CircleOff', Icon: CircleOff },
  { name: 'Copy', Icon: Copy },
  { name: 'Download', Icon: Download },
  { name: 'Ellipsis', Icon: Ellipsis },
  { name: 'Expand', Icon: Expand },
  { name: 'Flag', Icon: Flag },
  { name: 'Funnel', Icon: Funnel },
  { name: 'FunnelX', Icon: FunnelX },
  { name: 'Globe', Icon: Globe },
  { name: 'Info', Icon: Info },
  { name: 'Link', Icon: Link },
  { name: 'List', Icon: List },
  { name: 'LoaderCircle', Icon: LoaderCircle },
  { name: 'LocateFixed', Icon: LocateFixed },
  { name: 'MapIcon', Icon: MapIcon },
  { name: 'MapPin', Icon: MapPin },
  { name: 'MessageCircle', Icon: MessageCircle },
  { name: 'MessageSquare', Icon: MessageSquare },
  { name: 'Monitor', Icon: Monitor },
  { name: 'Moon', Icon: Moon },
  { name: 'MoonStar', Icon: MoonStar },
  { name: 'Navigation', Icon: Navigation },
  { name: 'PanelRightClose', Icon: PanelRightClose },
  { name: 'Phone', Icon: Phone },
  { name: 'PhoneOutgoing', Icon: PhoneOutgoing },
  { name: 'Plus', Icon: Plus },
  { name: 'Search', Icon: Search },
  { name: 'Share', Icon: Share },
  { name: 'Sun', Icon: Sun },
  { name: 'Sunrise', Icon: Sunrise },
  { name: 'TriangleAlert', Icon: TriangleAlert },
  { name: 'UserRound', Icon: UserRound },
  { name: 'UserX', Icon: UserX },
  { name: 'X', Icon: X },
] as const

// Every icon is drawn with `currentColor`, so it inherits the surrounding text colour. `text-{role}-11`
// is the readable on-surface step for the brand roles. Neutral text uses `text-gray-12`.
const PALETTE = [
  { name: 'primary', className: 'text-primary-11' },
  { name: 'secondary', className: 'text-secondary-11' },
  { name: 'contrast', className: 'text-contrast-11' },
  { name: 'neutral', className: 'text-gray-12' },
] as const

/** Every glyph the app renders, with its name, then the text colours they take. */
export const InUse: Story = {
  parameters: { controls: { disable: true } },
  render: () => (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap gap-6">
        {ICONS.map(({ name, Icon }) => (
          <div key={name} className="flex w-24 flex-col items-center gap-2 text-center">
            <Icon size={28} />
            <span className="text-xs text-gray-11">{name}</span>
          </div>
        ))}
        <div className="flex w-24 flex-col items-center gap-2 text-center">
          <MeditateFigure size={28} />
          <span className="text-xs text-gray-11">MeditateFigure</span>
        </div>
      </div>

      {/* Reaching for a glyph the app does not use yet is the common case. The answer is
          upstream, not a longer list here. See the docblock on ICONS. */}
      <div className="flex flex-col items-start gap-2">
        <Button
          href="https://lucide.dev/icons/"
          rel="noopener noreferrer"
          size="sm"
          target="_blank"
          variant="bordered"
        >
          Browse all Lucide icons
          <ArrowUpRight size={16} />
        </Button>
        <p className="text-xs text-gray-11">
          Need one that isn&apos;t here? Take it from the full catalogue, then add it to this
          gallery in the same change that first uses it.
        </p>
      </div>

      <div className="flex flex-col gap-3">
        {PALETTE.map(({ name, className }) => (
          <span key={name} className={`flex items-center gap-2 ${className}`}>
            <CalendarDays size={18} />
            <MapPin size={18} />
            <Globe size={18} />
            <span className="text-sm font-medium">{name}</span>
          </span>
        ))}
      </div>

      <div className="flex items-center gap-6" dir="rtl">
        <ChevronRight className="rtl:-scale-x-100" size={24} />
        <span className="text-sm text-gray-11">dir=&quot;rtl&quot;: directional glyphs mirror</span>
      </div>
    </div>
  ),
}
