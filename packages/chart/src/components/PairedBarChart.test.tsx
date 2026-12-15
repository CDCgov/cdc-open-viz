import React from 'react'
import { render } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { scaleLinear } from '@visx/scale'
import ConfigContext from '../ConfigContext'
import PairedBarChart from './PairedBarChart'
import { createMockChartContext, createMockConfig } from './LinearChart/tests/mockConfigContext'

vi.mock('@cdc/core/helpers/cove/accessibility', () => ({
  getContrastColor: () => '#000'
}))

vi.mock('@cdc/core/helpers/getTextWidth', () => ({
  getTextWidth: () => 10
}))

const renderPairedBar = (casesLabel: string, values = { Cases: 10, Deaths: 2 }) => {
  const baseConfig = createMockConfig()
  const data = [{ Year: '2024', ...values }]
  const config = createMockConfig({
    visualizationType: 'Paired Bar',
    orientation: 'horizontal',
    barHasBorder: 'false',
    barHeight: 25,
    barSpace: 15,
    xAxis: { ...baseConfig.xAxis, dataKey: 'Year', size: '75', type: 'categorical' },
    yAxis: { ...baseConfig.yAxis, displayNumbersOnBar: false },
    series: [
      { dataKey: 'Cases', name: 'Reported Cases', type: 'Paired Bar', axis: 'Left', tooltip: true },
      { dataKey: 'Deaths', name: 'Reported Deaths', type: 'Paired Bar', axis: 'Left', tooltip: true }
    ] as any,
    columns: {
      Cases: { name: 'Cases', label: casesLabel },
      Deaths: { name: 'Deaths', label: 'Death Rate' }
    } as any,
    runtime: {
      ...baseConfig.runtime,
      seriesLabels: { Cases: 'Reported Cases', Deaths: 'Reported Deaths' }
    } as any
  })
  const context = createMockChartContext(config, {
    transformedData: data,
    colorScale: () => '#005ea8',
    formatNumber: value => String(value)
  })

  return render(
    <ConfigContext.Provider value={context}>
      <PairedBarChart
        width={400}
        height={100}
        originalWidth={450}
        yAxisWidth={50}
        g1xScale={scaleLinear({ domain: [0, 100], range: [200, 0] })}
        g2xScale={scaleLinear({ domain: [0, 100], range: [200, 400] })}
      />
    </ConfigContext.Provider>
  )
}

describe('PairedBarChart tooltips', () => {
  it('uses the customized series column label without rendering an undefined heading', () => {
    const { container } = renderPairedBar('Case Rate')
    const tooltip = container.querySelector('.bar.group-1')?.getAttribute('data-tooltip-html') || ''

    expect(tooltip).toContain('Year: 2024')
    expect(tooltip).toContain('Case Rate: 10')
    expect(tooltip).not.toContain('Reported Cases')
    expect(tooltip).not.toContain('undefined:')
  })

  it('falls back to the Series Name when the Label matches the data key', () => {
    const { container } = renderPairedBar('Cases')
    const tooltip = container.querySelector('.bar.group-1')?.getAttribute('data-tooltip-html') || ''

    expect(tooltip).toContain('Reported Cases: 10')
    expect(tooltip).not.toContain('undefined:')
  })
})

describe('PairedBarChart shared geometry', () => {
  it('uses the measured margin and shared axis scales for both bar endpoints', () => {
    const { container } = renderPairedBar('Cases')
    const chartGroup = container.querySelector('#cdc-visualization__paired-bar-chart > .visx-group')
    const leftBar = container.querySelector('.bar.group-1')!
    const rightBar = container.querySelector('.bar.group-2')!

    expect(chartGroup?.getAttribute('transform')).toBe('translate(50, 0)')
    expect(Number(leftBar.getAttribute('x'))).toBe(180)
    expect(Number(leftBar.getAttribute('width'))).toBe(20)
    expect(Number(rightBar.getAttribute('x'))).toBe(200)
    expect(Number(rightBar.getAttribute('width'))).toBe(4)
    expect(Number(leftBar.getAttribute('x')) + Number(leftBar.getAttribute('width'))).toBe(200)
  })

  it('renders equal values with equal mirrored lengths', () => {
    const { container } = renderPairedBar('Cases', { Cases: 20, Deaths: 20 })
    const leftBar = container.querySelector('.bar.group-1')!
    const rightBar = container.querySelector('.bar.group-2')!

    expect(Number(leftBar.getAttribute('x'))).toBe(160)
    expect(Number(leftBar.getAttribute('width'))).toBe(40)
    expect(Number(rightBar.getAttribute('width'))).toBe(40)
  })

  it('renders zero values with zero width at the common center', () => {
    const { container } = renderPairedBar('Cases', { Cases: 0, Deaths: 0 })
    const bars = [...container.querySelectorAll('.bar')]

    expect(bars).toHaveLength(2)
    bars.forEach(bar => {
      expect(Number(bar.getAttribute('x'))).toBe(200)
      expect(Number(bar.getAttribute('width'))).toBe(0)
    })
  })
})
