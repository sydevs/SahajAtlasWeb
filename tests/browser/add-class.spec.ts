import a11y from '../../src/config/a11y/en.json' with { type: 'json' }
import { DECLARED_ENGLISH as en } from '../../src/config/translations'

import { atlasRoute, copy, expect, hostPage, rendered, test, widget } from './fixtures'

// The two ways into the add-a-class flow (#147): the row that ends every list, and the expanded
// map's button on a computer. Inline, the flow takes the page's place in the column; over the
// expanded map it opens as a panel over the page, which stays.

const COUNTRY = 'United Kingdom'
const row = copy(en.countries.add_class_in, { place: COUNTRY })
const backTo = copy(en.common.chrome.back_to, { title: COUNTRY })

test.describe('on a computer', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test("inline, the place's row opens the flow in the column, and Back returns to the place", async ({
    page,
  }) => {
    await page.goto(hostPage('full-map.html', '/gb'))

    const atlas = widget(page)

    // The inline map carries no button of its own: the list's row is the way in.
    await expect(atlas.getByRole('link', { name: new RegExp(`^${row}`) })).toBeAttached()
    await expect(atlas.getByRole('button', { name: row, exact: true })).toHaveCount(0)

    await atlas.getByRole('link', { name: new RegExp(`^${row}`) }).click()
    await expect.poll(() => atlasRoute(page)).toBe('/gb/add')

    // In the column itself, not a panel over it.
    await expect(atlas.getByText(en.submit.where.type_label, { exact: true })).toBeVisible()
    await expect(atlas.getByRole('dialog', { name: en.submit.chrome.title_add })).toHaveCount(0)

    await atlas.getByRole('button', { name: backTo, exact: true }).click()
    await expect.poll(() => atlasRoute(page)).toBe('/gb')
  })

  test("the expanded map's button opens the flow over the place, and the X closes it back", async ({
    page,
  }) => {
    await page.goto(hostPage('full-map.html', '/gb'))
    await widget(page).getByRole('button', { name: en.countries.expand_map, exact: true }).click()

    const atlas = widget(page).getByRole('dialog', { name: a11y.common.expanded_map, exact: true })
    const button = atlas.getByRole('button', { name: row, exact: true })

    await button.click()
    await expect.poll(() => atlasRoute(page)).toBe('/gb/add')

    const panel = atlas.getByRole('dialog', { name: en.submit.chrome.title_add })

    // The Place step opens on its first question; the panel's own title is the step's heading.
    await expect(panel.getByText(en.submit.where.type_label, { exact: true })).toBeVisible()
    // The page it opened over is still the base sheet's.
    await expect(atlas.getByRole('heading', { name: COUNTRY, exact: true })).toBeVisible()
    await expect(button).toHaveCount(0)

    await panel.getByRole('button', { name: en.common.chrome.close }).click()
    await expect.poll(() => atlasRoute(page)).toBe('/gb')
    await expect(button).toBeVisible()
  })
})

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 } })

  test("has no map button, and the place's list ends with the way in", async ({ page }) => {
    await page.goto(hostPage('full-map.html', '/gb'))

    const atlas = widget(page)
    const link = atlas.getByRole('link', { name: new RegExp(`^${row}`) })

    await expect(link).toBeAttached()
    await expect(atlas.getByRole('button', { name: row, exact: true })).toHaveCount(0)

    await link.click()
    await expect.poll(() => atlasRoute(page)).toBe('/gb/add')
    await expect(atlas.getByText(en.submit.where.type_label, { exact: true })).toBeVisible()
  })
})

/**
 * Every Mapbox origin `docs/embedding.md`'s CSP table allows a map-less embed, so a hostname
 * outside it is a row no host was ever told to write. ⚠ The second one is the map's telemetry,
 * which arrives too late for a scenario that stops at the pick — assert it only where one runs on.
 */
const MAPLESS_ORIGINS = ['api.mapbox.com', 'events.mapbox.com']

