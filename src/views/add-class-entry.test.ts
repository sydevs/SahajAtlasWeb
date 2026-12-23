import { describe, expect, it } from 'vitest'

import { readRepoSource } from '@/test-support/repo-source'

// The wiring half, as `DynamicEventsList.test.ts` reads it: each list mounts behind a suspense
// read and a map, and the defect worth catching is a list that stops offering the add-a-class
// flow, or offers it without its place. Comments and whitespace are stripped first, so a
// comment naming the call cannot satisfy it.
const wiring = (path: string) =>
  readRepoSource(path)
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/.*$/gm, '$1')
    .replace(/\s+/g, '')

describe('the add-a-class entry', () => {
  it('ends the world list with the row, naming no place', () => {
    const view = wiring('src/views/CountriesView/CountriesView.tsx')

    expect(view).toContain('constaddClass=useAddClassLink()')
    expect(view).toContain('<ListItem{...addClass}')
  })

  // The matching classes name the place page listing them, and the search's results name none.
  it('ends the matching classes with the row for the place listing them, if any', () => {
    const list = wiring('src/components/organisms/EventsList/DynamicEventsList.tsx')

    expect(list).toContain('constaddClass=useAddClassLink(place)')
    expect(list).toContain('<ListItem{...addClass}')
    expect(wiring('src/views/RegionView/RegionView.tsx')).toContain(
      '<MatchingClassesnear={region.center}place={{slug,path:region.path}}/>',
    )
  })

  it("ends a place's list with the row for that place, so the search starts near it", () => {
    const view = wiring('src/views/RegionView/RegionView.tsx')

    expect(view).toContain('constaddClass=useAddClassLink({slug,path:region.path})')
    expect(view).toContain('<ListItem{...addClass}')
  })

  it('offers a correction on a class page, and the class page no other report', () => {
    expect(wiring('src/components/organisms/EventDetails/ReportDetailsLink.tsx')).toContain(
      "href={correctionPath(basePath)}><Flagaria-hiddensize={16}/>{t('correction.chrome.title')}",
    )
    expect(wiring('src/views/EventView/EventView.tsx')).toContain(
      '<ReportDetailsLinkbasePath={basePath}/>',
    )
    expect(wiring('src/components/organisms/EventDetails/EventShareAndReport.tsx')).toContain(
      '<ReportDetailsLinkbasePath={basePath}/>',
    )
    expect(wiring('src/components/organisms/EventDetails/EventShareAndReport.tsx')).not.toContain(
      'openReport',
    )
  })

  it("puts the map's button among its controls, and keeps it off the inline map", () => {
    expect(wiring('src/components/organisms/Mapbox/Map.tsx')).toContain(
      '{addClass&&<AddClassControl/>}',
    )
    expect(wiring('src/views/InlineEmbedView/InlineEmbedView.tsx')).toContain(
      '<MapLayerinBoxaction={<ExpandButton/>}addClass={false}',
    )
  })
})
