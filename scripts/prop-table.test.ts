import { describe, expect, it } from 'vitest'

import { declaredProps, parseSource } from '../.storybook/prop-table'

const SHARED = parseSource(
  'props.ts',
  `export type FieldStateProps = { disabled?: boolean; invalid?: boolean }
   export type CheckedProps = { checked?: boolean; defaultChecked?: boolean }`,
)

const read = (name: string, text: string) =>
  declaredProps(name, parseSource(`${name}.tsx`, text), SHARED)

describe("a component's props, as the library's controls read them", () => {
  it("takes starting values from the component's own signature", () => {
    const { defaults } = read(
      'Button',
      `type ButtonLook = { size?: 'sm' | 'md' }
       export type ButtonProps = ButtonLook & { loading?: boolean; rows?: number }
       export function Button({ size = 'md', rows = 2, loading = false, type = 'button' }: ButtonProps) {}`,
    )

    // `type` is an attribute no control shows.
    expect(defaults).toEqual({ size: 'md', rows: 2, loading: false })
  })

  it('starts an optional flag at off, through a shared props type', () => {
    const { defaults } = read(
      'Checkbox',
      `export type CheckboxProps = CheckedProps & FieldStateProps & { sent: boolean }
       export const Checkbox = memo(function Checkbox({ checked }: CheckboxProps) {})`,
    )

    // Never `checked`, which would pin a component that holds its own state; never a required flag.
    expect(defaults).toEqual({ defaultChecked: false, disabled: false, invalid: false })
  })

  it("reads the wrapped function's signature, and only the named component's", () => {
    const { defaults } = read(
      'Chip',
      `function Other({ color = 'danger' }) {}
       export type ChipProps = { color?: string }
       export const Chip = memo(function Chip({ color = 'primary' }: ChipProps) {})`,
    )

    expect(defaults).toEqual({ color: 'primary' })
  })

  it('finds `icon` and an optional `onClose`, in either arm of a union', () => {
    expect(
      read(
        'Alert',
        `export type AlertProps = { icon?: IconType | false; onClose?: () => void }
         export function Alert(props: AlertProps) {}`,
      ),
    ).toMatchObject({ icon: 'or-false', onClose: true })

    expect(
      read(
        'Button',
        `type Content = { children: ReactNode; icon?: IconType } | { icon: IconType }
         export type ButtonProps = Content & { onClose: () => void }
         export function Button(props: ButtonProps) {}`,
      ),
    ).toMatchObject({ component: 'Button', icon: 'optional', defaults: {} })
  })

  it('names what every caller must pass, never what only one arm of a union asks for', () => {
    const { required } = read(
      'Button',
      `type Content = { children: ReactNode; icon?: IconType } | { icon: IconType }
       export type ButtonProps = Content & FieldStateProps & { event: Event; note?: string }
       export function Button(props: ButtonProps) {}`,
    )

    expect(required).toEqual(['event'])
  })

  it('names what no control can type: content, a DOM node, a date', () => {
    const { opaque } = read(
      'Form',
      `export type FormProps = {
         children?: ReactNode
         dates: Date[]
         slot?: HTMLElement | null
         title: string
         onDone?: () => void
       }
       export function Form(props: FormProps) {}`,
    )

    expect(opaque).toEqual(['children', 'dates', 'slot'])
  })

  it('names a record that holds a handler, alone or in a list, and leaves plain records alone', () => {
    const { opaque } = read(
      'Banner',
      `type Action = { label: string } & ({ href: string } | { onClick: () => void })
       type Choice = { value: string; label: string }
       export type BannerProps = {
         actions?: Action[]
         offer?: Action
         options?: Choice[]
       }
       export function Banner(props: BannerProps) {}`,
    )

    expect(opaque).toEqual(['actions', 'offer'])
  })

  it('names a prop that takes two kinds of value, and leaves a choice list alone', () => {
    const { mixed } = read(
      'ToggleGroup',
      `type ValueProps<T> = { value?: T; onChange?: (value: T) => void }
       type Target = { href: string } | { href?: never }
       export type ToggleGroupProps = Target & { stop?: number | string | null; size?: 'sm' | 'md' } & (
         | ({ type?: 'single' } & ValueProps<string>)
         | ({ type: 'multiple' } & ValueProps<string[]>)
       )`,
    )

    expect(mixed).toEqual(['href', 'stop', 'value'])
  })

  it('names an optional choice with no starting value, through a type declared beside it', () => {
    const beside = parseSource(
      'markers.ts',
      `const MARKER_ICONS = { move: '<path/>', moon: '<path/>' } as const
       type MarkerIcon = keyof typeof MARKER_ICONS
       export type MarkerSpec = { shape: 'pin' | 'bubble'; icon?: MarkerIcon; color?: 'primary' | 'contrast' }`,
    )
    const { choices, required } = declaredProps(
      'MapMarker',
      parseSource(
        'MapMarker.tsx',
        `export type MapMarkerProps = MarkerSpec & { count?: number; label?: string }
         export function MapMarker({ shape, icon, color = 'primary' }: MapMarkerProps) {}`,
      ),
      SHARED,
      [beside],
    )

    // Never `color`, which starts at a value, nor `shape`, which every caller passes.
    expect(choices).toEqual({ icon: ['move', 'moon'] })
    expect(required).toEqual(['shape'])
  })
})
