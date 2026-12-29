import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, userEvent, waitFor, within } from 'storybook/test'

import { DataTransform } from '@cdc/core/helpers/DataTransform'
import { openAccordion, performAndAssert, waitForEditor } from '@cdc/core/helpers/testing'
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
    tableLayout: getComputedStyle(table).tableLayout,
    headerBackground: header.backgroundColor,
    headerColor: header.color,
    headerPadding: header.padding,
    cellBackground: cell.backgroundColor,
    cellShadow: cell.boxShadow,
    cellPadding: cell.padding,
    cellOverflow: cell.overflow,
    cellTextOverflow: cell.textOverflow
  }
}

export const ReopenWithPartialRoles: Story = {
  args: {
    config: {
      ...config,
      data: [sourceData[0], sourceData[2]],
      dataDescription: { horizontal: false, series: true, singleRow: false, seriesKey: 'Measure' },
      formattedData: undefined,
      series: [],
      table: { ...config.table, expanded: true, showVertical: true },
      yAxis: { ...config.yAxis, min: '', max: '' }
    }
  },
  play: async context => {
    const canvas = within(context.canvasElement)
    await waitForEditor(canvas)
    await openAccordion(canvas, 'Data Series')
    await userEvent.selectOptions(await canvas.findByRole('combobox', { name: /^Add Data Series/ }), 'Value')

    await waitFor(() => {
      const rows = context.canvasElement.querySelectorAll('.cove-visualization__body table.data-table tbody tr')
      expect(rows).toHaveLength(2)
      for (const [index, value] of ['10.0', '12.0'].entries()) {
        expect(within(rows[index]).getByRole('gridcell', { name: value })).toBeVisible()
      }
    })
  }
}

const comparisonDataUrl = '/data-import-comparison.json'

export const ReturnToImportWithUrlSource: Story = {
  args: {
    config: {
      ...config,
      data: undefined,
      formattedData: undefined,
      dataUrl: comparisonDataUrl,
      dataFileSourceType: 'url'
    }
  },
  beforeEach: () => {
    const originalFetch = window.fetch
    window.fetch = (input, options) =>
      String(input).endsWith(comparisonDataUrl)
        ? Promise.resolve(Response.json(sourceData))
        : originalFetch(input, options)
    return () => {
      window.fetch = originalFetch
    }
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await waitForEditor(canvas)
    await userEvent.click(canvas.getByText('2. Import Data'))
    await userEvent.click(await canvas.findByRole('tab', { name: 'Data Comparison' }))

    const original = within(canvas.getByRole('table', { name: 'Original data' }))
    const formatted = within(canvas.getByRole('table', { name: 'Formatted data' }))
    expect(original.getByRole('columnheader', { name: 'Measure' })).toBeVisible()
    expect(original.queryByRole('columnheader', { name: 'Cases' })).not.toBeInTheDocument()
    expect(formatted.getByRole('columnheader', { name: 'Cases' })).toBeVisible()
    expect(formatted.queryByRole('columnheader', { name: 'Measure' })).not.toBeInTheDocument()
  }
}

