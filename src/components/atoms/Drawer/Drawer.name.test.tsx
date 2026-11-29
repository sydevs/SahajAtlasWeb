// @vitest-environment jsdom
import { act } from 'react'
import { type Root, createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it } from 'vitest'

import { Drawer, DrawerContent, type DrawerContentProps, useDrawerHeadingId } from './Drawer'

/**
 * What names the drawer's dialog: its view's heading where one claims it, its `aria-label`
 * otherwise (#533). jsdom, because the name is an agreement with Radix, which points the dialog
 * at its title from a layout effect, and only a mounted tree runs one.
 */
let root: Root | null = null

afterEach(() => {
  act(() => root?.unmount())
  root = null
  document.body.innerHTML = ''
})

function Heading({ text, names }: { text: string; names?: boolean }) {
  const id = useDrawerHeadingId(names)

  return <h2 id={id}>{text}</h2>
}

function render(
  headings: { text: string; names?: boolean }[],
  props?: Partial<DrawerContentProps>,
) {
  if (!root) {
    const host = document.createElement('div')

    document.body.append(host)
    root = createRoot(host)
  }

  const tree = (
    <Drawer open>
      <DrawerContent aria-label="Fallback" {...props}>
        {headings.map((heading) => (
          <Heading key={heading.text} {...heading} />
        ))}
      </DrawerContent>
    </Drawer>
  )

  act(() => root?.render(tree))
}

// The text of whatever the dialog's `aria-labelledby` points at: the name a screen reader reads.
function dialogName(): string {
  const dialog = document.querySelector('[role="dialog"]')
  const ids = dialog?.getAttribute('aria-labelledby')?.split(/\s+/) ?? []

  return ids.map((id) => document.getElementById(id)?.textContent ?? '').join(' ')
}

describe('DrawerContent — its name', () => {
  it('takes its aria-label while nothing claims it', () => {
    render([])

    expect(dialogName()).toBe('Fallback')
  })

  it("takes a claiming heading's text, and drops the fallback a reader would browse past", () => {
    render([{ text: 'United Kingdom' }])

    expect(dialogName()).toBe('United Kingdom')
    expect(document.body.textContent).not.toContain('Fallback')
  })

  it('takes the latest heading to mount, and hands the name back as each one goes', () => {
    // In a cross-fade the arriving view mounts while the leaving one is still on screen.
    render([{ text: 'Filters' }])
    render([{ text: 'United Kingdom' }, { text: 'Filters' }])
    expect(dialogName()).toBe('United Kingdom')

    render([{ text: 'Filters' }])
    expect(dialogName()).toBe('Filters')

    render([])
    expect(dialogName()).toBe('Fallback')
  })

  it('keeps its aria-label where the caller turns heading names off', () => {
    render([{ text: 'Free meditation classes' }], { namedByHeading: false })

    expect(dialogName()).toBe('Fallback')
  })

  it('takes no name from a heading that claims nothing', () => {
    render([{ text: 'Loading', names: false }])

    expect(dialogName()).toBe('Fallback')
  })
})
