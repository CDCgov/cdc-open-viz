import { renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { createMockChartContext, createMockConfig } from '../../../LinearChart/tests/mockConfigContext'
import { useBarChart } from '../useBarChart'

const baseConfig = createMockConfig()

const makeConfigContext = (countColumnOverrides: Record<string, unknown> = {}) => {
  const config = createMockConfig({
    visualizationType: 'Bar',
    orientation: 'horizontal',
    barHeight: 25,
    xAxis: {
      ...baseConfig.xAxis,
      type: 'categorical',
      dataKey: 'Cause of death'
    },
    yAxis: {
      ...baseConfig.yAxis,
      labelPlacement: 'Below Bar',
      displayNumbersOnBar: true
    },
    series: [{ dataKey: 'Percentage', type: 'Bar', axis: 'Left', tooltip: true }] as any,
    columns: {
      Count: {
        name: 'Count',
        label: 'Count',
        prefix: '',
        suffix: '',
        roundToPlace: 0,
        commas: true,
        dataTable: true,
        tooltips: true,
        ...countColumnOverrides
      }
    } as any,
    dataFormat: {
      abbreviated: false,
      bottomAbbreviated: false,
      bottomPrefix: '',
      bottomRoundTo: 0,
      bottomSuffix: '',
      bottomCommas: false,
      commas: false,
      prefix: '',
      preserveOriginalDecimals: false,
      rightPrefix: '',
      rightRoundTo: 0,
      rightSuffix: '',
      roundTo: 1,
      suffix: '%'
    } as any,
    runtime: {
      ...baseConfig.runtime,
      xAxis: {
        ...baseConfig.runtime.xAxis,
        type: 'categorical',
        dataKey: 'Cause of death'
      },
      yAxis: {
        ...baseConfig.runtime.yAxis,
        dataKey: 'Percentage'
      },
      originalXAxis: {
        ...baseConfig.runtime.originalXAxis,
        dataKey: 'Cause of death'
      },
      series: [{ dataKey: 'Percentage', type: 'Bar', axis: 'Left', tooltip: true }],
      seriesKeys: ['Percentage'],
      seriesLabels: { Percentage: 'Percentage' },
      seriesLabelsAll: ['Percentage']
    } as any
  })

  return createMockChartContext(config, {
    tableData: [
      {
        'Cause of death': 'Cardiovascular conditions',
        Percentage: 22,
        Count: 146
      }
    ],
    updateConfig: vi.fn()
  })
}

describe('useBarChart', () => {
  it('keeps axis-aligned stacks in series order when the legend selects bars in reverse order', () => {
    const context = makeConfigContext()
    context.config.visualizationSubType = 'stacked'
    context.config.legend = { ...context.config.legend, behavior: 'isolate', axisAlign: true }
    context.config.runtime.seriesKeys = ['A', 'B', 'C']
    context.seriesHighlight = ['C', 'A']
    const { result, rerender } = renderHook(() => useBarChart(vi.fn(), vi.fn(), context))

    expect(result.current.barStackedSeriesKeys).toEqual(['A', 'C'])

    context.seriesHighlight = []
    rerender()
    expect(result.current.barStackedSeriesKeys).toEqual(['A', 'B', 'C'])
  })

  it('adds raw percent decoration without replacing the formatted tooltip value', () => {
    const configContext = makeConfigContext()
    configContext.tableData[0].Percentage = '22.500%'
    const { result } = renderHook(() => useBarChart(vi.fn(), vi.fn(), configContext))

    expect(result.current.formatTooltipValue('Percentage', 'Cardiovascular conditions', '22.5')).toBe('22.5%')
  })

  it('preserves a raw trailing percent sign for the matching dynamic category', () => {
    const configContext = makeConfigContext()
    configContext.config.series = [
      {
        dataKey: 'Data_Value',
        dynamicCategory: 'Age group',
        type: 'Bar',
        axis: 'Left',
        tooltip: true
      }
    ] as any
    configContext.tableData = [
      {
        'Cause of death': 'Cardiovascular conditions',
        'Age group': '65 years or older',
        Data_Value: '56.4%'
      }
    ]
    const { result } = renderHook(() => useBarChart(vi.fn(), vi.fn(), configContext))

    expect(result.current.formatTooltipValue('65 years or older', 'Cardiovascular conditions', '56.4')).toBe('56.4%')
  })

  it('matches numeric dynamic-category values to their rendered string series keys', () => {
    const configContext = makeConfigContext()
    configContext.config.series = [
      {
        dataKey: 'Data_Value',
        dynamicCategory: 'Age group',
        type: 'Bar',
        axis: 'Left',
        tooltip: true
      }
    ] as any
    configContext.tableData = [
      {
        'Cause of death': 'Cardiovascular conditions',
        'Age group': 65,
        Data_Value: '56.4%'
      }
    ]
    const { result } = renderHook(() => useBarChart(vi.fn(), vi.fn(), configContext))

    expect(result.current.formatTooltipValue('65', 'Cardiovascular conditions', '56.4')).toBe('56.4%')
  })

  it('uses the indexed raw row when static categories are duplicated', () => {
    const configContext = makeConfigContext()
    configContext.tableData = [
      { 'Cause of death': 'Repeated category', Percentage: '22.5%', Count: 146 },
      { 'Cause of death': 'Repeated category', Percentage: '30%', Count: 150 }
    ]
    const { result } = renderHook(() => useBarChart(vi.fn(), vi.fn(), configContext))

    expect(result.current.formatTooltipValue('Percentage', 'Repeated category', '30.0', 1)).toBe('30.0%')
  })

  it('uses the brush-aligned raw row when a duplicate category subset shifts the rendered index', () => {
    const configContext = makeConfigContext()
    configContext.tableData = [
      { 'Cause of death': 'Repeated category', Percentage: 22.5, Count: 146 },
      { 'Cause of death': 'Repeated category', Percentage: '30%', Count: 150 }
    ]
    configContext.brushData = [configContext.tableData[1]]
    const { result } = renderHook(() => useBarChart(vi.fn(), vi.fn(), configContext))

    expect(result.current.formatTooltipValue('Percentage', 'Repeated category', '30.0', 0)).toBe('30.0%')
  })

  it('uses the formatted tooltip value when the raw value is numeric', () => {
    const configContext = makeConfigContext()
    const { result } = renderHook(() => useBarChart(vi.fn(), vi.fn(), configContext))

    expect(result.current.formatTooltipValue('Percentage', 'Cardiovascular conditions', '22.0')).toBe('22.0')
  })

  it('uses the formatted tooltip value when no raw row matches', () => {
    const configContext = makeConfigContext()
    const { result } = renderHook(() => useBarChart(vi.fn(), vi.fn(), configContext))

    expect(result.current.formatTooltipValue('Percentage', 'Missing category', 'N/A')).toBe('N/A')
  })

  it('does not mutate config when horizontal bar label placement is missing', () => {
    const configContext = makeConfigContext()
    delete configContext.config.yAxis.labelPlacement

    renderHook(() => useBarChart(vi.fn(), vi.fn(), configContext))

    expect(configContext.updateConfig).not.toHaveBeenCalled()
  })

  it('does not apply the left-axis suffix to an additional single-series tooltip column', () => {
    const configContext = makeConfigContext()
    const { result } = renderHook(() => useBarChart(vi.fn(), vi.fn(), configContext))

    expect(result.current.getAdditionalColumn('Percentage', 'Cardiovascular conditions')).toEqual([
      { text: 'Count : 146', tooltipPosition: undefined }
    ])
  })

  it('applies an additional column suffix when one is configured', () => {
    const configContext = makeConfigContext({ suffix: ' deaths' })
    const { result } = renderHook(() => useBarChart(vi.fn(), vi.fn(), configContext))

    expect(result.current.getAdditionalColumn('Percentage', 'Cardiovascular conditions')).toEqual([
      { text: 'Count : 146 deaths', tooltipPosition: undefined }
    ])
  })
})

describe('custom bar value labels', () => {
  const withLabels = () => {
    const context = makeConfigContext()
    context.config.series[0].valueLabelColumn = 'display'
    return { ...context, tableData: context.tableData as Record<string, unknown>[] }
  }

  it.each(['vertical', 'horizontal'] as const)(
    'implicit None hides zero labels with %s labels disabled',
    orientation => {
      const context = makeConfigContext()
      context.config.orientation = orientation
      context.config.labels = false
      context.config.yAxis.displayNumbersOnBar = false
      context.config.general = { ...context.config.general, showZeroValueData: true }
      const { result } = renderHook(() => useBarChart(vi.fn(), vi.fn(), context))
      expect(result.current.getCustomValueLabel('Percentage', 'Cardiovascular conditions', 0)).toBe('')
    }
  )

  it('the visibility control also hides zero labels in explicit numeric mode', () => {
    const context = makeConfigContext()
    context.config.series[0].valueLabelMode = 'numeric'
    context.config.yAxis.displayNumbersOnBar = false
    const { result } = renderHook(() => useBarChart(vi.fn(), vi.fn(), context))
    expect(result.current.getCustomValueLabel('Percentage', 'Cardiovascular conditions', 0)).toBe('')
  })

  it.each(['none', 'column'] as const)('hides labels in %s mode without a column', mode => {
    const context = makeConfigContext()
    context.config.series[0].valueLabelMode = mode
    const { result } = renderHook(() => useBarChart(vi.fn(), vi.fn(), context))
    expect(result.current.getCustomValueLabel('Percentage', 'Cardiovascular conditions', 0)).toBe('')
  })

  it('explicit numeric mode ignores a stale label column', () => {
    const context = withLabels()
    context.config.series[0].valueLabelMode = 'numeric'
    context.tableData[0].display = '<1.0'
    const { result } = renderHook(() => useBarChart(vi.fn(), vi.fn(), context))
    expect(result.current.getCustomValueLabel('Percentage', 'Cardiovascular conditions', 0)).toBeUndefined()
  })

  it('explicit none mode ignores a stale label column', () => {
    const context = withLabels()
    context.config.series[0].valueLabelMode = 'none'
    context.tableData[0].display = '<1.0'
    const { result } = renderHook(() => useBarChart(vi.fn(), vi.fn(), context))
    expect(result.current.getCustomValueLabel('Percentage', 'Cardiovascular conditions', 0)).toBe('')
  })

  it('uses literal text without applying numeric formatting', () => {
    const context = withLabels()
    context.tableData[0].display = '<1.0'
    const { result } = renderHook(() => useBarChart(vi.fn(), vi.fn(), context))
    expect(result.current.getCustomValueLabel('Percentage', 'Cardiovascular conditions', 0)).toBe('<1.0')
  })

  it.each([undefined, null, '', '   ', {}, false])('hides missing or invalid label cells (%s)', value => {
    const context = withLabels()
    context.tableData[0].display = value
    const { result } = renderHook(() => useBarChart(vi.fn(), vi.fn(), context))
    expect(result.current.getCustomValueLabel('Percentage', 'Cardiovascular conditions', 0)).toBe('')
  })

  it('preserves a numeric zero display value', () => {
    const context = withLabels()
    context.tableData[0].display = 0
    const { result } = renderHook(() => useBarChart(vi.fn(), vi.fn(), context))
    expect(result.current.getCustomValueLabel('Percentage', 'Cardiovascular conditions', 0)).toBe('0')
  })

  it('distinguishes unconfigured labels from configured missing cells', () => {
    const context = makeConfigContext()
    const { result } = renderHook(() => useBarChart(vi.fn(), vi.fn(), context))
    expect(result.current.getCustomValueLabel('Percentage', 'Cardiovascular conditions', 0)).toBeUndefined()
  })

  it.each([{ visualizationType: 'Combo' }, { visualizationSubType: 'stacked' }])(
    'ignores unsupported mode %s',
    overrides => {
      const context = withLabels()
      Object.assign(context.config, overrides)
      context.tableData[0].display = '<1.0'
      const { result } = renderHook(() => useBarChart(vi.fn(), vi.fn(), context))
      expect(result.current.getCustomValueLabel('Percentage', 'Cardiovascular conditions', 0)).toBeUndefined()
    }
  )

  it('uses the rendered row for duplicate static categories and brush subsets', () => {
    const context = withLabels()
    context.tableData = [
      { 'Cause of death': 'Same', Percentage: 0.2, display: 'First' },
      { 'Cause of death': 'Same', Percentage: 0.3, display: 'Second' }
    ]
    const { result, rerender } = renderHook(() => useBarChart(vi.fn(), vi.fn(), context))
    expect(result.current.getCustomValueLabel('Percentage', 'Same', 0)).toBe('First')
    expect(result.current.getCustomValueLabel('Percentage', 'Same', 1)).toBe('Second')
    context.brushData = [context.tableData[1]]
    rerender()
    expect(result.current.getCustomValueLabel('Percentage', 'Same', 0)).toBe('Second')
  })

  it('matches dynamic series to their source category after filtering', () => {
    const context = withLabels()
    context.config.series[0].dynamicCategory = 'group'
    context.tableData = [
      { 'Cause of death': 'Same', group: 'A', Percentage: 0.2, display: 'A label' },
      { 'Cause of death': 'Same', group: 'B', Percentage: 0.3, display: 'B label' }
    ]
    const { result, rerender } = renderHook(() => useBarChart(vi.fn(), vi.fn(), context))
    expect(result.current.getCustomValueLabel('A', 'Same', 0)).toBe('A label')
    expect(result.current.getCustomValueLabel('B', 'Same', 0)).toBe('B label')
    context.tableData = [context.tableData[1]]
    rerender()
    expect(result.current.getCustomValueLabel('B', 'Same', 0)).toBe('B label')
    expect(result.current.getCustomValueLabel('A', 'Same', 0)).toBe('')
  })
})
