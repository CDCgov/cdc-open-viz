import type { Meta, StoryObj } from '@storybook/react-vite'
import { csvParse } from 'd3'
import { expect, userEvent, waitFor, within } from 'storybook/test'
import { createPacedStoryAction, waitForEditor } from '@cdc/core/helpers/testing'
import waffleConfig from '../../../waffle-chart/examples/minimal-example.json'
import gaugeConfig from '../../../waffle-chart/examples/tp5-gauge.json'
import CdcEditor from '../CdcEditor'
import {
  addDataPointFilter,
  dataPointFilterRows,
  openFilterStoryPanel,
  verifyDataPointFilter
} from './regressionFilters'
import { WAFFLE_CSV, expectMetricAndNodes, metric } from './waffleRegression'

const meta: Meta<typeof CdcEditor> = {
  title: 'Regression Tests/Shared/Filters/Waffle Chart',
  component: CdcEditor,
  parameters: { layout: 'fullscreen' },
  render: args => <CdcEditor {...args} config={structuredClone(args.config)} />
}

export default meta
type Story = StoryObj<typeof CdcEditor>

// Data-point filtering from GAUGE-001.
export const GaugeDataPointFilter: Story = {
  args: {
    config: {
      ...gaugeConfig,
      data: [
        { Category: 'Total', Current: 40 },
        { Category: 'Other', Current: 20 },
        { Category: 'Zero', Current: 0 }
      ],
      filters: [],
      dataColumn: 'Current',
      dataFunction: 'Sum',
      showPercent: false,
      showDenominator: false,
      prefix: '$',
      suffix: ' total',
      valueDescription: 'of all',
      roundToPlace: 2
    }
  },
  play: async ({ canvasElement, step }) => {
    await verifyDataPointFilter(
      canvasElement,
      step,
      'Column',
      '.cove-waffle-chart__data--primary',
      '$60.00 total of all',
      '$20.00 total of all'
    )
  }
}

export const GaugeFilteredTrend: Story = {
  args: {
    config: {
      ...gaugeConfig,
      data: [
        { Current: 40, Status: 'High' },
        { Current: 20, Status: 'Low' },
        { Current: 0, Status: 'Stable' }
      ],
      filters: [],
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
    await addDataPointFilter(canvasElement, user, 'Status', 'High', 'Column', interact)
    await waitFor(() => expect(metric(canvasElement)).toContain('40'))
    const high = canvas
      .getByText('High', { selector: '.cove-accordion__panel-col' })
      .closest<HTMLElement>('.cove-accordion__panel-row')!
    const direction = within(high).getByRole('combobox')
    await interact('Map High to a downward trend', direction, () => user.selectOptions(direction, 'down'))
    const downLabel = canvas.getByLabelText('Down Label')
    await interact('Set the Down Label and verify the Gauge displays Decreasing', downLabel, async () => {
      await user.type(downLabel, 'Decreasing')
      await waitFor(() => {
        expect(canvasElement.querySelector('.cove-trend-arrow__label')).toHaveTextContent('Decreasing')
      })
    })
  }
}

const waffleData = [...csvParse(WAFFLE_CSV)]
const waffleFilterConfig = {
  ...waffleConfig,
  data: waffleData,
  formattedData: waffleData,
  dataColumn: 'Participants',
  filters: []
}

// The two filters combine rather than replacing one another.
export const WaffleFilterCombination: Story = {
  args: { config: waffleFilterConfig },
  play: async ({ canvasElement, step }) => {
    const canvas = within(canvasElement)
    const user = userEvent.setup()
    const interact = createPacedStoryAction(step, { delayMultiplier: 2 })
    await waitForEditor(canvas)
    await openFilterStoryPanel(canvas, user, interact, 'Data')
    await expectMetricAndNodes(canvasElement, '60%', 60)

    await addDataPointFilter(canvasElement, user, 'Region', 'North', 'Column', interact)
    await expectMetricAndNodes(canvasElement, '30%', 30)
    await addDataPointFilter(canvasElement, user, 'Year', '2024', 'Column', interact)
    await expectMetricAndNodes(canvasElement, '20%', 20)
    expect(dataPointFilterRows(canvasElement)).toHaveLength(2)
  }
}

export const WaffleFilterRemoval: Story = {
  tags: ['!dev'],
  args: {
    config: {
      ...waffleFilterConfig,
      filters: [
        { id: 1, columnName: 'Region', columnValue: 'North' },
        { id: 2, columnName: 'Year', columnValue: '2024' }
      ]
    }
  },
  play: async ({ canvasElement, step }) => {
    const canvas = within(canvasElement)
    const user = userEvent.setup()
    const interact = createPacedStoryAction(step)
    await waitForEditor(canvas)
    await openFilterStoryPanel(canvas, user, interact, 'Data')
    await expectMetricAndNodes(canvasElement, '20%', 20)
    const [region, year] = dataPointFilterRows(canvasElement)
    await user.click(within(year).getByRole('button', { name: 'Remove', exact: true }))
    await waitFor(() => expect(dataPointFilterRows(canvasElement)).toHaveLength(1))
    await expectMetricAndNodes(canvasElement, '30%', 30)
    await user.click(within(region).getByRole('button', { name: 'Remove', exact: true }))
    await waitFor(() => expect(dataPointFilterRows(canvasElement)).toHaveLength(0))
    await expectMetricAndNodes(canvasElement, '60%', 60)
  }
}
