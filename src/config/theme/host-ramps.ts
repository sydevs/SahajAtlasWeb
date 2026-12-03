import { red, redDark, sand, sandDark } from '@radix-ui/colors'
import { colord, type Colord } from 'colord'

import {
  BRAND_ROLES,
  buildPalette,
  HOVER_STEP,
  PANEL_TEXT_RATIO,
  type PaletteRoles,
  readableOn,
  scaleHex,
  seedOrDefault,
  SOLID_STEP,
  type Step,
  SURFACE_RATIO,
  type ThemeMode,
} from './palette'

/**
 * The colour ramps rebuilt on a host page's own background, where the inline embed shows it
 * through. Every step is an opaque colour tuned against our white, so on a tinted page the pale
 * steps (`bg-gray-3`, `bg-primary-3`, the hovers) land on the page's own colour and vanish. Each
 * ramp moves by the CIELAB distance from our step 1 to the page; the neutral one takes the page's
 * tint as well, and a brand solid stays the tenant's colour while it still reads. The neutral text
 * steps stay our own black or white: the page's tint is for fills, never for text. Only a page a
 * gentle step from our own background gets here (`nearOwnBackground`); further out the fills grow
 * too strong, and the box takes its own background instead (`useHostSurface`).
 *
 * ⚠ The result must be `--color-*`: Tailwind resolves `--color-gray-3: var(--gray-3)` where `@theme`
 * declares it, so a `--gray-3` set lower down changes nothing.
 * ⚠ Its own module, so the Radix ramps it reads reach only the lazy inline chunk, not the eager
 * graph `pnpm size` budgets.
 */

type Ramp = Record<Step, Colord>

const STEPS = Array.from({ length: 12 }, (_, i) => (i + 1) as Step)

const radix = (scale: Record<string, string>, name: string): Ramp =>
  Object.fromEntries(STEPS.map((step) => [step, colord(scale[`${name}${step}`])])) as Ramp

const NEUTRAL: Record<ThemeMode, Ramp> = {
  light: radix(sand, 'sand'),
  dark: radix(sandDark, 'sand'),
}
const DANGER: Record<ThemeMode, Ramp> = { light: radix(red, 'red'), dark: radix(redDark, 'red') }

// The steps a text step must read on: step 11 on 1–3 is its common pairing (`palette.ts`).
const TEXT_ON = [1, 2, 3] as const

// The fills text sits on, hovered and pressed (`bg-primary-3 text-primary-11 hover:bg-primary-4
// active:bg-primary-5`), and so the steps pulled toward step 1 where our text would not read.
const FILL_STEPS = [2, 3, 4, 5] as const

type Shift = { l: number; a: number; b: number }

const NO_SHIFT: Shift = { l: 0, a: 0, b: 0 }

/** `color` moved by `shift` in CIELAB, lightness held to the visible range. */
const moved = (color: Colord, shift: Shift): Colord => {
  if (!shift.l && !shift.a && !shift.b) return color
  const { l, a, b } = color.toLab()

  return colord({ l: Math.min(100, Math.max(0, l + shift.l)), a: a + shift.a, b: b + shift.b })
}

/**
 * The nearest tone of `color` that reaches `ratio` on every colour of `on`, walking away from the
 * page: darker in light mode, lighter in dark. Unchanged where it already does. Measured on the hex
 * it will be written as, so rounding cannot take it back under. Where no tone does, the extreme:
 * on a mid-tone page in dark mode, white on step 3 can stop near 4:1.
 */
function readable(color: Colord, on: Colord[], ratio: number, mode: ThemeMode): Colord {
  const written = colord(color.toHex())

  if (on.every((under) => written.contrast(under) >= ratio)) return written
  const { a, b, l } = color.toLab()
  const direction = mode === 'dark' ? 1 : -1

  for (let at = l; at >= 0 && at <= 100; at += direction) {
    const tone = colord(colord({ l: at, a, b }).toHex())

    if (on.every((under) => tone.contrast(under) >= ratio)) return tone
  }

  return colord(mode === 'dark' ? '#ffffff' : '#000000')
}

/**
 * `out`'s fills pulled toward its step 1, by the least that lets `text` read on every one. On a
 * mid-tone page, white on a fill a dark ramp lifted above the page stops near 4:1; a subtler fill
 * keeps it at 4.5:1. Unchanged where it already reads, as on white, warm grey or a dark page.
 */
