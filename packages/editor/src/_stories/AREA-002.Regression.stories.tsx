import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fireEvent, userEvent, waitFor, within } from 'storybook/test'
import {
  assertVisualizationRendered,
  createPacedStoryAction,
  openEditorAccordion,
  performAndAssert
} from '@cdc/core/helpers/testing'
import { createNewChartConfig } from '@cdc/chart/src/helpers/createNewChartConfig'
import CdcEditor from '../CdcEditor'
import { addVisualizationFilter, openFilterStoryPanel } from './regressionFilters'

// Source regression: docs/qa/regression-scripts/area-chart-categorical-y-axis-and-ordered-filtering.md

const meta: Meta<typeof CdcEditor> = {
  title: 'Regression Tests/Shared/Filters/Chart',
  component: CdcEditor,
  parameters: { layout: 'fullscreen' },
  render: args => <CdcEditor {...args} config={structuredClone(args.config)} />
}

export default meta
type Story = StoryObj<typeof CdcEditor>
type User = ReturnType<typeof userEvent.setup>

const data = [
  { Quarter: 'Q1', Region: 'East', Cases: '12' },
  { Quarter: 'Q2', Region: 'West', Cases: '15' },
  { Quarter: 'Q3', Region: 'East', Cases: '18' },
  { Quarter: 'Q4', Region: 'West', Cases: '22' }
]

const areaConfig = createNewChartConfig({
  type: 'chart',
  visualizationType: 'Area Chart',
  data,
  dataDescription: { horizontal: false, series: false },
  series: [{ dataKey: 'Cases', name: 'Cases', type: 'Area Chart', axis: 'Left', tooltip: true }]
})

const normalize = (value: string | null | undefined) => value?.replace(/\s+/g, ' ').trim() || ''

const areaGeometry = (root: HTMLElement) => {
  const paths = Array.from(root.querySelectorAll<SVGPathElement>('g.area-chart > path'))
  const path = paths[0]
  const bounds = path?.getBBox()
  return {
    count: paths.length,
    data: path?.getAttribute('d') || '',
    length: path?.getTotalLength() || 0,
    width: bounds?.width || 0,
    height: bounds?.height || 0
  }
}

const isValidAreaGeometry = (geometry: ReturnType<typeof areaGeometry>) =>
  geometry.count === 1 &&
  geometry.length > 0 &&
  geometry.width > 0 &&
  geometry.height > 0 &&
  geometry.data.length > 0 &&
  !/NaN|undefined|null/.test(geometry.data)

const categoricalBands = (root: HTMLElement) =>
  Array.from(root.querySelectorAll<SVGGElement>('g.stack.vertical')).map(band => {
    const shape = band.querySelector<SVGPathElement>('path')
    const label = band.querySelector<SVGTextElement>('text')
    const shapeBounds = shape?.getBBox()
    const labelBounds = label?.getBBox()
    return {
      label: normalize(label?.textContent),
      visible: Boolean(
        shapeBounds &&
          shapeBounds.width > 0 &&
          shapeBounds.height > 0 &&
          labelBounds &&
          labelBounds.width > 0 &&
          labelBounds.height > 0
      )
    }
  })

const axisCategoryRows = (root: HTMLElement) =>
  Array.from(root.querySelectorAll<HTMLElement>('.edit-block')).filter(row =>
    /^Axis Category \d+$/.test(normalize(row.querySelector('p')?.textContent))
  )

const inputForVisibleLabel = (row: HTMLElement, label: string) => {
  const labelText = within(row).getByText(label, { exact: true })
  const input = labelText.closest('label')?.querySelector<HTMLInputElement>('input')
  expect(input, `Expected input for ${label}`).toBeTruthy()
  return input!
}

const filterOrderValues = (filterRow: HTMLElement) =>
  Array.from(filterRow.querySelectorAll<HTMLElement>('[data-rfd-draggable-id^="draggableFilter-"]')).map(item =>
    normalize(item.textContent)
  )

