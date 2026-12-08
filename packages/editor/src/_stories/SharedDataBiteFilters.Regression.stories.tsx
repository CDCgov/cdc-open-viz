import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, userEvent, waitFor, within } from 'storybook/test'
import { createPacedStoryAction, waitForAbsence, waitForEditor } from '@cdc/core/helpers/testing'
import dataBiteConfig from '../../../data-bite/examples/tp5-style.json'
import CdcEditor from '../CdcEditor'
import { addDataPointFilter, openFilterStoryPanel, verifyDataPointFilter } from './regressionFilters'

const meta: Meta<typeof CdcEditor> = {
  title: 'Regression Tests/Shared Scripts/Filters/Data Bite',
  component: CdcEditor,
  parameters: { layout: 'fullscreen' },
  render: args => <CdcEditor {...args} config={structuredClone(args.config)} />
}

export default meta
type Story = StoryObj<typeof CdcEditor>

// Data-point filtering from DB-001.
export const DataBiteDataPointFilter: Story = {
  name: 'Data Point Filter',
  args: {
    config: {
      ...dataBiteConfig,
      data: [
        { Category: 'Total', Current: 1234 },
        { Category: 'Other', Current: 5678 },
        { Category: 'Zero', Current: 0 }
      ],
      dataColumn: 'Current',
      dataFunction: 'Mean (Average)',
      dataFormat: { commas: true, ignoreZeros: true, prefix: '$', suffix: ' total', roundToPlace: 2 }
    }
  },
  play: async ({ canvasElement, step }) => {
    await verifyDataPointFilter(
      canvasElement,
      step,
      'Column Name',
      '.cdc-callout__value',
      '$3,456.00 total',
      '$5,678.00 total'
    )
  }
}

export const FilteredCategoricalTrend: Story = {
  args: {
    config: {
      ...dataBiteConfig,
      data: [
        { Current: 1234, Status: 'High' },
        { Current: 5678, Status: 'Low' },
        { Current: 0, Status: 'Stable' }
      ],
      dataColumn: 'Current',
      dataFunction: 'Mean (Average)'
    }
  },
  play: async ({ canvasElement, step }) => {
    const canvas = within(canvasElement)
    const user = userEvent.setup()
    const interact = createPacedStoryAction(step, { delayMultiplier: 2 })
    await waitForEditor(canvas)
    await openFilterStoryPanel(canvas, user, interact, 'Data')

    const mode = canvas.getByLabelText(/^Trend Mode/)
    await interact('Use a categorical trend', mode, () => user.selectOptions(mode, 'categorical'))
    const column = await canvas.findByLabelText(/^Trend Column/)
    await interact('Use Status for the trend', column, () => user.selectOptions(column, 'Status'))
    const filter = await addDataPointFilter(canvasElement, user, 'Status', 'High', 'Column Name', interact)
    await waitFor(() => expect(canvasElement.querySelector('.cdc-callout__value')).toHaveTextContent(/^1,234$/))

    const highTrendControl = within(
      canvas.getByText('High', { selector: '.cove-accordion__panel-col' }).parentElement!
    ).getByRole('combobox')
    await interact('Map High to a downward trend', highTrendControl, () => user.selectOptions(highTrendControl, 'down'))
    expect(highTrendControl).toHaveValue('down')
    expect(canvas.getByLabelText('Data Function')).toHaveValue('Mean (Average)')
    expect(mode).toHaveValue('categorical')
    expect(column).toHaveValue('Status')

    const addMapping = canvas.getByRole('button', { name: 'Add Trend Mapping' })
    await interact('Add a custom trend mapping', addMapping, () => user.click(addMapping))
    const customInput = await canvas.findByPlaceholderText('Enter value')
    await interact('Name the custom trend mapping', customInput, () => user.type(customInput, 'Custom trend'))
    const removeMapping = within(customInput.closest<HTMLElement>('.cove-accordion__panel-row')!).getByTitle(
      'Remove mapping'
    )
    await interact('Remove the custom mapping', removeMapping, async () => {
      await user.click(removeMapping)
      await waitForAbsence('input[placeholder="Enter value"]', canvasElement)
    })
    expect(highTrendControl).toBeInTheDocument()
    expect(within(filter).getByLabelText('Column Name')).toHaveValue('Status')
    expect(within(filter).getByLabelText('Column Value')).toHaveValue('High')
  }
}
