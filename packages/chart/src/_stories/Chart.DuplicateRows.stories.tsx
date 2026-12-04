import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, userEvent, within } from 'storybook/test'
import { assertVisualizationRendered, openAccordion, performAndAssert, waitForEditor } from '@cdc/core/helpers/testing'

import minimalChart from '../../examples/minimal-example.json'
import Chart from '../CdcChartComponent'
import type { ChartConfig } from '../types/ChartConfig'

const meta: Meta<typeof Chart> = {
  title: 'Components/Templates/Chart/Duplicate Rows',
  component: Chart
}

export default meta
type Story = StoryObj<typeof Chart>

export const ResolveWithFilter: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'The raw export has two January rows. Open Date/Category Axis to see the note above Data Key. Select Validated export to show one row per month and clear the note.'
      }
    }
  },
  args: {
    isEditor: true,
    interactionLabel: 'duplicate-chart-rows-demo',
    config: {
      ...minimalChart,
      title: 'Monthly clinic visits',
      visualizationSubType: 'regular',
      orientation: 'vertical',
      xAxis: { dataKey: 'Month', type: 'categorical' },
      series: [{ dataKey: 'Visits' }],
      data: [
        { Month: 'January', Visits: 112, Export: 'Raw export' },
        { Month: 'January', Visits: 125, Export: 'Raw export' },
        { Month: 'February', Visits: 143, Export: 'Raw export' },
        { Month: 'March', Visits: 160, Export: 'Raw export' },
        { Month: 'January', Visits: 125, Export: 'Validated export' },
        { Month: 'February', Visits: 143, Export: 'Validated export' },
        { Month: 'March', Visits: 160, Export: 'Validated export' }
      ],
      filters: [{ columnName: 'Export', label: 'Export', filterStyle: 'dropdown', active: 'Raw export' }]
    } as ChartConfig
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await waitForEditor(canvas)
    await assertVisualizationRendered(canvasElement)
    await openAccordion(canvas, 'Date/Category Axis')

    const dataKey = await canvas.findByRole('combobox', { name: /^Data Key\b/ })
    const filter = await canvas.findByRole('combobox', { name: 'Filter by Export' })
    const getNote = () => canvas.queryByRole('note', { name: 'Duplicate rows' })
    const getChartState = () => ({
      hasNote: Boolean(getNote()),
      barCount: canvasElement.querySelectorAll('svg [class*="bar-group-"]').length
    })

    const note = canvas.getByRole('note', { name: 'Duplicate rows' })
    await expect(note).toHaveTextContent('Multiple rows share the same Date/Category Axis value in Month')
    await expect(note.closest('.accordion__panel')).toBe(dataKey.closest('.accordion__panel'))
    await expect(note.getBoundingClientRect().bottom).toBeLessThanOrEqual(dataKey.getBoundingClientRect().top)

    await performAndAssert(
      'The validated export clears the note and shows one bar per month',
      getChartState,
      async () => userEvent.selectOptions(filter, 'Validated export'),
      (before, after) => before.hasNote && !after.hasNote && after.barCount === 3
    )

    await performAndAssert(
      'Returning to the raw export restores the note',
      getChartState,
      async () => userEvent.selectOptions(filter, 'Raw export'),
      (before, after) => !before.hasNote && after.hasNote && after.barCount === 4
    )
    await expect(getNote()).toBeVisible()
  }
}
