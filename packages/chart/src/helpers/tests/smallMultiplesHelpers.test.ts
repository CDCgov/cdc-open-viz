import { scaleOrdinal } from '@visx/scale'
import { describe, expect, it } from 'vitest'
import {
  applyTileOrder,
  createTileColorScale,
  getTileKeys,
  getTileDisplayTitle,
  getTileTitleTemplate,
  processTileTitle,
  getTileData
} from '../smallMultiplesHelpers'
import { ChartConfig } from '../../types/ChartConfig'

const buildConfig = (overrides: Partial<ChartConfig> = {}): ChartConfig =>
  ({
    visualizationType: 'Line',
    visualizationSubType: 'regular',
    general: {
      palette: {
        customColors: ['#111111', '#222222'],
        colorAssignmentMode: 'ordered'
      }
    },
    legend: {},
    smallMultiples: {
      mode: 'by-series',
      colorMode: 'same'
    },
    series: [
      { dataKey: 'series_a', name: 'Series A', type: 'Line' },
      { dataKey: 'series_b', name: 'Series B', type: 'Line' }
    ],
    runtime: {
      seriesKeys: ['series_a', 'series_b'],
      seriesLabels: {
        series_a: 'Series A',
        series_b: 'Series B'
      },
      seriesLabelsAll: ['Series A', 'Series B']
    },
    ...overrides
  } as ChartConfig)

describe('smallMultiplesHelpers createTileColorScale', () => {
  it('uses the same first color for by-series tiles in same color mode by default', () => {
    const colorScale = scaleOrdinal({
      domain: ['Series A', 'Series B'],
      range: ['#111111', '#222222'],
      unknown: null
    })

    const tileScale = createTileColorScale(
      { mode: 'by-series', seriesKey: 'series_b' },
      buildConfig(),
      colorScale,
      1,
      2
    )

    expect(tileScale('Series A')).toBe('#111111')
    expect(tileScale('Series B')).toBe('#111111')
  })

  it('lets by-value assignments override same color mode for by-series tiles', () => {
    const colorScale = scaleOrdinal({
      domain: ['Series A', 'Series B'],
      range: ['#aa0000', '#00bb00'],
      unknown: null
    })
    const config = buildConfig({
      general: {
        palette: {
          customColors: ['#111111', '#222222'],
          colorAssignmentMode: 'by-value',
          colorAssignments: [{ key: 'series_b', color: '#00bb00' }]
        }
      } as any
    })

    const tileScale = createTileColorScale({ mode: 'by-series', seriesKey: 'series_b' }, config, colorScale, 1, 2)

    expect(tileScale('Series A')).toBe('#aa0000')
    expect(tileScale('Series B')).toBe('#00bb00')
  })

  it('ignores stale by-value assignments when deciding whether to override same color mode', () => {
    const colorScale = scaleOrdinal({
      domain: ['Series A', 'Series B'],
      range: ['#aa0000', '#00bb00'],
      unknown: null
    })
    const config = buildConfig({
      general: {
        palette: {
          customColors: ['#111111', '#222222'],
          colorAssignmentMode: 'by-value',
          colorAssignments: [{ key: 'removed_series', color: '#00bb00' }]
        }
      } as any
    })

    const tileScale = createTileColorScale({ mode: 'by-series', seriesKey: 'series_b' }, config, colorScale, 1, 2)

    expect(tileScale('Series A')).toBe('#aa0000')
    expect(tileScale('Series B')).toBe('#aa0000')
  })
})

describe('smallMultiplesHelpers tile ordering', () => {
  it('sorts by-column tile keys in numeric-aware order', () => {
    const config = buildConfig({
      smallMultiples: {
        mode: 'by-column',
        tileColumn: 'Week'
      }
    })
    const data = [{ Week: '10' }, { Week: '2' }, { Week: '1' }, { Week: '20' }, { Week: '3' }, { Week: null }]

    expect(getTileKeys(config, data)).toEqual(['1', '2', '3', '10', '20'])
  })

  it('uses numeric-aware order when sorting tile display titles', () => {
    const config = buildConfig({
      smallMultiples: {
        mode: 'by-column',
        tileColumn: 'Week',
        tileTitles: {
          '1': 'Week 1',
          '2': 'Week 2',
          '10': 'Week 10'
        }
      }
    })
    const tileItems = [
      { mode: 'by-column', tileValue: '10', key: '10' },
      { mode: 'by-column', tileValue: '2', key: '2' },
      { mode: 'by-column', tileValue: '1', key: '1' }
    ]

    expect(applyTileOrder(tileItems, 'asc', [], config).map(item => item.tileValue)).toEqual(['1', '2', '10'])
    expect(applyTileOrder(tileItems, 'desc', [], config).map(item => item.tileValue)).toEqual(['10', '2', '1'])
  })
})

