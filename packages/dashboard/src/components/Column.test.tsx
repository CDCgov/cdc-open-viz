import React from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { DashboardContext, DashboardDispatchContext, initialState } from '../DashboardContext'
import { DashboardCopyPasteContext } from '../DashboardCopyPasteContext'
import type { ConfigRow } from '../types/ConfigRow'
import Column from './Column'

vi.mock('react-dnd', () => ({
  useDrop: () => [{ isOver: false, canDrop: false }, vi.fn()]
}))

vi.mock('./Widget/Widget', () => ({
  default: ({ title, type, widgetConfig }) => (
    <div data-testid='mock-widget' data-type={type} data-uid={widgetConfig?.uid}>
      {title}
    </div>
  )
}))

const makeCopiedWidget = () => ({
  sourceWidgetKey: 'source-widget',
  label: 'Source',
  visualization: {
    uid: 'source-widget',
    type: 'markup-include',
    visualizationType: 'markup-include',
    contentEditor: { title: 'Source' }
  },
  dashboard: { sharedFilters: [] },
  sourceDashboardIndex: 0,
  sourceFilterTarget: 'source-widget'
})

type ColumnData = ConfigRow['columns'][number]

const renderColumn = ({
  data,
  otherColumns = [],
  copiedWidget = undefined,
  sharedFilters = [],
  visualizations = {}
}: {
  data: ColumnData
  otherColumns?: ColumnData[]
  copiedWidget?: any
  sharedFilters?: any[]
  visualizations?: any
}) => {
  const dispatch = vi.fn()
  const clearCopiedWidget = vi.fn()

  const columnView = (currentColumn: ColumnData, siblings: ColumnData[]) => (
    <DashboardContext.Provider
      value={
        {
          ...initialState,
          config: {
            type: 'dashboard',
            activeDashboard: 0,
            dashboard: { sharedFilters },
            datasets: {},
            rows: [{ columns: [currentColumn, ...siblings], expandCollapseAllButtons: false }],
            visualizations: {
              'existing-widget': {
                uid: 'existing-widget',
                type: 'markup-include',
                visualizationType: 'markup-include',
                contentEditor: { title: 'Existing' }
              },
              ...visualizations
            }
          },
          outerContainerRef: vi.fn(),
          setParentConfig: vi.fn(),
          isDebug: false,
          isEditor: true,
          reloadURLData: vi.fn(),
          loadAPIFilters: vi.fn(),
          setAPIFilterDropdowns: vi.fn(),
          setAPILoading: vi.fn(),
          data: {}
        } as any
      }
    >
      <DashboardDispatchContext.Provider value={dispatch}>
        <DashboardCopyPasteContext.Provider value={{ copiedWidget, copyWidget: vi.fn(), clearCopiedWidget }}>
          <Column data={currentColumn} rowIdx={0} colIdx={0} toggleRow={false} />
        </DashboardCopyPasteContext.Provider>
      </DashboardDispatchContext.Provider>
    </DashboardContext.Provider>
  )
  const { rerender } = render(columnView(data, otherColumns))

  return {
    dispatch,
    clearCopiedWidget,
    rerenderColumn: (column: ColumnData, siblings: ColumnData[]) => rerender(columnView(column, siblings))
  }
}