const moveFilterValueWithKeyboard = async (
  filterRow: HTMLElement,
  label: string,
  direction: 'up' | 'down',
  user: User
) => {
  let dragHandle = Array.from(
    filterRow.querySelectorAll<HTMLElement>('[data-rfd-draggable-id^="draggableFilter-"]')
  ).find(item => normalize(item.textContent) === label)
  expect(dragHandle, `Expected filter order item ${label}`).toBeTruthy()
  const nestedDragArea = dragHandle!.closest('.sort-list')?.parentElement
  expect(nestedDragArea, 'Expected nested filter-order drag area').toBeTruthy()
  await user.hover(nestedDragArea!)
  await waitFor(() => expect(filterRow).not.toHaveAttribute('data-rfd-drag-handle-draggable-id'))
  dragHandle = Array.from(filterRow.querySelectorAll<HTMLElement>('[data-rfd-draggable-id^="draggableFilter-"]')).find(
    item => normalize(item.textContent) === label
  )
  expect(dragHandle, `Expected nested filter order handle ${label}`).toBeTruthy()
  dragHandle!.focus()
  fireEvent.keyDown(dragHandle!, { key: ' ', code: 'Space', keyCode: 32 })
  fireEvent.keyDown(document.activeElement || dragHandle!, {
    key: direction === 'up' ? 'ArrowUp' : 'ArrowDown',
    code: direction === 'up' ? 'ArrowUp' : 'ArrowDown',
    keyCode: direction === 'up' ? 38 : 40
  })
  fireEvent.keyDown(document.activeElement || dragHandle!, { key: ' ', code: 'Space', keyCode: 32 })
}

