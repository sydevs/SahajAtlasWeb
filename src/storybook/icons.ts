// The icons the app renders: the Icons story's gallery, and the choices every `icon` control
// offers (`.storybook/prop-controls.ts`).

import type { IconType } from '@/components/atoms/props'

import {
  ArrowUpRight,
  CalendarClock,
  CalendarDays,
  CalendarPlus,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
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
  Phone,
  Plus,
  RotateCw,
  Search,
  Share,
  Sun,
  Sunrise,
  TriangleAlert,
  UserRound,
  UserX,
  X,
} from 'lucide-react'

import { ChevronBack, ChevronForward, MeditateFigure, SpinnerGlyph } from '@/components/atoms/Icons'

/**
 * Lucide's, by the name the app imports. An icon earns its row by being used, never by existing:
 * `Icons.usage.test.tsx` fails on a used glyph that is missing and on a listed one nothing uses.
 */
export const ICONS = [
  { name: 'ArrowUpRight', Icon: ArrowUpRight },
  { name: 'CalendarClock', Icon: CalendarClock },
  { name: 'CalendarDays', Icon: CalendarDays },
  { name: 'CalendarPlus', Icon: CalendarPlus },
  { name: 'Check', Icon: Check },
  { name: 'ChevronDown', Icon: ChevronDown },
  { name: 'ChevronLeft', Icon: ChevronLeft },
  { name: 'ChevronRight', Icon: ChevronRight },
  { name: 'CircleCheck', Icon: CircleCheck },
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
  { name: 'Phone', Icon: Phone },
  { name: 'Plus', Icon: Plus },
  { name: 'RotateCw', Icon: RotateCw },
  { name: 'Search', Icon: Search },
  { name: 'Share', Icon: Share },
  { name: 'Sun', Icon: Sun },
  { name: 'Sunrise', Icon: Sunrise },
  { name: 'TriangleAlert', Icon: TriangleAlert },
  { name: 'UserRound', Icon: UserRound },
  { name: 'UserX', Icon: UserX },
  { name: 'X', Icon: X },
] as const

// The icons that are ours: a brand mark Lucide lacks, the chevrons that mirror in a right-to-left
// page (for a glyph that points along the reading direction), and the spinning ring.
export const OUR_ICONS: { label: string; Icon: IconType }[] = [
  { label: 'MeditateFigure', Icon: MeditateFigure },
  { label: 'ChevronBack', Icon: ChevronBack },
  { label: 'ChevronForward', Icon: ChevronForward },
  { label: 'SpinnerGlyph', Icon: SpinnerGlyph },
]