describe('Column copy paste slots', () => {
  it('shows paste-ready text in an empty simple column and dispatches clone on click', () => {
    const copiedWidget = makeCopiedWidget()
    const { dispatch, clearCopiedWidget } = renderColumn({ data: { width: 12 }, copiedWidget })

    fireEvent.click(
      screen.getByRole('button', { name: 'Click here to paste copied component or drag and drop a new visualization' })
    )

    expect(dispatch).toHaveBeenCalledWith({
      type: 'CLONE_VISUALIZATION',
      payload: { copiedWidget, rowIdx: 0, colIdx: 0, isCrossDashboardPaste: false }
    })
    expect(clearCopiedWidget).toHaveBeenCalled()
  })

  it('opens a slot for an unconditional sibling and pastes into it', () => {
    const copiedWidget = makeCopiedWidget()
    const { dispatch } = renderColumn({
      data: { width: 6, widgets: [{ widget: 'existing-widget' }] },
      otherColumns: [{ width: 6 }],
      copiedWidget
    })

    fireEvent.click(screen.getByRole('button', { name: 'Add to this column' }))
    fireEvent.click(
      screen.getByRole('button', {
        name: 'Click here to paste copied component or drag and drop a new visualization'
      })
    )

    expect(dispatch).toHaveBeenCalledWith({
      type: 'CLONE_VISUALIZATION',
      payload: { copiedWidget, rowIdx: 0, colIdx: 0, entryIdx: 1, isCrossDashboardPaste: false }
    })
  })

  it('opens only one extra slot on demand', () => {
    renderColumn({ data: { width: 6, widgets: [{ widget: 'existing-widget' }] }, otherColumns: [{ width: 6 }] })

    expect(screen.queryByText(/Drag and drop/)).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Add to this column' }))
    expect(screen.getAllByText(/Drag and drop/)).toHaveLength(1)
    expect(screen.queryByRole('button', { name: 'Add to this column' })).not.toBeInTheDocument()
  })

  it('keeps existing widgets and closes the extra slot when the row changes to one column', () => {
    const stack = { width: 6, widgets: [{ widget: 'existing-widget' }, { widget: 'second-widget' }] }
    const { rerenderColumn } = renderColumn({
      data: stack,
      otherColumns: [{ width: 6 }],
      visualizations: {
        'second-widget': { type: 'markup-include', contentEditor: { title: 'Second' } }
      }
    })

    fireEvent.click(screen.getByRole('button', { name: 'Add to this column' }))
    expect(screen.getByText(/Drag and drop/)).toBeInTheDocument()

    rerenderColumn({ ...stack, width: 12 }, [])
    expect(screen.getAllByTestId('mock-widget')).toHaveLength(2)
    expect(screen.queryByRole('button', { name: 'Add to this column' })).not.toBeInTheDocument()
    expect(screen.queryByText(/Drag and drop/)).not.toBeInTheDocument()

    rerenderColumn({ width: 12 }, [])
    expect(screen.getByText(/Drag and drop/)).toBeInTheDocument()
  })
})

describe('Column widget summaries', () => {
  it('falls back to the canonical type for a Data Bite without visualizationType', () => {
    renderColumn({
      data: { width: 12, widgets: [{ widget: 'legacy-data-bite' }] },
      visualizations: {
        'legacy-data-bite': {
          uid: 'legacy-data-bite',
          type: 'data-bite',
          visualizationType: '',
          general: { geoType: 'world' }
        }
      }
    })

    expect(screen.getByTestId('mock-widget')).toHaveAttribute('data-type', 'data-bite')
  })

  it('uses the row widget key as the widget uid when saved config contains a stale inner uid', () => {
    renderColumn({
      data: { width: 12, widgets: [{ widget: 'canonical-widget-key' }] },
      visualizations: {
        'canonical-widget-key': {
          uid: 'stale-inner-uid',
          type: 'markup-include',
          visualizationType: 'markup-include',
          contentEditor: { title: 'Mismatched UID widget' }
        }
      }
    })

    expect(screen.getByTestId('mock-widget')).toHaveAttribute('data-uid', 'canonical-widget-key')
  })

  it('shows dashboard filter labels from user-entered keys when they are configured', () => {
    renderColumn({
      data: { width: 12, widgets: [{ widget: 'dashboard-filters' }] },
      sharedFilters: [
        { key: 'State', columnName: 'state' },
        { key: 'Year', columnName: 'year' },
        { key: 'Topic', columnName: 'topic' },
        { key: 'Response', columnName: 'response' }
      ],
      visualizations: {
        'dashboard-filters': {
          uid: 'dashboard-filters',
          type: 'dashboardFilters',
          visualizationType: 'dashboardFilters',
          sharedFilterIndexes: [0, 1, 2, 3]
        }
      }
    })

    expect(screen.getByText('State, Year, Topic, Response')).toBeInTheDocument()
  })

  it('falls back to dashboard filter columns when labels are not configured', () => {
    renderColumn({
      data: { width: 12, widgets: [{ widget: 'dashboard-filters' }] },
      sharedFilters: [{ key: '', columnName: 'state' }, { columnName: 'year' }],
      visualizations: {
        'dashboard-filters': {
          uid: 'dashboard-filters',
          type: 'dashboardFilters',
          visualizationType: 'dashboardFilters',
          sharedFilterIndexes: [0, 1]
        }
      }
    })

    expect(screen.getByText('state, year')).toBeInTheDocument()
  })

  it('uses the table label for table summaries', () => {
    renderColumn({
      data: { width: 12, widgets: [{ widget: 'table-widget' }] },
      visualizations: {
        'table-widget': {
          uid: 'table-widget',
          type: 'table',
          visualizationType: 'table',
          table: { label: 'Custom Table' }
        }
      }
    })

    expect(screen.getByText('Custom Table')).toBeInTheDocument()
  })
})
