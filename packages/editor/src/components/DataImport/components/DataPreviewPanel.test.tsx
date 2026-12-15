import React from 'react'
import { render, screen } from '@testing-library/react'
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
    expect(screen.queryByLabelText('Original data JSON')).not.toBeInTheDocument()

    await user.click(comparisonTab)

    expect(comparisonTab).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByLabelText('Original data JSON')).toHaveTextContent('"Value": 10')
    expect(screen.getByText('Existing preview table')).not.toBeVisible()

    await user.keyboard('{ArrowLeft}')

    expect(previewTab).toHaveFocus()
    expect(previewTab).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByText('Existing preview table')).toBeVisible()
  })

  it('shows original data and guidance while the transformation is incomplete', async () => {
    enableDeveloperMode()
    const user = userEvent.setup()

    render(
      <DataPreviewPanel data={[{ Year: '2023', Value: 10 }]} eligible>
        {preview}
      </DataPreviewPanel>
    )
    await user.click(screen.getByRole('tab', { name: 'Data Comparison' }))

    expect(screen.getByLabelText('Original data JSON')).toBeInTheDocument()
    expect(screen.queryByLabelText('Formatted data JSON')).not.toBeInTheDocument()
    expect(
      screen.getByText('Complete the required Describe Data selections to preview the formatted data.')
    ).toBeInTheDocument()
  })

  it('limits both JSON samples to five records, reports totals, and adds no paging', async () => {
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
    expect(screen.getByLabelText('Original data JSON')).toHaveTextContent('source-5')
    expect(screen.getByLabelText('Original data JSON')).not.toHaveTextContent('source-6')
    expect(screen.getByLabelText('Formatted data JSON')).toHaveTextContent('formatted-5')
    expect(screen.getByLabelText('Formatted data JSON')).not.toHaveTextContent('formatted-6')
    expect(screen.queryByText(/page/i)).not.toBeInTheDocument()
  })

  it('updates only formatted JSON and count while preserving the active tab and original sample', async () => {
    enableDeveloperMode()
    const user = userEvent.setup()
    const data = [{ Year: '2023', Measure: 'Cases', Value: 10 }]
    const view = render(
      <DataPreviewPanel data={data} formattedData={[{ Year: '2023', Cases: 10 }]} eligible>
        {preview}
      </DataPreviewPanel>
    )

    await user.click(screen.getByRole('tab', { name: 'Data Comparison' }))
    const originalJson = screen.getByLabelText('Original data JSON').textContent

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
    expect(screen.getByLabelText('Formatted data JSON')).toHaveTextContent('"Deaths": 1')
    expect(screen.getByText('Showing 2 of 2 records')).toBeInTheDocument()
    expect(screen.getByLabelText('Original data JSON').textContent).toBe(originalJson)
    expect(screen.getByLabelText('Formatted data JSON').closest('section')).toHaveAttribute('aria-live', 'polite')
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

    expect(screen.getByLabelText('Original data JSON')).toHaveTextContent('"count": "10n"')
    expect(screen.getByLabelText('Original data JSON')).toHaveTextContent('"self": "[Circular]"')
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

    expect(screen.getByLabelText('Original data JSON')).not.toHaveTextContent('[Circular]')
    expect(screen.getAllByText(/Shared value/)).toHaveLength(1)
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
