import { afterEach, describe, expect, it, vi } from 'vitest'
import { addVisualization } from '../addVisualization'
import { CURRENT_COVE_CONFIG_VERSION } from '@cdc/core/helpers/coveUpdateWorker'

describe('addVisualization', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('creates chart visual settings with extra theme toggles disabled by default', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.123456789)

    const visualization = addVisualization('chart', 'Bar')

    expect(visualization).toMatchObject({
      uid: 'chart-4fzzzxjy',
      type: 'chart',
      visualizationType: 'Bar',
      version: CURRENT_COVE_CONFIG_VERSION,
      barThickness: 0.8,
      legend: { unified: true },
      table: { show: false, showDataTableLink: false },
      visual: {
        border: false,
        borderColorTheme: false,
        accent: false,
        background: false,
        hideBackgroundColor: false
      }
    })
  })

  it('creates Network through the shared chart path', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.123456789)

    expect(addVisualization('chart', 'Network')).toMatchObject({
      uid: 'chart-4fzzzxjy',
      type: 'chart',
      visualizationType: 'Network',
      table: { show: false },
      network: {
        columns: {
          source: 'source',
          target: 'target',
          weight: '',
          style: '',
          nodeColor: ''
        },
        directed: false,
        height: 500,
        linkColor: '#333333'
      }
    })
  })

  it('creates Dendrogram through the shared chart path', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.123456789)

    expect(addVisualization('chart', 'Dendrogram')).toMatchObject({
      uid: 'chart-4fzzzxjy',
      type: 'chart',
      visualizationType: 'Dendrogram',
      table: { show: false },
      dendrogram: {
        columns: { node: 'node', parent: 'parent', style: 'linkStyle', nodeColor: 'nodeColor' },
        orientation: 'horizontal',
        height: 500,
        linkColor: '#333333'
      }
    })
  })

  it('creates map visual settings with extra theme toggles disabled by default', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.23456789)

    const visualization = addVisualization('map', 'single-state')

    expect(visualization).toMatchObject({
      uid: 'map-8fzzzbjm',
      type: 'map',
      general: {
        geoType: 'single-state',
        equalNumberOptIn: true
      },
      table: { download: true, forceDisplay: true, showDataTableLink: false },
      visual: {
        border: false,
        borderColorTheme: false,
        accent: false,
        background: false,
        hideBackgroundColor: false
      }
    })
  })

  it('uses TP5 defaults for new dashboard data bites and waffle charts', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.123456789)

    expect(addVisualization('data-bite')).toMatchObject({ biteStyle: 'tp5', visualizationType: 'data-bite' })
    expect(addVisualization('waffle-chart', 'Waffle')).toMatchObject({
      visualizationType: 'TP5 Waffle',
      dataFormat: { commas: true }
    })
    expect(addVisualization('waffle-chart', 'Gauge')).toMatchObject({ visualizationType: 'TP5 Gauge' })
  })

  it('creates data tables with the first column unfixed by default', () => {
    const visualization = addVisualization('table', 'table')

    expect(visualization.table).toMatchObject({ stickyFirstColumn: false })
  })

  it('preserves visualizationType for current lightweight visualizations', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.123456789)

    expect(addVisualization('data-bite')).toMatchObject({ visualizationType: 'data-bite' })
    expect(addVisualization('markup-include')).toMatchObject({
      visualizationType: 'markup-include',
      contentEditor: { titleStyle: 'small' }
    })
  })

  it('throws when asked to create deprecated filtered-text visualizations', () => {
    expect(() => addVisualization('filtered-text')).toThrow(
      'Cannot create new filtered-text visualizations. filtered-text is deprecated; use markup-include instead.'
    )
  })

  it('creates dashboard filters with a white background and omits stickyFilters', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.3456789)

    const visualization = addVisualization('dashboardFilters', '')
    expect(visualization).toMatchObject({
      uid: 'dashboardFilters-cfzzt7g4',
      type: 'dashboardFilters',
      sharedFilterIndexes: [],
      visualizationType: 'dashboardFilters',
      visual: {
        grayBackground: false
      }
    })
    expect(visualization).not.toHaveProperty('stickyFilters')
  })

  it('avoids existing visualization ids when caller provides a uniqueness scope', () => {
    vi.spyOn(Math, 'random').mockReturnValueOnce(0.123456789).mockReturnValueOnce(0.23456789)

    const visualization = addVisualization('chart', 'Bar', { existingIds: ['chart-4fzzzxjy'] })

    expect(visualization.uid).toBe('chart-8fzzzbjm')
  })
})
