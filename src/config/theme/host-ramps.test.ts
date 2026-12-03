import { sand, sandDark } from '@radix-ui/colors'
import { colord, extend } from 'colord'
import a11yPlugin from 'colord/plugins/a11y'
import labPlugin from 'colord/plugins/lab'
import { describe, expect, it } from 'vitest'

import { hostRamps } from './host-ramps'
import { DEFAULT_SEEDS, buildScale, scaleHex } from './palette'

extend([a11yPlugin, labPlugin])

const WARM_GREY = '#f4f2ee'
const DARK = '#16181d'
const TEAL = '#1e6c71'

const lightness = (hex: string) => colord(hex).toLab().l

describe('hostRamps', () => {
  it('puts the neutral ramp’s step 1 on the page itself', () => {
    expect(hostRamps(WARM_GREY, {}, 'light')['--color-gray-1']).toBe(WARM_GREY)
    expect(hostRamps(DARK, {}, 'dark')['--color-gray-1']).toBe(DARK)
  })

  it('keeps each fill as far from a tinted page as it sat from our own white', () => {
    const vars = hostRamps(WARM_GREY, {}, 'light')
    const page = lightness(WARM_GREY)

    for (const step of [3, 4, 5]) {
      const ours = lightness(sand.sand1) - lightness(sand[`sand${step}` as keyof typeof sand])

      expect(page - lightness(vars[`--color-gray-${step}`])).toBeCloseTo(ours, 0)
    }

    const primary = buildScale(DEFAULT_SEEDS.primary, 'light')
    const brandGap = lightness(scaleHex(primary, 1)) - lightness(scaleHex(primary, 3))
    const shifted = lightness(vars['--color-primary-1']) - lightness(vars['--color-primary-3'])

    expect(shifted).toBeCloseTo(brandGap, 0)
  })

  it('leaves our ramps where they are on a page that is our own white', () => {
    const vars = hostRamps('#ffffff', {}, 'light')

    expect(colord(vars['--color-gray-3']).delta(sand.sand3)).toBeLessThan(0.02)
    expect(vars['--color-primary']).toBe(scaleHex(buildScale(DEFAULT_SEEDS.primary, 'light'), 9))
  })

  it.each([
    [WARM_GREY, 'light', [1, 2, 3]],
    [DARK, 'dark', [1, 2, 3]],
    [TEAL, 'dark', [1, 2, 3]],
  ] as const)('keeps text and solids legible on %s (%s)', (page, mode, textOn) => {
    const vars = hostRamps(page, { primary: '#7c3aed' }, mode)

    for (const name of ['gray', 'primary', 'secondary', 'contrast', 'danger']) {
      for (const under of textOn) {
        expect(
          colord(vars[`--color-${name}-11`]).contrast(vars[`--color-${name}-${under}`]),
        ).toBeGreaterThanOrEqual(4.5)
      }
    }

    for (const name of ['primary', 'secondary', 'contrast', 'danger']) {
      expect(colord(vars[`--color-${name}`]).contrast(page)).toBeGreaterThanOrEqual(3)
    }

    expect(colord(vars['--color-foreground']).contrast(page)).toBeGreaterThanOrEqual(4.5)
    // Our text on every fill it sits on, resting, hovered and pressed.
    for (const name of ['gray', 'primary', 'secondary', 'contrast', 'danger']) {
      for (const fill of [2, 3, 4, 5]) {
        expect(
          colord(vars['--color-foreground']).contrast(vars[`--color-${name}-${fill}`]),
        ).toBeGreaterThanOrEqual(4.5)
      }
    }
    expect(
      colord(vars['--color-danger-foreground']).contrast(vars['--color-danger']),
    ).toBeGreaterThanOrEqual(4.5)

    expect(
      colord(vars['--color-primary-foreground']).contrast(vars['--color-primary']),
    ).toBeGreaterThanOrEqual(
      colord(vars['--color-primary-foreground'] === '#000000' ? '#ffffff' : '#000000').contrast(
        vars['--color-primary'],
      ),
    )
  })

  it.each([
    [WARM_GREY, 'light', sand.sand12],
    [DARK, 'dark', sandDark.sand12],
    [TEAL, 'dark', sandDark.sand12],
  ] as const)('keeps our own untinted text on %s (%s)', (page, mode, ours) => {
    const vars = hostRamps(page, {}, mode)

    expect(vars['--color-foreground']).toBe(ours)
    expect(vars['--color-gray-12']).toBe(ours)
    // Muted text may darken or lighten to read, but takes none of the page's hue.
    const { a, b } = colord(vars['--color-gray-11']).toLab()

    expect(Math.hypot(a, b)).toBeLessThan(5)
  })

  it('moves the dark ramps lighter on a page lighter than our own dark background', () => {
    const vars = hostRamps(TEAL, {}, 'dark')

    expect(lightness(vars['--color-gray-3'])).toBeGreaterThan(lightness(sandDark.sand3))
  })
})
