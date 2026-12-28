import { type ReactNode, useEffect, useRef, useState } from 'react'
import * as Collapsible from '@radix-ui/react-collapsible'
import { ChevronDown } from 'lucide-react'

import { type OpenProps } from '@/components/atoms/props'
import { reveal } from '@/components/atoms/Drawer/reveal'
import { usePrefersReducedMotion } from '@/hooks/use-reduced-motion'
import { tv } from '@/styles/tv'

// Radix owns `aria-expanded`, `aria-controls` and the open state.
const disclosure = tv({
  slots: {
    root: 'border-t border-divider',
    trigger:
      'group touch-target relative flex min-h-14 w-full items-center justify-between gap-3 text-start text-base font-medium focus-ring',
    chevron: 'shrink-0 text-gray-11 transition-transform group-data-[state=open]:rotate-180',
    panel: 'pb-4',
  },
})

export type DisclosureProps = OpenProps & {
  /** What the row opens to. */
  children: ReactNode
  /** The row's label, always visible. */
  title: string
  className?: string
}

/**
 * A row that opens to show more, for content most visitors never need, such as the QR code
 * under a class's share options. The panel is unmounted while closed, so what it holds, and
 * anything it loads, waits until someone opens it. Start it open for a row a visitor most likely
 * came to read. For a menu of actions use `Menu`, and for a floating panel use `Popover`.
 */
export function Disclosure({
  children,
  title,
  open: controlled,
  defaultOpen = false,
  onOpenChange,
  className,
}: DisclosureProps) {
  const { root, trigger, chevron, panel } = disclosure()
  const [own, setOwn] = useState(defaultOpen)
  const open = controlled ?? own
  const rootRef = useRef<HTMLDivElement>(null)
  const reducedMotion = usePrefersReducedMotion()

  // Opening reveals the row, and so does each growth while open (content that loads after the
  // click). Only growth: a visitor who scrolled back up is not pulled down by a resize.
  useEffect(() => {
    const element = rootRef.current

    if (!open || !element) return

    let height = 0
    const observer = new ResizeObserver(() => {
      const next = element.offsetHeight

      if (next > height) reveal(element, { smooth: !reducedMotion })
      height = next
    })

    observer.observe(element)

    return () => observer.disconnect()
  }, [open, reducedMotion])

  return (
    <Collapsible.Root
      ref={rootRef}
      className={root({ className })}
      open={open}
      onOpenChange={(next) => {
        setOwn(next)
        onOpenChange?.(next)
      }}
    >
      {/* vaul reads a tap with any micro-movement as a drag and swallows the click. */}
      <Collapsible.Trigger data-vaul-no-drag className={trigger()}>
        {title}
        <ChevronDown aria-hidden className={chevron()} size={20} />
      </Collapsible.Trigger>
      <Collapsible.Content className={panel()}>{children}</Collapsible.Content>
    </Collapsible.Root>
  )
}
