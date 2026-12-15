import { describe, expect, it } from 'vitest'
import defaults from '../../data/initial-state'
import type { ChartConfig } from '../../types/ChartConfig'
import { getDuplicateChartRowColumns } from '../getDuplicateChartRowColumns'

const config = {
  ...defaults,
  visualizationType: 'Bar',
  orientation: 'vertical',
  xAxis: { ...defaults.xAxis, dataKey: 'date' },
  series: [{ dataKey: 'value', dynamicCategory: 'series' }],
  smallMultiples: { mode: 'by-column', tileColumn: 'tile' }
} as ChartConfig

describe('getDuplicateChartRowColumns', () => {
  it('uses the axis column as the row key for static data series', () => {
    const staticConfig: ChartConfig = { ...config, series: [{ dataKey: 'value' }], smallMultiples: undefined }
    const row = { date: '2026-01-01', value: 1 }

    expect(getDuplicateChartRowColumns(staticConfig, [row, { ...row, date: '2026-02-01' }])).toEqual([])
    expect(getDuplicateChartRowColumns(staticConfig, [row, { ...row, value: 2 }])).toEqual(['date'])
  })

  it('checks for repeated dates within a dynamic series and tile', () => {
    const row = { date: '2026-01-01', value: 1, series: 'A', tile: 'North' }
    const rows = [row, { ...row, series: 'B' }, { ...row, tile: 'South' }]

    expect(getDuplicateChartRowColumns(config, rows)).toEqual([])
    expect(getDuplicateChartRowColumns(config, [...rows, { ...row, value: 2 }])).toEqual(['date', 'series', 'tile'])
  })

  it('compares parsed dates and skips missing or unparseable dates', () => {
    const dateConfig = {
      ...config,
      xAxis: { ...config.xAxis, type: 'date', dateParseFormat: '%Y-%m-%d' }
    } as ChartConfig
    const rows = ['', '', 'invalid', 'invalid'].map(date => ({ date, value: 1, tile: 'North' }))

    expect(getDuplicateChartRowColumns(dateConfig, rows)).toEqual([])
    expect(
      getDuplicateChartRowColumns(dateConfig, [
        { date: '2026-01-01', value: 1, tile: 'North' },
        { date: '2026-1-1', value: 2, tile: 'North' }
      ])
    ).toEqual(['date', 'series', 'tile'])
  })

  it('checks static series even when the line chart has a dynamic series', () => {
    const lineConfig: ChartConfig = {
      ...config,
      visualizationType: 'Line',
      series: [...config.series, { dataKey: 'total' }]
    }
    const row = { date: '2026-01-01', series: 'A', tile: 'North', total: 2 }

    expect(getDuplicateChartRowColumns(lineConfig, [row, { ...row, series: 'B', total: 3 }])).toEqual(['date', 'tile'])
  })

  it('ignores missing measures and keeps dynamic categories separate in a mixed line chart', () => {
    const lineConfig: ChartConfig = {
      ...config,
      visualizationType: 'Line',
      series: [...config.series, { dataKey: 'total' }]
    }
    const row = { date: '2026-01-01', series: 'A', tile: 'North', value: 1, total: 0 }
    const otherGroup = { ...row, series: 'B', value: 2, total: '' }

    expect(getDuplicateChartRowColumns(lineConfig, [row, otherGroup])).toEqual([])
    expect(getDuplicateChartRowColumns(lineConfig, [row, { ...otherGroup, total: 3 }])).toEqual(['date', 'tile'])
    expect(getDuplicateChartRowColumns(lineConfig, [row, { ...otherGroup, series: 'A' }])).toEqual([
      'date',
      'series',
      'tile'
    ])
  })

  it('allows different static measures on separate rows at the same axis value', () => {
    const wideConfig: ChartConfig = {
      ...config,
      series: [{ dataKey: 'value' }, { dataKey: 'total' }],
      smallMultiples: undefined
    }
    expect(
      getDuplicateChartRowColumns(wideConfig, [
        { date: 'A', value: 0, total: null },
        { date: 'A', value: ' ', total: 2 }
      ])
    ).toEqual([])
  })

  it('allows repeated categories in static horizontal bars that are laid out by row', () => {
    const horizontalConfig: ChartConfig = { ...config, orientation: 'horizontal', series: [{ dataKey: 'value' }] }

    expect(
      getDuplicateChartRowColumns(horizontalConfig, [
        { date: 'A', value: 1 },
        { date: 'A', value: 2 }
      ])
    ).toEqual([])
  })

  it('detects rows that map to the same dynamic bar even when the category types differ', () => {
    const row = { date: 1, value: 2, series: 'A', tile: 'North' }

    expect(getDuplicateChartRowColumns(config, [row, { ...row, date: '1', value: 3 }])).toEqual([
      'date',
      'series',
      'tile'
    ])
  })

  it('detects a later blank that would overwrite a populated dynamic bar', () => {
    const row = { date: 'A', value: 2, series: 'North', tile: 'North' }
    const blank = { ...row, value: '' }

    expect(getDuplicateChartRowColumns(config, [blank, row])).toEqual([])
    expect(getDuplicateChartRowColumns(config, [row, blank])).toEqual(['date', 'series', 'tile'])
  })

  it.each(['Scatter Plot', 'HeatMap', 'Box Plot'] as const)('allows multiple observations in %s', visualizationType => {
    const row = { date: '2026-01-01', value: 1, tile: 'North' }

    expect(getDuplicateChartRowColumns({ ...config, visualizationType }, [row, { ...row, value: 2 }])).toEqual([])
  })
})
