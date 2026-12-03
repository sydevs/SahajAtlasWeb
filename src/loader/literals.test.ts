/**
 * Pins the values the loader duplicates against the widget's copies (#149).
 *
 * The loader must not import from the widget at runtime. That is what keeps a host's eager cost
 * at about 3 KiB instead of the whole widget, so a handful of values exist twice. Duplication
 * is only safe while something asserts the copies agree — this file does that. It is the same
 * arrangement `src/lib/scope.ts` and `scripts/postcss-scope-widget.test.ts` use across the
 * PostCSS boundary.
 *
 * Both sides get imported here, because the *spec* has no bundle to keep small. Note which
 * module the widget's element name comes from: `src/lib/element.ts`, a leaf, deliberately not
 * `Widget.tsx`. Importing that to read one string would drag mapbox-gl, vaul, and every eager
 * view into the node lane.
 */
import { describe, expect, it } from 'vitest'

import {
  ELEMENT_NAME as LOADER_ELEMENT_NAME,
  LEGACY_FRAGMENT as LOADER_LEGACY_FRAGMENT,
  legacyLoaderRoute,
  safeLoaderPath,
} from './literals'
import { ROUTE_PARAM as LOADER_ROUTE_PARAM, parseConfig } from './config'

import { attributeEnabled } from '@/config/attributes'
import { ELEMENT_NAME as WIDGET_ELEMENT_NAME } from '@/lib/element'
import { safePath } from '@/lib/shape'
import {
  LEGACY_FRAGMENT as WIDGET_LEGACY_FRAGMENT,
  ROUTE_PARAM as WIDGET_ROUTE_PARAM,
  routeFromLegacyFragment,
} from '@/lib/shape/routing'

describe('the loader/widget duplication pins', () => {
  it('agrees on the custom element name', () => {
    expect(LOADER_ELEMENT_NAME).toBe(WIDGET_ELEMENT_NAME)
  })

  // The element name is also a published contract. It appears in `docs/embedding.md`, and a
  // Wix Custom Element is configured by typing it into an editor field. Pinning the literal
  // means a rename must be a deliberate act in three places, not a refactor in one.
  it('is still `sahaj-atlas`', () => {
    expect(WIDGET_ELEMENT_NAME).toBe('sahaj-atlas')
  })

  // The widget writes the route into this parameter and the loader reads it back off the same
  // page URL, to tell a deep link from a host's default view. Drifted, nothing throws: the
  // loader stops seeing a link the widget wrote, so it mounts lazily and opens nothing.
  it('agrees on the route parameter', () => {
    expect(LOADER_ROUTE_PARAM).toBe(WIDGET_ROUTE_PARAM)
  })

  it('agrees on the old link prefix', () => {
    expect(LOADER_LEGACY_FRAGMENT.source).toBe(WIDGET_LEGACY_FRAGMENT.source)
  })

  // The loader mounts eagerly on a link the widget will honour. One that only the loader
  // accepted would auto-open the widget onto a route it then refused.
  describe('legacyLoaderRoute accepts exactly the links routeFromLegacyFragment does', () => {
    it.each([
      '#!/gb/london',
      '#/!/gb/london',
      '#/!//evil.example',
      '#/!',
      '#!/search?q=London%2C%20UK&center=-0.12,51.5',
      '#!/',
      '#/!/',
      '#!/?x',
      '#!/be/li%C3%A8ge',
      '#!/%2F%2Fevil.example',
      '#!/%5Cevil.example',
      '#!/%09/evil.example',
      '#!//evil.example',
      '#!/\\evil.example',
      '#!/\t/evil.example',
      '#!',
      '#!gb',
      '#respond',
      '',
    ])('agrees on %j', (hash) => {
      expect(legacyLoaderRoute(hash) !== undefined).toBe(
        routeFromLegacyFragment(hash) !== undefined,
      )
    })
  })

  describe('safeLoaderPath matches safePath', () => {
    // Every case `safePath`'s docblock argues for, plus the ordinary ones. The three that are
    // easy to lose in a "simplification" are the backslash and the TAB, LF, and CR trio. The
    // WHATWG URL parser strips those before parsing, so it reads `/<TAB>/evil.example` as
    // `//evil.example`. That would walk straight through a check that only looked at the
    // character after the leading slash. #100 found exactly that shape passing.
    const cases = [
      '/map',
      '/gb/london/507',
      '/',
      '//evil.example',
      '/\\evil.example',
      '/\t/evil.example',
      '/\n/evil.example',
      '/\r/evil.example',
      '/\t\\evil.example',
      'https://evil.example',
      '//',
      'javascript:alert(1)',
      'relative',
      '',
      ' /map',
    ]

    it.each(cases)('agrees on %j', (value) => {
      expect(safeLoaderPath(value)).toBe(safePath(value))
    })

    it.each([null, undefined])('agrees on %s', (value) => {
      expect(safeLoaderPath(value)).toBe(safePath(value))
    })
  })

  describe('the false/0 rule matches attributeEnabled', () => {
    // The loader parses booleans off the query string, and the widget's helper reads them off
    // an attribute. The RULE must still be one rule: only these two spellings disable, and
    // anything else leaves the feature on. This test asserts the rule through `parseConfig`,
    // not against an exported internal, so it pins the path that actually runs.
    const values = ['false', '0', 'no', 'off', 'FALSE', 'True', 'true', '1', '', 'yes']

    it.each(values)('agrees on %j', (value) => {
      const viaLoader = parseConfig(`https://atlas.example/auto.js?map=${value}`).map

      expect(viaLoader).toBe(attributeEnabled(value))
    })
  })
})