// That table promises a `map=false` host no Mapbox request at all until a visitor opens the
// add-a-class flow — then the address search, and a map for the venue's pin once an address is
// picked. Nothing but a browser holds any of it: the geocoder is a custom element the views mount
// whatever `hasMap` says, and the pin's map is a real one.
test.describe('on a map-less embed', () => {
  test('asks Mapbox nothing until a visitor types an address', async ({ page }) => {
    const mapbox: string[] = []
    const settled = rendered(page)

    page.on('request', (request) => {
      const { hostname } = new URL(request.url())

      if (hostname === 'mapbox.com' || hostname.endsWith('.mapbox.com')) mapbox.push(request.url())
    })
    await page.goto(hostPage('sidebar-mapless.html', '/add'))

    const atlas = widget(page)
    const address = atlas.getByPlaceholder(en.submit.where.address_placeholder)

    await expect(atlas.getByText(en.submit.where.type_label, { exact: true })).toBeVisible()
    await expect(address).toBeVisible()
    await expect(atlas.locator('canvas')).toHaveCount(0)
    await settled

    expect(mapbox, 'the panel opened without asking Mapbox anything').toEqual([])

    await address.fill('17 Ramsden Road')
    await expect(atlas.getByRole('option', { name: '17 Ramsden Road' })).toBeVisible()

    expect(
      mapbox.filter((url) => new URL(url).pathname.startsWith('/search/geocode/')),
      'the address search is what reached Mapbox',
    ).not.toEqual([])
    expect([...new Set(mapbox.map((url) => new URL(url).hostname))]).toEqual(['api.mapbox.com'])
  })

  // Buildings reach the geocoder's own list through `componentOptions.customSearch`, a property
  // of the custom element itself (#587). Nothing but a browser holds this: a unit spec has to
  // stand the element in, so only here is the real one asked to merge and render our features,
  // and only here does a pick travel its listbox, its retrieve and our lookup end to end.
  test('offers a building, and stores the street address it resolves to', async ({ page }) => {
    const mapbox: string[] = []

    page.on('request', (request) => {
      if (new URL(request.url()).hostname.endsWith('.mapbox.com')) mapbox.push(request.url())
    })
    await page.goto(hostPage('sidebar-mapless.html', '/add'))

    const atlas = widget(page)
    const address = atlas.getByPlaceholder(en.submit.where.address_placeholder)

    await expect(address).toBeVisible()
    await address.fill('Balham Library')

    // Drawn from the suggestion's own `name`, in the geocoder's one list beside the addresses.
    const building = atlas.getByRole('option', { name: /Balham Library/ })

    await expect(building).toBeVisible()
    // By the keyboard, not a click: a building sits in the geocoder's own listbox, so its arrow
    // keys and Enter must reach one exactly as they reach an address.
    await address.press('ArrowDown')
    await expect(building).toHaveAttribute('aria-selected', 'true')
    await address.press('Enter')

    // The card reads the STREET ADDRESS, never the building: Mapbox allows storing only what a
    // permanent Geocoding lookup answered. Read off the address field itself, since the listing's
    // preview below repeats the address under the building, as the class page will (#645).
    await expect(
      atlas
        .getByRole('group', { name: en.submit.where.venue_address_label })
        .getByText('Ramsden Road, London SW12, United Kingdom'),
    ).toBeVisible()
    // The name the visitor picked it by fills "Name of the building", which they can still edit
    // (owner decision, #601).
    await expect(atlas.getByLabel(new RegExp(en.submit.where.venue_name_label))).toHaveValue(
      'Balham Library',
    )

    // The typed search is permanent already, so the pick's own lookups are the ones asking for
    // the building's own address text rather than for what the visitor typed. Two here, because
    // Mapbox knows this library's address line as its name, so only the street answers (#696) —
    // the count is what the pick does today, not a contract a cheaper path would break.
    const picked = mapbox
      .map((url) => new URL(url))
      .filter(
        (url) =>
          url.pathname.startsWith('/search/geocode/v6/') &&
          url.searchParams.get('q')?.includes('SW12 9BS'),
      )

    expect(picked.map((url) => url.searchParams.get('types'))).toEqual(['address', 'street'])
    expect(picked.map((url) => url.searchParams.get('permanent'))).toEqual(['true', 'true'])
    // The street is asked for by its own name, which `full_address` does not carry.
    expect(picked[1].searchParams.get('q')).toBe('Ramsden Rd, London SW12 9BS, United Kingdom')

    // One session token covers the whole focus-to-pick, which is how Search Box is billed.
    const sessions = mapbox
      .filter((url) => new URL(url).pathname.startsWith('/search/searchbox/v1/'))
      .map((url) => new URL(url).searchParams.get('session_token'))

    expect(sessions.length).toBeGreaterThan(0)
    expect([...new Set(sessions)]).toHaveLength(1)
    // ⚠ Mapbox allows storing nothing a Search Box request answered, so the pick retrieves
    // nothing and the stored point is Geocoding's until the visitor moves the pin (#634).
    expect(mapbox.filter((url) => new URL(url).pathname.includes('/retrieve/'))).toEqual([])
    // What this guards is a THIRD origin arriving unannounced; the pick's own map reaches the
    // second only later, which the scenario below holds.
    expect(
      [...new Set(mapbox.map((url) => new URL(url).hostname))].filter(
        (host) => !MAPLESS_ORIGINS.includes(host),
      ),
    ).toEqual([])
  })

  // The pin under the picked address (#634): the point the visitor places is the one stored, and
  // it is placeable without a pointer. Only a browser holds any of it — a real map, a real drag
  // target, and the arrow keys reaching the pin rather than scrolling the panel.
  test('places the pin by keyboard, and submits the point it was moved to', async ({ page }) => {
    const mapbox: string[] = []

    page.on('request', (request) => {
      if (new URL(request.url()).hostname.endsWith('.mapbox.com')) mapbox.push(request.url())
    })
    await page.goto(hostPage('sidebar-mapless.html', '/add'))

    const atlas = widget(page)

    await atlas.getByPlaceholder(en.submit.where.address_placeholder).fill('Balham Library')
    await expect(atlas.getByRole('option', { name: /Balham Library/ })).toBeVisible()
    await atlas.getByPlaceholder(en.submit.where.address_placeholder).press('ArrowDown')
    await atlas.getByPlaceholder(en.submit.where.address_placeholder).press('Enter')

    const pin = atlas.getByRole('button', { name: a11y.submit.move_pin, exact: true })

    // The map under the picked card, drawn for real: the pin is on a canvas, not a picture of one.
    await expect(pin).toBeVisible()
    await expect(atlas.locator('canvas.mapboxgl-canvas')).toBeVisible()
    await expect(atlas.getByText(en.submit.where.pin_help)).toBeVisible()

    await pin.focus()
    for (let press = 0; press < 5; press += 1) await pin.press('ArrowUp')

    const spoken = atlas.locator('[role="status"]', { hasText: 'Pin moved' })

    await expect(spoken).toBeVisible()

    const [latitude, longitude] = ((await spoken.textContent()) ?? '')
      .match(/-?\d+\.\d+/g)!
      .map(Number)

    // North of where Geocoding placed the address, which is where the pin started.
    expect(longitude).toBeCloseTo(-0.1521, 4)
    expect(latitude).toBeGreaterThan(51.4448)

    // The shortest schedule the flow accepts: one class, on a date it cannot read as past.
    const continueOn = atlas.getByRole('button', { name: en.submit.chrome.continue, exact: true })

    await continueOn.click()
    await atlas.getByRole('radio', { name: new RegExp(en.submit.when.once) }).click()
    await atlas
      .getByLabel(en.submit.when.date, { exact: true })
      .fill(`${new Date().getUTCFullYear() + 1}-06-15`)
    await atlas.getByLabel(en.submit.when.start_time, { exact: true }).fill('19:00')
    await continueOn.click()
    await continueOn.click()
    await expect(atlas.getByText(en.submit.review.title, { exact: true })).toBeVisible()
    await atlas.getByLabel(en.submit.review.sender_email_label).fill('ada@example.org')

    const send = atlas.getByRole('button', { name: en.submit.review.send, exact: true })

    await expect(send).toBeEnabled()

    const sent = page.waitForRequest(
      (request) => request.method() === 'POST' && request.url().includes('/user-submissions'),
    )

    await send.click()

    const address = (await sent).postDataJSON().proposed.address

    // The point is the visitor's, to the metre the readback spoke; the address text and every id
    // are Geocoding's, untouched.
    expect(address.latitude).toBeCloseTo(latitude, 4)
    expect(address.longitude).toBeCloseTo(longitude, 4)
    expect(address).toMatchObject({
      street: 'Ramsden Road',
      city: 'London',
      postCode: 'SW12',
      mapboxId: 'dXJuOm1ieHN0cjo5OTk5',
    })

    // Drawing this map is what added the second origin to a map-less host's CSP table, so the
    // telemetry is part of the contract rather than an accident of the library.
    const hosts = [...new Set(mapbox.map((url) => new URL(url).hostname))]

    expect(hosts.filter((host) => !MAPLESS_ORIGINS.includes(host))).toEqual([])
    expect(hosts).toContain('events.mapbox.com')
  })
})
