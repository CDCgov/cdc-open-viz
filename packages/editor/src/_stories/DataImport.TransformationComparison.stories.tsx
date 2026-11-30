import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, userEvent, within } from 'storybook/test'

import { DataTransform } from '@cdc/core/helpers/DataTransform'
import { performAndAssert, waitForEditor } from '@cdc/core/helpers/testing'
import ChartEditorConfig from '../../../chart/src/_stories/_mock/editor-tests/bar-chart-editor-test.json'

import CdcEditor from '../CdcEditor'

const sourceData = [
  { Year: '2023', Measure: 'Cases', Value: 10, Region: 'North' },
  { Year: '2023', Measure: 'Deaths', Value: 1, Region: 'North' },
  { Year: '2024', Measure: 'Cases', Value: 12, Region: 'North' },
  { Year: '2024', Measure: 'Deaths', Value: 2, Region: 'North' }
]

const dataDescription = {
  horizontal: false,
  series: true,
  singleRow: false,
  seriesKey: 'Measure',
  xKey: 'Year',
  valueKeysTallSupport: ['Value'],
  ignoredKeys: []
}

const config = {
  ...ChartEditorConfig,
  dataUrl: undefined,
  dataFileName: 'developer-comparison.csv',
  dataFileSourceType: 'file',
  data: sourceData,
  dataDescription,
  formattedData: new DataTransform().developerStandardize(sourceData, dataDescription)
}

const meta: Meta<typeof CdcEditor> = {
  title: 'Components/Pages/CdcEditor/Data Import Transformation Comparison',
  component: CdcEditor
}

export default meta

type Story = StoryObj<typeof CdcEditor>

export const DeveloperComparison: Story = {
  args: { config },
  beforeEach: () => {
    const originalUrl = window.location.href
    const developerUrl = new URL(originalUrl)
    developerUrl.searchParams.set('isCoveDeveloper', 'true')
    window.history.replaceState({}, '', developerUrl)
    return () => window.history.replaceState({}, '', originalUrl)
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const user = userEvent.setup()

    await waitForEditor(canvas)
    await user.click(canvas.getByText('2. Import Data'))

    const rightPane = canvasElement.querySelector<HTMLElement>('.right-col')!
    const leftPane = canvasElement.querySelector<HTMLElement>('.left-col')!
    const right = within(rightPane)
    const left = within(leftPane)
    const previewTab = await right.findByRole('tab', { name: 'Data Preview' })
    const comparisonTab = right.getByRole('tab', { name: 'Data Comparison' })

    expect(previewTab).toHaveAttribute('aria-selected', 'true')
    expect(rightPane.querySelector('table.data-table')).toBeVisible()

    await user.click(comparisonTab)

    expect(comparisonTab).toHaveAttribute('aria-selected', 'true')
    expect(right.getByLabelText('Original data JSON')).toHaveTextContent('"Measure": "Cases"')
    expect(right.getByLabelText('Formatted data JSON')).toHaveTextContent('"Cases": 10')
    expect(left.queryByLabelText('Original data JSON')).not.toBeInTheDocument()
    expect(rightPane.querySelector('table.data-table')).not.toBeVisible()

    await performAndAssert(
      'Changing Describe Data updates the right-pane formatted comparison',
      () => right.getByLabelText('Formatted data JSON').textContent,
      async () => user.click(left.getByRole('button', { name: /^Horizontal/ })),
      (before, after) => Boolean(after && after !== before)
    )

    expect(comparisonTab).toHaveAttribute('aria-selected', 'true')
  }
}
