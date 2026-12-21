import React from 'react'
import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import DataPreviewPanel from './DataPreviewPanel'

const enableDeveloperMode = () => window.history.replaceState({}, '', '/?isCoveDeveloper=true')

const preview = <div>Existing preview table</div>

describe('DataPreviewPanel', () => {
  afterEach(() => window.history.replaceState({}, '', '/'))

  it.each([
    ['developer mode is off', false, true],
    ['the flow is ineligible', true, false]
  ])('keeps the existing preview unchanged when %s', (_label, developerMode, eligible) => {
    if (developerMode) enableDeveloperMode()

    render(
      <DataPreviewPanel data={[{ Year: '2023' }]} formattedData={[{ Year: '2023' }]} eligible={eligible}>
        {preview}
      </DataPreviewPanel>
    )

    expect(screen.getByText('Existing preview table')).toBeVisible()
    expect(screen.queryByRole('tablist', { name: 'Data preview display' })).not.toBeInTheDocument()
  })

  it('defaults to Data Preview and switches bidirectionally with accessible tabs', async () => {
    enableDeveloperMode()
    const user = userEvent.setup()

    render(
      <DataPreviewPanel data={[{ Year: '2023', Value: 10 }]} formattedData={[{ Year: '2023', Cases: 10 }]} eligible>
        {preview}
      </DataPreviewPanel>
    )

    const previewTab = screen.getByRole('tab', { name: 'Data Preview' })
    const comparisonTab = screen.getByRole('tab', { name: 'Data Comparison' })
    expect(previewTab).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByText('Existing preview table')).toBeVisible()
    expect(screen.queryByRole('table', { name: 'Original data' })).not.toBeInTheDocument()

    await user.click(comparisonTab)

    expect(comparisonTab).toHaveAttribute('aria-selected', 'true')
    const tables = screen.getAllByRole('table')
    expect(tables).toEqual([
      screen.getByRole('table', { name: 'Original data' }),
      screen.getByRole('table', { name: 'Formatted data' })
    ])
    expect(within(tables[0]).getByRole('columnheader', { name: 'Value' })).toBeVisible()
    expect(within(tables[0]).getByRole('cell', { name: '10' })).toBeVisible()
    expect(within(tables[1]).getByRole('columnheader', { name: 'Cases' })).toBeVisible()
    expect(screen.getByText('Existing preview table')).not.toBeVisible()

    await user.keyboard('{ArrowLeft}')

    expect(previewTab).toHaveFocus()
    expect(previewTab).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByText('Existing preview table')).toBeVisible()
  })

  it('shows original data and names the roles still needed for the formatted preview', async () => {
    enableDeveloperMode()
    const user = userEvent.setup()

    render(
      <DataPreviewPanel
        data={[{ Year: '2023', Measure: 'Cases', Value: 10 }]}
        dataDescription={{ horizontal: false, series: true, singleRow: false, seriesKey: 'Measure' }}
        eligible
      >
        {preview}
      </DataPreviewPanel>
    )
    await user.click(screen.getByRole('tab', { name: 'Data Comparison' }))

    expect(screen.getByRole('table', { name: 'Original data' })).toBeInTheDocument()
    expect(screen.queryByRole('table', { name: 'Formatted data' })).not.toBeInTheDocument()
    expect(
      screen.getByText(
        /remaining column roles.*\(Category, Data Value\).*continue to Configure with the original columns/
      )
    ).toBeVisible()
  })

  it('describes all source rows and previews the first five with keyboard-accessible tabs', async () => {
    enableDeveloperMode()
    const user = userEvent.setup()
    const data = [
      { Value: '01', Label: 'North', Flag: false },
      { Value: 1, Label: 'North', Flag: true },
      { Value: '4', Label: '', Flag: null },
      { Value: null, Label: 'South' },
      { Value: ' ' },
      { Value: '6', Label: 'Sample limit', Extra: 'Late column' }
    ]
    render(
      <DataPreviewPanel data={data} formattedData={[{ Transformed: 12 }]} eligible>
        {preview}
      </DataPreviewPanel>
    )

    await user.tab()
    const previewTab = screen.getByRole('tab', { name: 'Data Preview' })
    expect(previewTab).toHaveFocus()
    fireEvent.keyDown(previewTab, { key: 'End' })

    const descriptionTab = screen.getByRole('tab', { name: 'Data Description' })
    expect(descriptionTab).toHaveFocus()
    const description = within(screen.getByRole('tabpanel', { name: 'Data Description' }))
    const selections = within(description.getByRole('region', { name: 'Describe Data selections' }))
    expect(selections.getAllByText('Not selected')).toHaveLength(2)
    expect(selections.queryByText('Series layout')).not.toBeInTheDocument()
    expect(description.getByText(/6 rows × 4 columns/)).toBeVisible()
    const sample = within(description.getByRole('table', { name: 'First 5 rows' }))
    expect(sample.getByRole('cell', { name: '01' })).toBeVisible()
    expect(sample.getByRole('cell', { name: 'false' })).toBeVisible()
    expect(sample.queryByRole('cell', { name: 'Sample limit' })).not.toBeInTheDocument()

    const summary = within(description.getByRole('table', { name: 'Column summary' }))
    expect(description.getAllByRole('table')).toEqual([
      description.getByRole('table', { name: 'Column summary' }),
      description.getByRole('table', { name: 'First 5 rows' })
    ])
    const getSummaryCells = (name: string) =>
      within(summary.getByRole('rowheader', { name }).closest('tr')!)
        .getAllByRole('cell')
        .map(cell => cell.textContent)
    expect(getSummaryCells('Value')).toEqual(['Numeric', '4', '2', '4', '1', '3', '6'])
    expect(getSummaryCells('Extra')).toEqual(['Text', '1', '5', '1', '—', '—', '—'])
    expect(summary.queryByRole('rowheader', { name: 'Transformed' })).not.toBeInTheDocument()

    fireEvent.keyDown(descriptionTab, { key: 'ArrowRight' })
    expect(previewTab).toHaveFocus()
    fireEvent.keyDown(previewTab, { key: 'ArrowLeft' })
    expect(descriptionTab).toHaveFocus()
    fireEvent.keyDown(descriptionTab, { key: 'Home' })
    expect(screen.getByText('Existing preview table')).toBeVisible()
  })

  it('limits both tables to five records, reports totals, and adds no paging', async () => {
    enableDeveloperMode()
    const user = userEvent.setup()
    const data = Array.from({ length: 6 }, (_, index) => ({ id: `source-${index + 1}` }))
    const formattedData = Array.from({ length: 7 }, (_, index) => ({ id: `formatted-${index + 1}` }))

    render(
      <DataPreviewPanel data={data} formattedData={formattedData} eligible>
        {preview}
      </DataPreviewPanel>
    )
    await user.click(screen.getByRole('tab', { name: 'Data Comparison' }))

    expect(screen.getByText('Showing 5 of 6 records')).toBeInTheDocument()
    expect(screen.getByText('Showing 5 of 7 records')).toBeInTheDocument()
    expect(screen.getByRole('table', { name: 'Original data' })).toHaveTextContent('source-5')
    expect(screen.getByRole('table', { name: 'Original data' })).not.toHaveTextContent('source-6')
    expect(screen.getByRole('table', { name: 'Formatted data' })).toHaveTextContent('formatted-5')
    expect(screen.getByRole('table', { name: 'Formatted data' })).not.toHaveTextContent('formatted-6')
    expect(screen.queryByText(/page/i)).not.toBeInTheDocument()
  })

  it('updates only the formatted table and count while preserving the active tab and original sample', async () => {
    enableDeveloperMode()
    const user = userEvent.setup()
    const data = [{ Year: '2023', Measure: 'Cases', Value: 10 }]
    const view = render(
      <DataPreviewPanel data={data} formattedData={[{ Year: '2023', Cases: 10 }]} eligible>
        {preview}
      </DataPreviewPanel>
    )

    await user.click(screen.getByRole('tab', { name: 'Data Comparison' }))
    const originalSample = screen.getByRole('table', { name: 'Original data' }).textContent

    view.rerender(
      <DataPreviewPanel
        data={data}
        formattedData={[
          { Year: '2023', Deaths: 1 },
          { Year: '2024', Deaths: 2 }
        ]}
        eligible
      >
        {preview}
      </DataPreviewPanel>
    )

    expect(screen.getByRole('tab', { name: 'Data Comparison' })).toHaveAttribute('aria-selected', 'true')
    const formatted = within(screen.getByRole('table', { name: 'Formatted data' }))
    expect(formatted.getByRole('columnheader', { name: 'Deaths' })).toBeVisible()
    expect(formatted.getByRole('cell', { name: '1' })).toBeVisible()
    expect(screen.getByText('Showing 2 of 2 records')).toBeInTheDocument()
    expect(screen.getByRole('table', { name: 'Original data' }).textContent).toBe(originalSample)
    expect(screen.getByRole('table', { name: 'Formatted data' }).closest('section')).toHaveAttribute(
      'aria-live',
      'polite'
    )
  })

  it('safely serializes circular references and bigint values', async () => {
    enableDeveloperMode()
    const user = userEvent.setup()
    const circular: Record<string, any> = { count: BigInt(10) }
    circular.self = circular

    render(
      <DataPreviewPanel data={[circular]} formattedData={[circular]} eligible>
        {preview}
      </DataPreviewPanel>
    )
    await user.click(screen.getByRole('tab', { name: 'Data Comparison' }))

    const original = within(screen.getByRole('table', { name: 'Original data' }))
    expect(original.getByRole('cell', { name: '10n' })).toBeVisible()
    expect(original.getByRole('cell', { name: /\[Circular\]/ })).toBeVisible()
  })

  it('serializes repeated shared objects without labeling them circular', async () => {
    enableDeveloperMode()
    const user = userEvent.setup()
    const shared = { label: 'Shared value' }

    render(
      <DataPreviewPanel data={[{ first: shared }, { second: shared }]} formattedData={[]} eligible>
        {preview}
      </DataPreviewPanel>
    )
    await user.click(screen.getByRole('tab', { name: 'Data Comparison' }))

    expect(screen.getByRole('table', { name: 'Original data' })).not.toHaveTextContent('[Circular]')
    expect(screen.getAllByRole('cell', { name: /Shared value/ })).toHaveLength(2)
    expect(
      within(screen.getByRole('table', { name: 'Original data' })).getAllByRole('cell', { name: '—' })
    ).toHaveLength(2)
    expect(screen.getByText('No rows to display.')).toBeVisible()
  })

  it('returns to Data Preview when the source dataset changes', async () => {
    enableDeveloperMode()
    const user = userEvent.setup()
    const view = render(
      <DataPreviewPanel data={[{ id: 'first' }]} formattedData={[]} eligible>
        {preview}
      </DataPreviewPanel>
    )
    await user.click(screen.getByRole('tab', { name: 'Data Comparison' }))

    view.rerender(
      <DataPreviewPanel data={[{ id: 'second' }]} formattedData={[]} eligible>
        {preview}
      </DataPreviewPanel>
    )

    expect(screen.getByRole('tab', { name: 'Data Preview' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByText('Existing preview table')).toBeVisible()
  })
})
