import type { ArgsEnhancer, ArgTypesEnhancer, Renderer } from 'storybook/internal/types'

import { isValidElement } from 'react'
import { fn } from 'storybook/test'
import table from 'virtual:sy-prop-controls'

import { ICONS, OUR_ICONS } from '@/storybook/icons'

// The controls no story file sets up (STORYBOOK.md). Every setting starts at the component's own
// starting value; `icon` is a list of the app's icons, `onClose` an on/off switch, an optional
// choice with no starting value offers `none`, and a setting nobody can type, or that the story's
// harness supplies, has no control. Storybook reads prop
// types on the server, so the browser is told what each component declares by
// `virtual:sy-prop-controls`.

const NONE = 'none'

const BY_NAME: Record<string, unknown> = Object.fromEntries([
  ...ICONS.map(({ name, Icon }) => [name, Icon]),
  ...OUR_ICONS.map(({ label, Icon }) => [label, Icon]),
])

const NAME_OF = new Map(Object.entries(BY_NAME).map(([name, Icon]) => [Icon, name]))

type Declared = Partial<(typeof table)[string]>

const nameOf = (component: unknown): string | undefined => {
  if (typeof component === 'function') return component.name
  if (typeof component !== 'object' || component === null) return undefined

  // `memo()` and `forwardRef()` wrap the function a file declares.
  const { displayName, type, render } = component as Record<string, unknown>

  return typeof displayName === 'string' ? displayName : nameOf(type ?? render)
}

/** For a component declared in its own `<Name>.tsx` beside the stories: a harness takes none. */
const declared = (context: {
  parameters: Record<string, unknown>
  component?: unknown
}): Declared => {
  const folder = String(context.parameters.fileName).replace(/[^/]+$/, '')

  return table[`${folder}${nameOf(context.component)}`] ?? {}
}

/** An element, a date, an error or a DOM node, alone or in a list: no control can hold one. */
const untypable = (value: unknown): boolean =>
  isValidElement(value) ||
  value instanceof Date ||
  value instanceof Error ||
  (typeof Node !== 'undefined' && value instanceof Node) ||
  (Array.isArray(value) && value.some(untypable))

export const propArgTypes: ArgTypesEnhancer<Renderer> = (context) => {
  const { argTypes, initialArgs } = context
  const { icon, onClose, required = [], opaque = [], mixed = [], choices = {} } = declared(context)
  const next = { ...argTypes }
  const off = (name: string) => {
    next[name] = { ...next[name], name, control: { disable: true } }
  }

  // A required prop the story leaves out is made by its harness, so no control could change it.
  for (const name of required) if (!(name in initialArgs)) off(name)
  for (const name of opaque) if (typeof initialArgs[name] !== 'string') off(name)

  // A setting that takes two kinds of value gets the control for the kind the story starts with.
  for (const name of mixed) {
    const kind = ({ string: 'text', number: 'number', boolean: 'boolean' } as const)[
      typeof initialArgs[name] as 'string'
    ]

    if (kind) next[name] = { ...next[name], name, control: { type: kind } }
    else if (!Array.isArray(initialArgs[name])) off(name)
  }

  for (const [name, value] of Object.entries(initialArgs)) {
    if (untypable(value)) off(name)
    // A label typed as any content, holding text: edited as text, not as JSON.
    else if ((name === 'children' || opaque.includes(name)) && typeof value === 'string') {
      next[name] = { control: { type: 'text' }, ...next[name], name }
    }
  }

  // A choice a caller may leave out, with no starting value, needs a way back to left out.
  for (const [name, options] of Object.entries(choices)) {
    if (name === 'icon' && icon) continue

    next[name] = {
      control: { type: options.length < 5 ? 'radio' : 'select' },
      options: [NONE, ...options],
      mapping: { [NONE]: undefined },
      ...next[name],
      name,
    }
  }

  if (icon) {
    next.icon = {
      control: { type: 'select' },
      options: [NONE, ...Object.keys(BY_NAME)],
      // `false` draws no icon where leaving the prop out would draw the component's own.
      mapping: { ...BY_NAME, [NONE]: icon === 'or-false' ? false : undefined },
      ...next.icon,
      name: 'icon',
    }
  }

  if (onClose) {
    const spy = typeof initialArgs.onClose === 'function' ? initialArgs.onClose : fn()

    next.onClose = {
      control: { type: 'boolean' },
      mapping: { true: spy, false: undefined },
      ...next.onClose,
      name: 'onClose',
    }
  }

  return next
}

/**
 * A component's starting values under the story's own, so every control shows a value. A story
 * writes `icon: X` and `onClose: fn()`; the controls hold the choice's name.
 */
export const propArgs: ArgsEnhancer<Renderer> = (context) => {
  const { initialArgs } = context
  const { icon, onClose, defaults } = declared(context)
  const patch: Record<string, unknown> = {}

  for (const [name, value] of Object.entries(defaults ?? {})) {
    if (!(name in initialArgs)) patch[name] = value
  }

  if (icon && 'icon' in initialArgs) {
    const name = initialArgs.icon === false ? NONE : NAME_OF.get(initialArgs.icon)

    if (name) patch.icon = name
  }

  if (onClose) patch.onClose = typeof initialArgs.onClose === 'function'

  return patch
}
