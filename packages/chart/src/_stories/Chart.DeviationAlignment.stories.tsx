import React from 'react'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect } from 'storybook/test'
import { assertVisualizationRendered, performAndAssert, waitForPresence } from '@cdc/core/helpers/testing'
import Chart from '../CdcChartComponent'
import config from './_mock/deviation-alignment.json'

const meta: Meta<typeof Chart> = {
  title: 'Components/Templates/Chart/Regression Tests/Deviation Alignment',
  component: Chart,
  decorators: [
    (Story, context) => (
      <div style={{ width: context.parameters.chartWidth || 1000 }}>
        <Story />
      </div>
    )
  ]
}

export default meta
type Story = StoryObj<typeof Chart>

const assertAlignment: Story['play'] = async ({ canvasElement, args }) => {
  await assertVisualizationRendered(canvasElement)
  await waitForPresence('foreignObject[data-tooltip-html]', canvasElement)
  await waitForPresence('.bottom-axis text', canvasElement)

  await performAndAssert(
    'Goal line and bar endpoints align with the numeric axis',
    () => {
      const bars = Array.from(
        canvasElement.querySelectorAll<SVGForeignObjectElement>('foreignObject[data-tooltip-html]')
      )
      const group = bars[0].parentElement!.parentElement!
      const targetLine = Array.from(group.children).find(element => element.tagName === 'line') as SVGLineElement
      const ticks = Array.from(canvasElement.querySelectorAll<SVGTextElement>('.bottom-axis text'))
      const tickX = (value: number) => {
        const tick = ticks.find(element => element.textContent?.trim() === String(value))!
        return new DOMPoint(Number(tick.getAttribute('x')), 0).matrixTransform(tick.getScreenCTM()!).x
      }
      const zeroX = tickX(0)
      const hundredX = tickX(100)
      const expectedX = (value: number) => zeroX + ((hundredX - zeroX) * value) / 100
      const target = Number(args.config.xAxis.target)
      const values = config.data.filter(row => row.Year === 'Year 2').map(row => Number(row['Demographic A']))
      const circles = Array.from(group.querySelectorAll<SVGCircleElement>('circle'))
      return {
        goalError: Math.abs(targetLine.getBoundingClientRect().x - expectedX(target)),
        endpointErrors: bars.map((bar, index) => {
          const rect = bar.getBoundingClientRect()
          const endpoint = values[index] < target ? rect.left : rect.right
          return Math.abs(endpoint - expectedX(values[index]))
        }),
        barCount: bars.length,
        circleCount: circles.length,
        circleErrors: circles.map((circle, index) => {
          const center = new DOMPoint(circle.cx.baseVal.value, circle.cy.baseVal.value).matrixTransform(
            circle.getScreenCTM()!
          )
          return Math.abs(center.x - expectedX(values[index]))
        })
      }
    },
    async () => {},
    (_before, after) =>
      after.barCount === 7 &&
      after.goalError <= 1 &&
      after.endpointErrors.every(error => error <= 1) &&
      (!args.config.isLollipopChart || (after.circleCount === 7 && after.circleErrors.every(error => error <= 1)))
  )
  expect(canvasElement).toHaveTextContent(`Goal ${args.config.xAxis.target}`)
}

export const Goal70: Story = {
  args: { config, isEditor: false },
  play: assertAlignment
}

export const Goal90: Story = {
  args: { config: { ...config, xAxis: { ...config.xAxis, target: '90' } }, isEditor: false },
  play: assertAlignment
}

export const NarrowGoal70: Story = {
  ...Goal70,
  parameters: { chartWidth: 420 }
}

export const LollipopGoal70: Story = {
  args: { config: { ...config, isLollipopChart: true, lollipopShape: 'circle' }, isEditor: false },
  play: assertAlignment
}
