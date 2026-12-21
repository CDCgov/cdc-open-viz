import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, userEvent, waitFor, within } from 'storybook/test'
import {
  assertRequiredFieldNavigation,
  createPacedStoryAction,
  openEditorAccordion,
  waitForEditor,
  waitForPresence
} from '@cdc/core/helpers/testing'
import lineConfig from '../../../chart/src/_stories/_mock/simplified_line.json'
import CdcEditor from '../CdcEditor'

const meta: Meta<typeof CdcEditor> = {
  title: 'Regression Tests/Shared/Required Fields/Chart',
  component: CdcEditor,
  parameters: { layout: 'fullscreen' },
  render: args => <CdcEditor {...args} config={structuredClone(args.config)} />
}

export default meta
type Story = StoryObj<typeof CdcEditor>

// Keep a shortcut check through the full editor while switching chart type in the same session.
export const SparkLineNavigationAfterChartTypeChange: Story = {
  args: {
    config: {
      ...lineConfig,
      dataUrl: '',
      series: [],
      xAxis: { ...lineConfig.xAxis, dataKey: '' }
    }
  },
  play: async context => {
    const { canvasElement, step } = context
    const canvas = within(canvasElement)
    const interact = createPacedStoryAction(step)
    await waitForEditor(canvas)
    await waitForPresence('.chart-required-fields-alerts', canvasElement)
    await openEditorAccordion(canvasElement, 'General')

    const chartType = canvas.getByRole('combobox', { name: /^Chart Type/ })
    await interact('Change the chart type to Spark Line', chartType, () =>
      userEvent.selectOptions(chartType, 'Spark Line')
    )
    await waitForPresence('.type-sparkline', canvasElement)
    await assertRequiredFieldNavigation(context, 'Data Series', 'Add Data Series', 'data-series')

    const series = canvas.getByRole('combobox', { name: /^Add Data Series/ })
    await interact('Add the Influenza series', series, async () => {
      await userEvent.selectOptions(series, 'Influenza')
      await waitFor(() => {
        expect(canvas.queryByRole('button', { name: 'Open Data Series and focus Add Data Series' })).toBeNull()
        expect(canvas.getByRole('button', { name: 'Open Date/Category Axis and focus Data Key' })).toBeVisible()
      })
    })
    await assertRequiredFieldNavigation(context, 'Date/Category Axis', 'Data Key', 'date-category-axis')
  }
}
