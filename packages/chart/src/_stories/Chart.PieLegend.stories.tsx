import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fireEvent, userEvent, within } from 'storybook/test'
import { assertVisualizationRendered, performAndAssert } from '@cdc/core/helpers/testing'
import Chart from '../CdcChartComponent'
import pieConfig from './_mock/pie_config.json'

const meta: Meta<typeof Chart> = {
  title: 'Components/Templates/Chart/Legend/Pie Highlighting',
  component: Chart
}
export default meta
type Story = StoryObj<typeof Chart>

const data = [
  { category: 'Alpha', amount: 60 },
  { category: 'Beta', amount: 30 },
  { category: 'Gamma', amount: 10 }
]

const getPieState = (canvasElement: HTMLElement) => {
  const paths = Array.from(canvasElement.querySelectorAll<SVGPathElement>('svg.animated-pie path'))
  return {
    geometry: paths.map(path => ({
      category: path.parentElement?.getAttribute('class'),
      path: path.getAttribute('d'),
      fill: path.getAttribute('fill'),
      labels: Array.from(path.parentElement?.querySelectorAll('text') || []).map(label => ({
        text: label.textContent,
        transform: label.getAttribute('transform'),
        fill: label.getAttribute('fill')
      }))
    })),
    opacity: paths.map(path => ({
      slice: Number(getComputedStyle(path).opacity),
      labels: Array.from(path.parentElement?.querySelectorAll('text') || []).map(label =>
        Number(getComputedStyle(label).opacity)
      )
    })),
    table: Array.from(canvasElement.querySelectorAll('.data-table tr')).map(row => row.textContent)
  }
}

const makeStory = (
  behavior?: 'isolate' | 'highlight',
  pieType: 'Pie' | 'Donut' = 'Pie',
  initialSelection: string[] = [],
  showPiePercent = false,
  singleSlice = false
): Story => {
  const storyData = singleSlice
    ? data.slice(0, 1)
    : showPiePercent
    ? data.map(row => ({ ...row, amount: row.amount / 2 }))
    : data
  const { behavior: _behavior, ...legend } = pieConfig.legend

  return {
    args: {
      isEditor: false,
      config: {
        ...pieConfig,
        title: 'Pie legend highlighting',
        animate: false,
        labels: pieType === 'Donut',
        pieType,
        data: storyData,
        formattedData: storyData,
        xAxis: { ...pieConfig.xAxis, dataKey: 'category' },
        yAxis: { ...pieConfig.yAxis, dataKey: 'amount', label: 'Amount' },
        table: { ...pieConfig.table, show: true, expanded: true, collapsible: false },
        legend: { ...legend, ...(behavior ? { behavior } : {}), seriesHighlight: initialSelection },
        dataFormat: { ...pieConfig.dataFormat, roundTo: 1, showPiePercent }
      }
    },
    play: async ({ canvasElement }) => {
      const canvas = within(canvasElement)
      const categories = [...storyData.map(row => row.category), ...(showPiePercent ? ['Calculated Area'] : [])]
      await assertVisualizationRendered(canvasElement)
      await performAndAssert(
        'All slices, labels, and table rows render',
        () => getPieState(canvasElement),
        () => {},
        (_before, after) =>
          after.geometry.length === categories.length &&
          after.geometry.every(slice => Boolean(slice.path) && slice.path !== 'M0,0Z' && slice.labels.length > 0) &&
          Array.from(canvasElement.querySelectorAll<SVGPathElement>('svg.animated-pie path')).every(path => {
            const bounds = path.getBoundingClientRect()
            return bounds.width > 0 && bounds.height > 0
          }) &&
          after.table.length > storyData.length
      )
      const baseline = getPieState(canvasElement)

      const checkSelection = async (label: string, act: () => Promise<void>, selected: string[]) => {
        await performAndAssert(
          label,
          () => getPieState(canvasElement),
          act,
          (_before, after) =>
            JSON.stringify(after.geometry) === JSON.stringify(baseline.geometry) &&
            JSON.stringify(after.table) === JSON.stringify(baseline.table) &&
            after.opacity.every((opacity, index) => {
              const active =
                !selected.length ||
                selected.some(category => after.geometry[index].category === `visx-group slice-${CSS.escape(category)}`)
              return opacity.slice === (active ? 1 : 0.2) && opacity.labels.every(value => value === (active ? 1 : 0.5))
            })
        )
      }

      await checkSelection('Saved selection only dims the full pie', async () => {}, initialSelection)
      if (initialSelection.length) {
        await checkSelection(
          'Show All clears the saved emphasis',
          () => userEvent.click(canvas.getByRole('button', { name: 'Show All' })),
          []
        )
      }

      const readTooltip = () => canvasElement.querySelector('.tooltip')?.textContent
      const hoverCategory = async (category: string) => {
        const getPath = () => canvasElement.querySelector<SVGPathElement>(`.slice-${CSS.escape(category)} path`)
        const currentPath = getPath()
        expect(currentPath).toBeTruthy()
        fireEvent.mouseOut(currentPath!)
        await performAndAssert(
          `${category} tooltip shows its original value`,
          readTooltip,
          () => {
            const path = getPath()
            expect(path).toBeTruthy()
            const bounds = path!.getBoundingClientRect()
            fireEvent.mouseOver(path!, {
              clientX: bounds.left + bounds.width / 2,
              clientY: bounds.top + bounds.height / 2
            })
          },
          (_before, after) => Boolean(after?.includes(category) && after.includes('Amount:'))
        )
        const text = readTooltip()
        const hoveredPath = getPath()
        expect(hoveredPath).toBeTruthy()
        fireEvent.mouseOut(hoveredPath!)
        return text
      }
      const alphaTooltip = await hoverCategory('Alpha')
      const betaTooltip = singleSlice ? undefined : await hoverCategory('Beta')

      await checkSelection(
        'Legend click highlights Alpha without changing any slice or table row',
        () => userEvent.click(canvas.getByRole('button', { name: 'Alpha', exact: true })),
        ['Alpha']
      )
      expect(await hoverCategory('Alpha')).toBe(alphaTooltip)
      if (!singleSlice) {
        expect(await hoverCategory('Beta')).toBe(betaTooltip)
        await checkSelection(
          'Selecting Beta keeps both categories highlighted',
          () => userEvent.click(canvas.getByRole('button', { name: 'Beta', exact: true })),
          ['Alpha', 'Beta']
        )
        await checkSelection(
          'Enter toggles Alpha off without changing proportions',
          async () => {
            canvas.getByRole('button', { name: 'Alpha', exact: true }).focus()
            await userEvent.keyboard('{Enter}')
          },
          ['Beta']
        )
        await checkSelection(
          'Show All restores full opacity without changing data',
          () => userEvent.click(canvas.getByRole('button', { name: 'Show All' })),
          []
        )
      } else {
        await checkSelection(
          'Toggling the only category leaves the full circle visible',
          () => userEvent.click(canvas.getByRole('button', { name: 'Alpha', exact: true })),
          []
        )
      }
      expect(canvas.queryByRole('button', { name: 'Show All' })).not.toBeInTheDocument()
    }
  }
}

export const OmittedBehavior = makeStory()
export const LegacyIsolateDonut = makeStory('isolate', 'Donut')
export const HighlightBehavior = makeStory('highlight')
export const InitialSelection = makeStory('isolate', 'Pie', ['Alpha'])
export const CalculatedArea = makeStory('isolate', 'Donut', [], true)
export const SingleSlice = makeStory('isolate', 'Pie', [], false, true)