describe('small multiple title templates', () => {
  const variable = { name: 'value', tag: '{{value}}', columnName: 'Value', conditions: [] }
  it.each([undefined, null, 3, {}])('defaults invalid template %j', titleTemplate => {
    const config = buildConfig({ smallMultiples: { titleTemplate } as any })
    expect(getTileTitleTemplate(config)).toBe('{{tileTitle}}')
    expect(processTileTitle(config, 'Series A', [])).toBe('Series A')
  })
  it.each(['', '   '])('preserves blank template %j across JSON reload', titleTemplate => {
    const config = JSON.parse(JSON.stringify(buildConfig({ smallMultiples: { titleTemplate } })))
    expect(getTileTitleTemplate(config)).toBe(titleTemplate)
    expect(processTileTitle(config, 'Series A', [])).toBe(titleTemplate)
  })
  it('formats the existing override without changing its literal contents', () => {
    const config = buildConfig({
      smallMultiples: {
        mode: 'by-column',
        tileTitles: { CA: 'California' },
        titleTemplate: '<b>{{tileTitle}}</b><br>Cases'
      }
    })
    const title = getTileDisplayTitle('by-column', undefined, 'CA', 'CA', config)
    expect(processTileTitle(config, title, [])).toBe('<b>California</b><br>Cases')
  })
  it('uses live series names and falls back to the series key', () => {
    const config = buildConfig()
    config.series[0].name = 'Renamed'
    expect(
      processTileTitle(config, getTileDisplayTitle('by-series', 'series_a', undefined, 'series_a', config), [])
    ).toBe('Renamed')
    config.series[0].name = ''
    expect(getTileDisplayTitle('by-series', 'series_a', undefined, 'series_a', config)).toBe('series_a')
  })
  it.each([false, true])('keeps built-in labels literal and reserved with markup enabled=%s', enableMarkupVariables => {
    const config = buildConfig({
      enableMarkupVariables,
      markupVariables: [variable, { ...variable, tag: '{{tileTitle}}' }],
      smallMultiples: { titleTemplate: '{{tileTitle}} / {{tileTitle}}' }
    })
    expect(processTileTitle(config, '<b>A & B</b>{{value}} $&', [{ Value: 'wrong' }])).toBe(
      '&lt;b&gt;A &amp; B&lt;/b&gt;{{value}} $&amp; / &lt;b&gt;A &amp; B&lt;/b&gt;{{value}} $&amp;'
    )
  })
  it('scopes configured variables to each column tile and honors the toggle', () => {
    const config = buildConfig({
      enableMarkupVariables: true,
      markupVariables: [variable],
      smallMultiples: { titleTemplate: '{{tileTitle}}: {{value}} {{unknown}}' }
    })
    const data = [
      { State: 'CA', Value: '10' },
      { State: 'NY', Value: '20' }
    ]
    const rows = getTileData({ mode: 'by-column', tileColumn: 'State', tileValue: 'CA' }, data)
    expect(processTileTitle(config, 'CA', rows)).toBe('CA: 10 {{unknown}}')
    expect(processTileTitle(config, 'All', getTileData({ mode: 'by-series' }, data))).toBe('All: 10 and 20 {{unknown}}')
    config.enableMarkupVariables = false
    expect(processTileTitle(config, 'CA', rows)).toBe('CA: {{value}} {{unknown}}')
  })
  it('does not let static or HTML templates alter numeric-aware sorting', () => {
    const config = buildConfig({ smallMultiples: { titleTemplate: '<b>Same title</b>' } })
    const items = ['10', '2', '1'].map(key => ({ key, mode: 'by-column', tileValue: key }))
    expect(applyTileOrder(items, 'asc', [], config).map(item => item.key)).toEqual(['1', '2', '10'])
  })

  it.each(['first', 'all'] as const)(
    'escapes %s column values and metadata while preserving registry icons',
    selectionMode => {
      const config = buildConfig({
        enableMarkupVariables: true,
        markupVariables: [
          { ...variable, selectionMode },
          { name: 'source', tag: '{{source}}', sourceType: 'metadata', metadataKey: 'source', conditions: [] },
          { name: 'trend', tag: '{{trend}}', sourceType: 'icon', iconId: 'trend-arrow-up', conditions: [] }
        ],
        dataMetadata: { source: '<em>Report</em>' },
        smallMultiples: { titleTemplate: '<b>{{tileTitle}}</b> {{value}} {{source}} {{trend}}' }
      })

      const title = processTileTitle(config, 'A', [{ Value: '<em>draft</em> & notes' }])
      expect(title).toContain('<b>A</b> &lt;em&gt;draft&lt;/em&gt; &amp; notes &lt;em&gt;Report&lt;/em&gt;')
      expect(title).toContain('<svg ')
    }
  )

  it('uses generic levels from each condition tile and only the latest flagged week', () => {
    const config = buildConfig({
      enableMarkupVariables: true,
      markupVariables: [
        {
          name: 'conditionLevel',
          tag: '{{conditionLevel}}',
          columnName: 'level',
          selectionMode: 'first',
          conditions: [{ columnName: 'is_latest_week', isOrIsNotEqualTo: 'is', value: 'true' }]
        }
      ],
      smallMultiples: {
        mode: 'by-column',
        tileColumn: 'condition',
        titleTemplate: '{{tileTitle}}<br>{{conditionLevel}}'
      }
    })
    const data = [
      { condition: 'COVID-19', level: 'Low', is_latest_week: 'false' },
      { condition: 'RSV', level: 'High', is_latest_week: 'false' },
      { condition: 'COVID-19', level: 'Very High', is_latest_week: 'true' },
      { condition: 'RSV', level: 'Low', is_latest_week: 'true' }
    ]
    for (const [condition, level] of [
      ['COVID-19', 'Very High'],
      ['RSV', 'Low']
    ]) {
      const rows = getTileData({ mode: 'by-column', tileColumn: 'condition', tileValue: condition }, data)
      expect(processTileTitle(config, condition, rows)).toBe(`${condition}<br>${level}`)
      expect(rows).toHaveLength(2)
    }
  })
  it.each([null, {}, 'invalid', [null, 3]])('ignores malformed disabled markup variables %j', markupVariables => {
    const config = buildConfig({ enableMarkupVariables: false, markupVariables: markupVariables as any })
    expect(processTileTitle(config, 'COVID-19', [])).toBe('COVID-19')
  })
})
