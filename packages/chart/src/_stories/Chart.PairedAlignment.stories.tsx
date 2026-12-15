import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, userEvent, within } from 'storybook/test'
import { assertVisualizationRendered, performAndAssert } from '@cdc/core/helpers/testing'
import Chart from '../CdcChartComponent'
import pairedAlignment from './_mock/paired-alignment.json'

const meta: Meta<typeof Chart> = {
  title: 'Regression Tests/Chart/Paired Bar Alignment',
  component: Chart,
  decorators: [
    Story => (
      <div data-testid='paired-alignment-container' style={{ width: 960, maxWidth: '100%' }}>
        <Story />
      </div>
    )
  ]
}
export default meta

type Story = StoryObj<typeof Chart>

// Compare screen coordinates because the bars are inside a nested SVG.
const screenX = (element: SVGGraphicsElement, x: number, y = 0) =>
  new DOMPoint(x, y).matrixTransform(element.getScreenCTM()!).x

const ticksFor = (canvasElement: HTMLElement) =>
  [...canvasElement.querySelectorAll<SVGTextElement>('.bottom-axis text')].map(text => {
    const label = text.textContent!.replaceAll(',', '')
    const multiplier = label.endsWith('M') ? 1e6 : label.endsWith('K') ? 1e3 : 1
    return {
      value: Number.parseFloat(label) * multiplier,
      x: screenX(text, Number(text.getAttribute('x')), Number(text.getAttribute('y')))
    }
  })

const assertAlignment = (canvasElement: HTMLElement, year: string) => {
  const ticks = ticksFor(canvasElement)
  const zeros = ticks.filter(tick => tick.value === 0)
  expect(zeros).toHaveLength(1)
  const center = zeros[0].x
  const rightTick = ticks.find(tick => tick.value > 0 && tick.x > center)!
  expect(rightTick).toBeTruthy()
  const pixelsPerValue = (rightTick.x - center) / rightTick.value
  // Both halves must use the same value spacing, including after rounding.
  for (const tick of ticks) {
    expect(Math.abs(Math.abs(tick.x - center) - tick.value * pixelsPerValue)).toBeLessThan(1)
  }
  const data = pairedAlignment.data.filter(row => row.Year === year)
  for (const [index, series] of pairedAlignment.series.entries()) {
    const bars = [...canvasElement.querySelectorAll<SVGRectElement>(`.bar.group-${index + 1}`)]
    expect(bars).toHaveLength(data.length)
    bars.forEach((bar, row) => {
      const x = Number(bar.getAttribute('x'))
      const width = Number(bar.getAttribute('width'))
      const start = screenX(bar, x)
      const end = screenX(bar, x + width)
      expect(Math.abs((index === 0 ? end : start) - center)).toBeLessThan(1)
      const value = Number(data[row][series.dataKey as 'Female' | 'Male'])
      expect(Math.abs(end - start - value * pixelsPerValue)).toBeLessThan(1)
    })
  }
  const lines = [...canvasElement.querySelectorAll<SVGLineElement>('.paired-bar-gridline')]
  expect(lines).toHaveLength(ticks.length)
  expect(lines.filter(line => Number(line.dataset.value) === 0)).toHaveLength(1)
  for (const line of lines) {
    const x = screenX(line, Number(line.getAttribute('x1')))
    expect(ticks.some(tick => Math.abs(tick.x - x) < 1)).toBe(true)
  }
}

export const Center_And_Value_Alignment: Story = {
  args: { config: pairedAlignment },
  play: async ({ canvasElement }) => {
    await assertVisualizationRendered(canvasElement)
    assertAlignment(canvasElement, '2018')
    const canvas = within(canvasElement)
    await performAndAssert(
      'Year filtering updates bar lengths while keeping the shared axis geometry',
      () => Number(canvasElement.querySelector('.bar.group-2')!.getAttribute('width')),
      () => userEvent.selectOptions(canvas.getByRole('combobox'), '2020'),
      (before, after) => Number.isFinite(after) && Math.abs(before - after) > 1,
      () => assertAlignment(canvasElement, '2020')
    )
    const container = canvas.getByTestId('paired-alignment-container')
    await performAndAssert(
      'Resizing preserves center, value and gridline alignment',
      () => canvasElement.querySelector('#cdc-visualization__paired-bar-chart')!.getBoundingClientRect().width,
      () => {
        container.style.width = '360px'
      },
      (before, after) => after < before - 100,
      () => assertAlignment(canvasElement, '2020')
    )
  }
}