export const AREA002: Story = {
  name: 'AREA-002 — Categorical Y axis and ordered filtering',
  args: {
    config: { ...areaConfig, formattedData: data, xAxis: { ...areaConfig.xAxis, dataKey: 'Quarter' } }
  },
  play: async ({ canvasElement, step }) => {
    const canvas = within(canvasElement)
    const user = userEvent.setup()
    const interact = createPacedStoryAction(step)
    const unhandledRejections: unknown[] = []
    const windowErrors: unknown[] = []
    const onRejection = (event: PromiseRejectionEvent) => unhandledRejections.push(event.reason)
    const onWindowError = (event: ErrorEvent) => windowErrors.push(event.error ?? event.message)

    window.addEventListener('unhandledrejection', onRejection)
    window.addEventListener('error', onWindowError)

    try {
      await assertVisualizationRendered(canvasElement)
      await waitFor(() => expect(isValidAreaGeometry(areaGeometry(canvasElement))).toBe(true))

      await openEditorAccordion(canvasElement, 'Left Value Axis', interact)
      const axisType = canvas.getByLabelText(/^Axis Type/) as HTMLSelectElement
      await performAndAssert(
        'Categorical Axis Type replaces numeric Y ticks',
        () => ({
          numericTicks: canvasElement.querySelectorAll('.left-axis .vx-axis-tick text').length,
          addCategory: Boolean(canvas.queryByRole('button', { name: 'Add Axis Category' }))
        }),
        () => user.selectOptions(axisType, 'categorical'),
        (before, after) =>
          before.numericTicks > 0 && after.numericTicks === 0 && !before.addCategory && after.addCategory
      )

      await user.click(canvas.getByRole('button', { name: 'Add Axis Category' }))
      await openEditorAccordion(canvasElement, 'Left Value Axis')
      await user.click(canvas.getByRole('button', { name: 'Add Axis Category' }))
      await openEditorAccordion(canvasElement, 'Left Value Axis')
      await waitFor(() => expect(axisCategoryRows(canvasElement)).toHaveLength(2))
      const categories = axisCategoryRows(canvasElement)
      const firstHeight = inputForVisibleLabel(categories[0], 'Category Height')
      const secondHeight = inputForVisibleLabel(categories[1], 'Category Height')
      const firstLabel = inputForVisibleLabel(categories[0], 'Label')
      const secondLabel = inputForVisibleLabel(categories[1], 'Label')
      await user.clear(firstHeight)
      await user.type(firstHeight, '15')
      expect(firstHeight).toHaveValue(15)
      expect(secondHeight).toHaveValue(null)
      await waitFor(() => expect(categoricalBands(canvasElement).every(band => band.visible)).toBe(true))
      await user.clear(firstLabel)
      await user.type(firstLabel, 'Low')
      await waitFor(() => expect(categoricalBands(canvasElement).map(band => band.label)).toEqual(['Low', 'Label 2']))
      await user.clear(secondLabel)
      await user.type(secondLabel, 'High')
      await waitFor(() => {
        expect(categoricalBands(canvasElement)).toEqual([
          { label: 'Low', visible: true },
          { label: 'High', visible: true }
        ])
        expect(isValidAreaGeometry(areaGeometry(canvasElement))).toBe(true)
      })

      await openFilterStoryPanel(canvas, user, interact, 'Filters')
      const { row: filterRow, column: filterColumn } = await addVisualizationFilter(canvas, user, interact)
      await interact('Choose the Region column', filterColumn, () => user.selectOptions(filterColumn, 'Region'))
      const labelInput = within(filterRow).getByLabelText('Label')
      await interact('Label the filter Region', labelInput, () => user.type(labelInput, 'Region'))
      const filterOrder = within(filterRow).getByLabelText('Filter Order')
      await interact('Choose a custom region order', filterOrder, () => user.selectOptions(filterOrder, 'cust'))
      await waitFor(() => expect(filterOrderValues(filterRow)).toEqual(['East', 'West']))

      const eastPath = areaGeometry(canvasElement).data
      await performAndAssert(
        'Custom filter order moves West before East and activates West',
        () => ({ order: filterOrderValues(filterRow), geometry: areaGeometry(canvasElement) }),
        () =>
          interact('Move West ahead of East', filterRow, () =>
            moveFilterValueWithKeyboard(filterRow, 'West', 'up', user)
          ),
        (before, after) =>
          before.order.join('|') === 'East|West' &&
          after.order.join('|') === 'West|East' &&
          isValidAreaGeometry(after.geometry) &&
          after.geometry.data !== eastPath
      )

      const runtimeFilter = canvas.getByRole('combobox', { name: 'Filter by Region' }) as HTMLSelectElement
      expect(Array.from(runtimeFilter.options, option => option.textContent)).toEqual(['West', 'East'])
      expect(runtimeFilter).toHaveValue('West')
      const westPath = areaGeometry(canvasElement).data

      await performAndAssert(
        'East renders different valid Area geometry',
        () => areaGeometry(canvasElement),
        () => interact('Show the East region', runtimeFilter, () => user.selectOptions(runtimeFilter, 'East')),
        (before, after) => before.data === westPath && isValidAreaGeometry(after) && after.data !== before.data
      )
      await performAndAssert(
        'West restores its valid Area geometry',
        () => areaGeometry(canvasElement),
        () => interact('Show the West region', runtimeFilter, () => user.selectOptions(runtimeFilter, 'West')),
        (before, after) => isValidAreaGeometry(before) && isValidAreaGeometry(after) && after.data === westPath
      )

      expect(categoricalBands(canvasElement)).toEqual([
        { label: 'Low', visible: true },
        { label: 'High', visible: true }
      ])
      expect(unhandledRejections, 'Unexpected unhandled rejections').toEqual([])
      expect(windowErrors, 'Unexpected window errors').toEqual([])
    } finally {
      window.removeEventListener('unhandledrejection', onRejection)
      window.removeEventListener('error', onWindowError)
    }
  }
}