export const DataComparison: Story = {
  args: { config },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const user = userEvent.setup()

    await waitForEditor(canvas)
    await openAccordion(canvas, 'Data Series')
    const savedConfigs: Array<{ data?: typeof sourceData; series?: Array<{ dataKey: string }> }> = []
    const captureConfig = (event: Event) => savedConfigs.push(JSON.parse((event as CustomEvent<string>).detail))
    window.addEventListener('updateVizConfig', captureConfig)
    try {
      await user.selectOptions(await canvas.findByRole('combobox', { name: /^Add Data Series/ }), 'Cases')
      await waitFor(() => {
        const savedConfig = savedConfigs[savedConfigs.length - 1]
        expect(savedConfig?.series).toEqual(expect.arrayContaining([expect.objectContaining({ dataKey: 'Cases' })]))
        expect(savedConfig.data).toEqual(sourceData)
      })
    } finally {
      window.removeEventListener('updateVizConfig', captureConfig)
    }
    await user.click(canvas.getByText('2. Import Data'))

    const rightPane = canvasElement.querySelector<HTMLElement>('.right-col')!
    const leftPane = canvasElement.querySelector<HTMLElement>('.left-col')!
    const right = within(rightPane)
    const left = within(leftPane)
    const previewTab = await right.findByRole('tab', { name: 'Data Preview' })
    const comparisonTab = right.getByRole('tab', { name: 'Data Comparison' })
    const dataConfiguration = left.getByRole('heading', { name: 'Data Configuration' })
    const orientationPrompt = left.getByText('How are the values arranged in your file?')
    const verticalCard = left.getByRole('button', { name: 'Vertical - Values go down a column' })
    const horizontalCard = left.getByRole('button', { name: 'Horizontal - Values go across a row' })

    expect(dataConfiguration.compareDocumentPosition(orientationPrompt) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(orientationPrompt.compareDocumentPosition(verticalCard) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(orientationPrompt.compareDocumentPosition(horizontalCard) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()

    expect(previewTab).toHaveAttribute('aria-selected', 'true')
    const previewHeader = right.getByRole('heading', { name: 'Data Preview' }).closest('header')!
    expect(getComputedStyle(previewHeader).backgroundColor).toBe('rgba(0, 0, 0, 0)')
    const previewTable = rightPane.querySelector<HTMLElement>('table.data-table')!
    expect(previewTable).toBeVisible()
    expect(
      within(previewTable)
        .getAllByRole('columnheader', { hidden: true })
        .map(header => header.textContent?.trim())
    ).toEqual(['Year', 'Measure', 'Value', 'Region'])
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
    expect(pagination.getBoundingClientRect().top - viewport.bottom).toBeGreaterThanOrEqual(12)
    expect(previous.right).toBeLessThan(pageCount.left)
    expect(pageCount.right).toBeLessThan(next.left)
    expect(Math.abs((pageCount.left + pageCount.right) / 2 - (viewport.left + viewport.right) / 2)).toBeLessThan(1)
    expect(Math.abs((pageCount.top + pageCount.bottom) / 2 - (previous.top + previous.bottom) / 2)).toBeLessThan(1)
    expect(Math.abs((pageCount.top + pageCount.bottom) / 2 - (next.top + next.bottom) / 2)).toBeLessThan(1)

    await user.click(comparisonTab)

    expect(comparisonTab).toHaveAttribute('aria-selected', 'true')
    const originalTable = right.getByRole('table', { name: 'Original data' })
    const formattedTable = right.getByRole('table', { name: 'Formatted data' })
    expect(within(originalTable).getByRole('columnheader', { name: 'Measure' })).toBeVisible()
    expect(within(formattedTable).getByRole('columnheader', { name: 'Cases' })).toBeVisible()
    expect(within(formattedTable).getByRole('cell', { name: '10' })).toBeVisible()
    expect(within(formattedTable).getByRole('columnheader', { name: 'Region' })).toBeVisible()
    expect(getTableStyles(originalTable)).toEqual(previewStyles)
    expect(getTableStyles(formattedTable)).toEqual(previewStyles)
    expect(formattedTable.getBoundingClientRect().top).toBeGreaterThan(originalTable.getBoundingClientRect().bottom)
    expect(left.queryByRole('table', { name: 'Original data' })).not.toBeInTheDocument()
    expect(previewTable).not.toBeVisible()

    const valueRole = left.getByRole('combobox', { name: 'Use Value for' })
    await user.selectOptions(valueRole, 'valueKeysTallSupport')
    expect(right.queryByRole('table', { name: 'Formatted data' })).not.toBeInTheDocument()
    expect(right.getByText(/remaining column roles.*\(Data Value\)/)).toBeVisible()
    expect(left.getByRole('button', { name: 'Configure your visualization' })).toBeEnabled()
    await user.selectOptions(valueRole, 'valueKeysTallSupport')
    const updatedTable = within(right.getByRole('table', { name: 'Formatted data' }))
    expect(updatedTable.getByRole('columnheader', { name: 'Cases' })).toBeVisible()
    expect(updatedTable.getByRole('cell', { name: '10' })).toBeVisible()
    expect(updatedTable.getByRole('cell', { name: '12' })).toBeVisible()

    await performAndAssert(
      'Changing Describe Data updates the right-pane formatted comparison',
      () => right.getByRole('table', { name: 'Formatted data' }).textContent,
      async () => user.click(left.getByRole('button', { name: 'Horizontal - Values go across a row' })),
      (before, after) => Boolean(after && after !== before)
    )

    expect(comparisonTab).toHaveAttribute('aria-selected', 'true')
    const horizontalTable = within(right.getByRole('table', { name: 'Formatted data' }))
    const formattedValueRow = horizontalTable.getAllByRole('cell', { name: 'Value' })[0].closest('tr')!
    expect(within(formattedValueRow).getByRole('cell', { name: '12' })).toBeVisible()
    expect(within(formattedValueRow).getByRole('cell', { name: '2' })).toBeVisible()
    expect(within(originalTable).getByRole('columnheader', { name: 'Measure' })).toBeVisible()

    await user.click(right.getByRole('tab', { name: 'Data Description' }))
    const description = within(right.getByRole('tabpanel', { name: 'Data Description' }))
    const sampleTable = description.getByRole('table', { name: 'First 4 rows' })
    const summaryTable = description.getByRole('table', { name: 'Column summary' })
    expect(getTableStyles(sampleTable)).toEqual(previewStyles)
    expect(getTableStyles(summaryTable)).toEqual(previewStyles)
    const selectionRegion = description.getByRole('region', { name: 'Describe Data selections' })
    const selectionsPadding = getComputedStyle(selectionRegion)
    expect(parseFloat(selectionsPadding.paddingInlineStart)).toBeGreaterThan(12)
    expect(parseFloat(selectionsPadding.paddingInlineEnd)).toBeGreaterThan(12)
    const selections = within(selectionRegion)
    expect(selections.getByText('Horizontal')).toBeVisible()
    expect(selections.getByText('Multiple Series')).toBeVisible()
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
      async () => user.click(left.getByRole('button', { name: 'Vertical - Values go down a column' })),
      (before, after) => Boolean(after?.includes('Vertical') && after !== before)
    )

    expect(selections.getByText('Series are in separate rows')).toBeVisible()
    expect(selections.getByText('Year')).toBeVisible()
    expect(selections.getByText('Value')).toBeVisible()
    expect(selections.getByText('None')).toBeVisible()

    const assignments = within(left.getByRole('table', { name: 'What does each column represent?' }))
    expect(assignments.getByRole('combobox', { name: 'Use Measure for' })).toHaveDisplayValue('Series')
    expect(assignments.getByRole('combobox', { name: 'Use Year for' })).toHaveDisplayValue('Category')
    expect(assignments.getByRole('combobox', { name: 'Use Value for' })).toHaveDisplayValue('Data Value')
    await user.selectOptions(assignments.getByRole('combobox', { name: 'Use Region for' }), 'ignoredKeys')
    expect(selections.getByText('Region')).toBeVisible()

    const multipleRowsCard = left.getByRole('button', { name: 'Series are in separate rows' })
    const singleRowCard = left.getByRole('button', { name: 'Series are in separate columns' })
    expect(multipleRowsCard).toHaveAttribute('aria-pressed', 'true')
    expect(getComputedStyle(multipleRowsCard).borderTopWidth).toBe('5px')
    expect(getComputedStyle(singleRowCard).borderTopWidth).toBe('1px')
    const initialCheck = multipleRowsCard.querySelector('.cove-data-designer__choice-check')!
    expect(getComputedStyle(initialCheck).borderRadius).toBe('50%')
    const selectedBackground = getComputedStyle(multipleRowsCard).backgroundColor
    const unselectedBackground = getComputedStyle(singleRowCard).backgroundColor
    expect(selectedBackground).not.toBe(unselectedBackground)
    const singleRowTitle = within(singleRowCard).getByText('Series are in separate columns')
    const titleBoundsBefore = singleRowTitle.getBoundingClientRect()
    const cardBoundsBefore = singleRowCard.getBoundingClientRect()
    const singleRowCheck = singleRowCard.querySelector('.cove-data-designer__choice-check')!
    expect(singleRowCheck).not.toBeVisible()

    await user.click(singleRowCard)
    expect(singleRowCard).toHaveAttribute('aria-pressed', 'true')
    expect(getComputedStyle(singleRowCard).borderTopWidth).toBe('5px')
    expect(getComputedStyle(multipleRowsCard).borderTopWidth).toBe('1px')
    expect(getComputedStyle(singleRowCard).backgroundColor).toBe(selectedBackground)
    expect(getComputedStyle(multipleRowsCard).backgroundColor).toBe(unselectedBackground)
    expect(singleRowCheck).toBeVisible()
    expect(initialCheck).not.toBeVisible()
    const titleBoundsAfter = singleRowTitle.getBoundingClientRect()
    const cardBoundsAfter = singleRowCard.getBoundingClientRect()
    const checkBounds = singleRowCheck.getBoundingClientRect()
    expect(cardBoundsAfter.right - checkBounds.right).toBeGreaterThan(8)
    expect(checkBounds.top - cardBoundsAfter.top).toBeGreaterThan(8)
    expect(titleBoundsAfter.right).toBeLessThan(checkBounds.left)
    expect(titleBoundsAfter.left - cardBoundsAfter.left).toBeCloseTo(titleBoundsBefore.left - cardBoundsBefore.left)
    expect(titleBoundsAfter.top - cardBoundsAfter.top).toBeCloseTo(titleBoundsBefore.top - cardBoundsBefore.top)
    expect(titleBoundsAfter.width).toBeCloseTo(titleBoundsBefore.width)
    expect(selections.getByText('Series are in separate columns')).toBeVisible()
    expect(selections.queryByText('Series column')).not.toBeInTheDocument()
    expect(selections.queryByText('Ignored columns')).not.toBeInTheDocument()

    const seriesChoices = within(
      left.getByRole('group', { name: 'Does your file contain a single series or multiple series?' })
    )
    const oneSeries = seriesChoices.getByRole('button', { name: 'One Series' })
    const multipleSeries = seriesChoices.getByRole('button', { name: 'Multiple Series' })
    expect(multipleSeries).toHaveAttribute('aria-pressed', 'true')

    let savedSeries: boolean | undefined
    const readSeries = (event: Event) => {
      savedSeries = JSON.parse((event as CustomEvent<string>).detail).dataDescription?.series
    }
    window.addEventListener('updateVizConfig', readSeries)
    try {
      await performAndAssert(
        'One Series saves false',
        () => savedSeries,
        () => user.click(oneSeries),
        (_, after) => after === false
      )
      expect(selections.getByText('One Series')).toBeVisible()
      expect(selections.queryByText('Series layout')).not.toBeInTheDocument()

      await performAndAssert(
        'Multiple Series saves true',
        () => savedSeries,
        () => user.click(multipleSeries),
        (_, after) => after === true
      )
      expect(selections.getByText('Multiple Series')).toBeVisible()
      expect(selections.getByText('Series are in separate columns')).toBeVisible()
    } finally {
      window.removeEventListener('updateVizConfig', readSeries)
    }

    const sourceTable = within(left.getByRole('table', { name: 'Data Source' }))
    await user.click(sourceTable.getByRole('button', { name: 'Preview' }))
    expect(previewTab).toHaveAttribute('aria-selected', 'true')
    expect(rightPane.querySelector('table.data-table')).toBeVisible()
  }
}