function fitFills(out: Ramp, text: Colord): void {
  const base = out[1].toLab()
  const fills = FILL_STEPS.map((step) => [step, out[step].toLab()] as const)

  for (let part = 20; part >= 0; part--) {
    const k = part / 20
    const pulled = fills.map(
      ([step, { l, a, b }]) =>
        [
          step,
          colord(
            colord({
              l: base.l + k * (l - base.l),
              a: base.a + k * (a - base.a),
              b: base.b + k * (b - base.b),
            }).toHex(),
          ),
        ] as const,
    )

    if (part === 0 || pulled.every(([, fill]) => text.contrast(fill) >= PANEL_TEXT_RATIO)) {
      for (const [step, fill] of pulled) out[step] = fill

      return
    }
  }
}

/**
 * `ramp` moved onto the page by `shift`, its text steps (11, 12) by `textShift` and corrected to
 * read on it, its fills held where `text` reads on them. With `solid`, steps 9 and 10 keep their
 * own tones unless 9 no longer clears the page.
 */
function onPage(
  ramp: Ramp,
  shift: Shift,
  page: Colord,
  mode: ThemeMode,
  { solid, textShift, text }: { solid: boolean; textShift: Shift; text: Colord },
): Ramp {
  const out = Object.fromEntries(
    STEPS.map((step) => [step, moved(ramp[step], step >= 11 ? textShift : shift)]),
  ) as Ramp

  fitFills(out, text)

  // `readable` walks lightness only, so an unshifted neutral step stays black, white or grey.
  out[11] = readable(
    out[11],
    TEXT_ON.map((step) => out[step]),
    PANEL_TEXT_RATIO,
    mode,
  )
  // Lightness clamps at 0 and 100, so a big shift can crowd step 12 against the page; an unshifted
  // one can sit close to a mid-tone page.
  out[12] = readable(out[12], [page], PANEL_TEXT_RATIO, mode)

  if (solid) {
    const nine = readable(ramp[SOLID_STEP], [page], SURFACE_RATIO, mode)
    const lift = nine.toLab().l - ramp[SOLID_STEP].toLab().l

    out[SOLID_STEP] = nine
    out[HOVER_STEP] = moved(ramp[HOVER_STEP], { l: lift, a: 0, b: 0 })
  }

  return out
}

const hex = (color: Colord) => color.toHex()

/**
 * The `--color-*` properties that repaint the inline box's ramps on `host`, the page colour behind
 * it (any colour colord parses), for `palette`'s brand roles in `mode`.
 */
export function hostRamps(
  host: string,
  palette: PaletteRoles,
  mode: ThemeMode,
): Record<string, string> {
  const page = colord(host)
  const base = NEUTRAL[mode][1].toLab()
  const to = page.toLab()
  const tint = { l: to.l - base.l, a: to.a - base.a, b: to.b - base.b }
  const lightness = { l: tint.l, a: 0, b: 0 }
  const vars: Record<string, string> = {}
  const write = (name: string, ramp: Ramp) => {
    for (const step of STEPS) vars[`--color-${name}-${step}`] = hex(ramp[step])
  }
  // A solid that moved to read on the page may need the other on-colour.
  const writeSolid = (name: string, ramp: Ramp) => {
    write(name, ramp)
    vars[`--color-${name}`] = hex(ramp[SOLID_STEP])
    vars[`--color-${name}-foreground`] = readableOn(hex(ramp[SOLID_STEP]))
  }

  // The page's tint is for fills; tinted text reads as the page's colour, not as black or white.
  // Our own body text, which `useHostSurface` has already found readable on the page.
  const text = NEUTRAL[mode][12]
  const neutral = onPage(NEUTRAL[mode], tint, page, mode, {
    solid: false,
    textShift: NO_SHIFT,
    text,
  })

  write('gray', neutral)
  vars['--color-foreground'] = hex(neutral[12])
  vars['--color-divider'] = hex(neutral[6])

  const solid = { solid: true, textShift: lightness, text }

  writeSolid('danger', onPage(DANGER[mode], lightness, page, mode, solid))

  // Every role, the defaults included: an unbranded embed's ramps sit on our white as much as a
  // tenant's do.
  const seeds = Object.fromEntries(
    BRAND_ROLES.map((role) => [role, seedOrDefault(role, palette[role])]),
  )
  const built = buildPalette(seeds, mode)

  for (const role of BRAND_ROLES) {
    const scale = built[role]?.scale

    if (!scale) continue

    const ours = Object.fromEntries(
      STEPS.map((step) => [step, colord(scaleHex(scale, step))]),
    ) as Ramp

    writeSolid(role, onPage(ours, lightness, page, mode, solid))
  }

  vars['--color-focus'] = vars['--color-primary']

  return vars
}
