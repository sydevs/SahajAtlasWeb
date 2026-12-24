import type { Meta, StoryObj } from '@storybook/react-vite'

/**
 * The colours, type sizes and spacing every component is built from. Each page draws the live
 * tokens of `src/styles/globals.css`, so it shows what the widget would paint under the theme and
 * brand palette chosen in the toolbar, and cannot fall behind the sheet.
 */
const meta = {
  // The one written title: this file documents no component, so no folder names it.
  title: 'Foundations',
  tags: ['!autodocs', '!manifest'],
  parameters: { layout: 'padded', controls: { disable: true } },
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

const STEPS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] as const

// The ramps as `globals.css` declares them: brand roles hold HSL channels, the others a colour.
const RAMPS = [
  { name: 'gray', color: (step: number) => `var(--gray-${step})` },
  { name: 'primary', color: (step: number) => `hsl(var(--primary-${step}))` },
  { name: 'secondary', color: (step: number) => `hsl(var(--secondary-${step}))` },
  { name: 'contrast', color: (step: number) => `hsl(var(--contrast-${step}))` },
  { name: 'danger', color: (step: number) => `var(--red-${step})` },
]

/** Twelve steps a role: 1–2 backgrounds, 3–5 fills, 6–8 borders, 9–10 solids, 11–12 text. */
export const Colours: Story = {
  render: () => (
    <table className="border-separate border-spacing-1 text-xs">
      <thead>
        <tr>
          <td />
          {STEPS.map((step) => (
            <th key={step} className="font-normal text-gray-11">
              {step}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {RAMPS.map(({ name, color }) => (
          <tr key={name}>
            <th className="pr-3 text-left font-semibold">{name}</th>
            {STEPS.map((step) => (
              <td key={step}>
                <div
                  className="size-10 rounded-lg border border-divider"
                  style={{ backgroundColor: color(step) }}
                />
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  ),
}

const SIZES = [
  ['text-2xl', 'A view title'],
  ['text-xl', 'A section heading'],
  ['text-lg', 'A row title'],
  ['text-base', 'Body text'],
  ['text-sm', 'Secondary text'],
  ['text-xs', 'Captions and chips'],
] as const

/** The six sizes. Each carries its own line height, and the three largest their weight. */
export const Type: Story = {
  render: () => (
    <dl className="grid grid-cols-[auto_1fr] items-baseline gap-x-6 gap-y-3">
      {SIZES.map(([size, use]) => (
        <div key={size} className="contents">
          <dt className="text-xs text-gray-11">{size}</dt>
          <dd className={size}>{use}</dd>
        </div>
      ))}
    </dl>
  ),
}

const SPACES = [1, 2, 3, 4, 6, 8, 12, 16] as const

/** Spacing counts in steps of `--spacing`, and a corner is `rounded-lg` or `rounded-2xl`. */
export const Spacing: Story = {
  render: () => (
    <div className="flex flex-col gap-8">
      <dl className="grid grid-cols-[auto_1fr] items-center gap-x-6 gap-y-2">
        {SPACES.map((space) => (
          <div key={space} className="contents">
            <dt className="text-xs text-gray-11">{space}</dt>
            <dd>
              <div
                className="h-3 bg-primary"
                style={{ width: `calc(var(--spacing) * ${space})` }}
              />
            </dd>
          </div>
        ))}
        <dt className="text-xs text-gray-11">gutter</dt>
        <dd>
          <div className="h-3 w-gutter bg-primary" />
        </dd>
      </dl>
      <div className="flex gap-4 text-xs text-gray-11">
        <div className="grid size-24 place-items-center rounded-lg border border-divider">
          rounded-lg
        </div>
        <div className="grid size-24 place-items-center rounded-2xl border border-divider">
          rounded-2xl
        </div>
      </div>
    </div>
  ),
}
