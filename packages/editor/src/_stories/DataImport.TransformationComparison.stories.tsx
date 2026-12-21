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

const getTableStyles = (table: HTMLElement) => {
  const header = getComputedStyle(table.querySelector('thead th')!)
  const cell = getComputedStyle(table.querySelector('tbody td')!)
  return {
    headerBackground: header.backgroundColor,
    headerColor: header.color,
    headerPadding: header.padding,
    cellBackground: cell.backgroundColor,
    cellShadow: cell.boxShadow,
    cellPadding: cell.padding
  }
}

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
    const previewHeader = right.getByRole('heading', { name: 'Data Preview' }).closest('header')!
    expect(getComputedStyle(previewHeader).backgroundColor).toBe('rgba(0, 0, 0, 0)')
    const previewTable = rightPane.querySelector<HTMLElement>('table.data-table')!
    expect(previewTable).toBeVisible()
    const previewStyles = getTableStyles(previewTable)
    const pagination = right.getByRole('navigation', { name: 'Data preview pagination' })
    const pager = within(pagination)
    const pageCount = pager.getByText('Page 1 of 1').getBoundingClientRect()
    const previous = pager.getByRole('button', { name: 'Previous Page' }).getBoundingClientRect()
    const next = pager.getByRole('button', { name: 'Next Page' }).getBoundingClientRect()
    const viewport = previewTable.parentElement!.getBoundingClientRect()
    const search = right.getByRole('searchbox').getBoundingClientRect()

    expect(search.left).toBeCloseTo(viewport.left, 0)
    expect(search.right).toBeCloseTo(viewport.right, 0)
    expect(previous.right).toBeLessThan(pageCount.left)
    expect(pageCount.right).toBeLessThan(next.left)
    expect(Math.abs((pageCount.left + pageCount.right) / 2 - (viewport.left + viewport.right) / 2)).toBeLessThan(1)
    expect(Math.abs((pageCount.top + pageCount.bottom) / 2 - (previous.top + previous.bottom) / 2)).toBeLessThan(1)
    expect(Math.abs((pageCount.top + pageCount.bottom) / 2 - (next.top + next.bottom) / 2)).toBeLessThan(1)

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

    await user.click(right.getByRole('tab', { name: 'Data Description' }))
    const description = within(right.getByRole('tabpanel', { name: 'Data Description' }))
    const sampleTable = description.getByRole('table', { name: 'First 4 rows' })
    const summaryTable = description.getByRole('table', { name: 'Column summary' })
    expect(getTableStyles(sampleTable)).toEqual(previewStyles)
    expect(getTableStyles(summaryTable)).toEqual(previewStyles)
    const selectionRegion = description.getByRole('region', { name: 'Describe Data selections' })
    const selections = within(selectionRegion)
    expect(selections.getByText('Horizontal')).toBeVisible()
    expect(selections.getByText('Multiple series')).toBeVisible()
    expect(selections.getByText('Measure')).toBeVisible()
    expect(selections.queryByText('Series layout')).not.toBeInTheDocument()
    expect(description.getByText(/4 rows × 4 columns/)).toBeVisible()
    expect(within(sampleTable).getAllByRole('cell', { name: 'Cases' })).toHaveLength(2)
    expect(
      within(summaryTable).getByRole('row', {
        name: 'Value Numeric 4 0 4 1 6.25 12'
      })
    ).toBeVisible()

    await performAndAssert(
      'Changing orientation updates the Describe Data selections summary',
      () => selectionRegion.textContent,
      async () => user.click(left.getByRole('button', { name: /^Vertical/ })),
      (before, after) => Boolean(after?.includes('Vertical') && after !== before)
    )

    expect(selections.getByText('Multiple Rows')).toBeVisible()
    expect(selections.getByText('Year')).toBeVisible()
    expect(selections.getByText('Value')).toBeVisible()
    expect(selections.getByText('None')).toBeVisible()

    const ignoredColumnField = left.getByText(/Which properties in the dataset should be ignored/).parentElement!
    await user.selectOptions(within(ignoredColumnField).getByRole('combobox'), 'Region')
    expect(selections.getByText('Region')).toBeVisible()

    const multipleRowsCard = left.getByRole('button', { name: 'Multiple Rows' })
    const singleRowCard = left.getByRole('button', { name: 'Single Row' })
    expect(multipleRowsCard).toHaveAttribute('aria-pressed', 'true')
    expect(getComputedStyle(multipleRowsCard).borderTopWidth).toBe('5px')
    expect(getComputedStyle(singleRowCard).borderTopWidth).toBe('1px')

    await user.click(singleRowCard)
    expect(singleRowCard).toHaveAttribute('aria-pressed', 'true')
    expect(getComputedStyle(singleRowCard).borderTopWidth).toBe('5px')
    expect(getComputedStyle(multipleRowsCard).borderTopWidth).toBe('1px')
    expect(selections.getByText('Single Row')).toBeVisible()
    expect(selections.queryByText('Series column')).not.toBeInTheDocument()
    expect(selections.queryByText('Ignored columns')).not.toBeInTheDocument()

    await user.click(left.getByRole('button', { name: 'No', exact: true }))
    expect(selections.getByText('Single series')).toBeVisible()
    expect(selections.queryByText('Series layout')).not.toBeInTheDocument()

    const sourceTable = within(left.getByRole('table', { name: 'Data Source' }))
    await user.click(sourceTable.getByRole('button', { name: 'Preview' }))
    expect(previewTab).toHaveAttribute('aria-selected', 'true')
    expect(rightPane.querySelector('table.data-table')).toBeVisible()
  }
}
