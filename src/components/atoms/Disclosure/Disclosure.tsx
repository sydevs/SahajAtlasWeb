import { type ReactNode, useEffect, useRef, useState } from 'react'
import * as Collapsible from '@radix-ui/react-collapsible'
import { ChevronDown } from 'lucide-react'

import { reveal } from '@/components/atoms/Drawer/reveal'
import { usePrefersReducedMotion } from '@/hooks/use-reduced-motion'
import { tv } from '@/styles/tv'

// A row that opens to show more, for content most visitors never need. Radix owns
// `aria-expanded`, `aria-controls` and the open state. The panel is unmounted while closed, so
// what it holds (and anything it loads) waits until someone opens it.
const disclosure = tv({
  slots: {
    root: 'border-t border-divider',
    trigger:
      'group touch-target relative flex min-h-14 w-full items-center justify-between gap-3 text-start text-base font-medium focus-ring',
    chevron: 'shrink-0 text-gray-11 transition-transform group-data-[state=open]:rotate-180',
    panel: 'pb-4',
  },
})

export type DisclosureProps = {
  /** The row's label, always visible. */
  title: ReactNode
  /** What the row opens to. Mounted only while open. */
  children: ReactNode
  defaultOpen?: boolean
  /** Told on every open and close. */
  onOpenChange?: (open: boolean) => void
  className?: string
}

export function Disclosure({
  title,
  children,
  defaultOpen,
  onOpenChange,
  className,
}: DisclosureProps) {
  const { root, trigger, chevron, panel } = disclosure()
  const [open, setOpen] = useState(defaultOpen ?? false)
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
        setOpen(next)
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
