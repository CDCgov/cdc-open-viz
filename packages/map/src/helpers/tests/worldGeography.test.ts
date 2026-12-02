import { describe, expect, it } from 'vitest'
import topology from '../../components/WorldMap/data/world-topo.json'
import { countryCoordinates } from '../../data/country-coordinates'
import worldBoundaries from '../../data/world-boundaries.json'
import { getWorldLocationUID } from '../addUIDs'
import { getWorldBubbleCoordinates } from '../bubblePlacement'
import { getCountriesPicked, getSupportedCountryOptions } from '../getCountriesPicked'
import { createNewMapConfig } from '../createNewMapConfig'
import { buildLocationOptions } from '../locationHighlighter'
import { normalizeTopoJsonProperties } from '../normalizeTopoJsonProperties'
import { validateWorldGeography, worldCityOptions, worldGeographyOptions } from '../worldGeography'

describe('world geography', () => {
  it('keeps the supported locations index in sync with the bundled geometry', () => {
    const objects = topology.objects as Record<string, (typeof topology.objects)[keyof typeof topology.objects]>
    const { geometries } = objects.countries ?? objects.Cove_World_Map_2026_corr ?? Object.values(objects)[0]
    const features = geometries.map(({ properties }) => normalizeTopoJsonProperties(properties))

    expect(worldBoundaries, 'Run node scripts/update-world-boundaries.mjs to refresh the index').toEqual(
      Object.fromEntries(features.map(({ iso, name }) => [iso || name, name]))
    )
    expect(getSupportedCountryOptions()).toContainEqual({ value: 'GUM', label: 'Guam' })
    expect(getSupportedCountryOptions()).toContainEqual({ value: 'ABW', label: 'Aruba' })
    expect(
      getSupportedCountryOptions()
        .map(({ value }) => value)
        .sort()
    ).toEqual(Object.keys(worldBoundaries).sort())
  })

  it('maps every advertised name, code, and alias to its boundary', () => {
    for (const { code, label, aliases } of worldGeographyOptions) {
      expect(getWorldLocationUID(code)).toBe(code)
      expect(getWorldLocationUID(label)).toBe(code)
      for (const alias of aliases) expect(getWorldLocationUID(alias)).toBe(code)
    }
    expect(worldGeographyOptions.find(({ code }) => code === 'TCD')?.aliases).toContain('Republic of Chad')
    expect(worldGeographyOptions.find(({ code }) => code === 'XKS')?.aliases).toContain('KOS')
  })

  it('maps every advertised city name to its marker identifier', () => {
    expect(worldCityOptions).toContainEqual({ label: 'Boston', searchTerms: ['BOSTON'] })
    for (const { label, searchTerms } of worldCityOptions) {
      expect(getWorldLocationUID(label)).toBe(searchTerms[0])
    }
  })

  it('retains bubble placement for legacy country identifiers mapped to a new boundary code', () => {
    expect(getWorldBubbleCoordinates('XKS')).toEqual(countryCoordinates.KOS)
    expect(getWorldBubbleCoordinates('SSD')).toEqual(countryCoordinates.SDS)
  })

  it.each([
    ['Kosovo', 'KOS'],
    ['Antarctica', 'Antarctica'],
    ['Alaska', 'Alaska'],
    ['South Sudan', 'SSD']
  ])('preserves the historical world geocode lookup for %s', (input, expected) => {
    expect(getWorldLocationUID(input, true)).toBe(expected)
  })

  it.each([
    ['Canada', 'CAN'],
    [' can ', 'CAN'],
    ['Kosovo', 'XKS'],
    ['KOS', 'XKS'],
    ['SDS', 'SSD'],
    ['Dhekelia', 'XXD'],
    ['Republic of Chad', 'TCD']
  ])('resolves %s to %s in the runtime and validator', (input, code) => {
    expect(getWorldLocationUID(input)).toBe(code)
    expect(validateWorldGeography([{ Country: input }], 'Country')).toEqual({
      matchedRows: 1,
      totalRows: 1,
      matches: [{ code, kind: 'boundary', rows: 1, values: [{ value: input, rows: 1 }] }],
      issues: []
    })
  })

  it('groups matched values by boundary and repeated issues by input', () => {
    const data = [
      { Country: 'CAN' },
      { Country: 'CAN' },
      { Country: 'Canada' },
      { Country: 'Atlantis' },
      { Country: 'Atlantis' },
      { Country: 'Andorra' },
      { Country: 'Boston' },
      { Country: { toString: null } },
      { Country: ' ' },
      {},
      null
    ]

    expect(validateWorldGeography(data, 'Country')).toEqual({
      matchedRows: 4,
      totalRows: 11,
      matches: [
        {
          code: 'CAN',
          kind: 'boundary',
          rows: 3,
          values: [
            { value: 'CAN', rows: 2 },
            { value: 'Canada', rows: 1 }
          ]
        },
        { code: 'BOSTON', kind: 'city', rows: 1, values: [{ value: 'Boston', rows: 1 }] }
      ],
      issues: [
        { value: 'Atlantis', reason: 'unknown', rows: 2 },
        { value: 'Andorra', reason: 'no-boundary', rows: 1 },
        { value: '(Invalid location value)', reason: 'unknown', rows: 1 },
        { value: '', reason: 'blank', rows: 3 }
      ]
    })
  })

  it('resolves older selections for the picker and for a highlighter restricted to selected countries', () => {
    const config = createNewMapConfig({
      general: {
        geoType: 'world',
        countriesPicked: [
          { iso: 'CA', name: 'Canada' },
          { iso: 'KOS', name: 'Kosovo' },
          { iso: 'XXD', name: 'Dhekelia' }
        ],
        hideUnselectedCountries: true
      }
    })

    expect(getCountriesPicked(config).map(({ iso }) => iso)).toEqual(['CAN', 'XKS', 'XXD'])
    expect(buildLocationOptions(config, { CAN: {}, XKS: {}, XXD: {}, USA: {} }).map(({ id }) => id)).toEqual([
      'CAN',
      'XXD',
      'XKS'
    ])
  })
})
