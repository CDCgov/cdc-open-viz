import React from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { DashboardContext, DashboardDispatchContext, initialState } from '../../DashboardContext'
import { DashboardCopyPasteContext } from '../../DashboardCopyPasteContext'
import { GlobalContext } from '@cdc/core/components/GlobalContext'
import Widget from './Widget'

vi.mock('@cdc/core/components/ui/Icon', () => ({
  default: props => <span data-testid='mock-icon' {...props} />
}))

let latestDragSpec: any

vi.mock('react-dnd', () => ({
  useDrag: spec => {
    latestDragSpec = spec
    return [{ isDragging: false }, () => {}]
  }
}))

const renderWidget = (
  options: {
    copiedWidget?: any
    copyWidget?: any
    clearCopiedWidget?: any
    dispatch?: any
    rowData?: any
    type?: string
    title?: string
    widgetConfig?: any
  } = {}
) => {
  const openOverlay = vi.fn()
  const copyWidget = options.copyWidget || vi.fn()
  const clearCopiedWidget = options.clearCopiedWidget || vi.fn()
  const dispatch = options.dispatch || vi.fn()
  const type = options.type || 'markup-include'
  const title = options.title ?? 'Example'
  const widgetConfig = options.widgetConfig || {
    uid: 'markup-1',
    rowIdx: 0,
    colIdx: 0,
    entryIdx: 0,
    type: 'markup-include',
    visualizationType: 'markup-include',
    contentEditor: { title: 'Example' }
  }

  const renderResult = render(
    <GlobalContext.Provider
      value={{
        overlay: {
          object: null,
          show: false,
          disableBgClose: false,
          actions: {
            openOverlay,
            toggleOverlay: vi.fn()
          }
        }
      }}
    >
      <DashboardContext.Provider
        value={{
          ...initialState,
          config: {
            type: 'dashboard',
            activeDashboard: 0,
            dashboard: { sharedFilters: [] },
            datasets: {},
            rows: [
              {
                ...options.rowData,
                columns: [
                  {
                    width: 12,
                    widgets: [
                      {
                        widget: 'markup-1',
                        dashboardCondition: {
                          id: 'column-condition-1',
                          datasetKey: 'condition-data',
                          operator: 'hasData'
                        }
                      }
                    ]
                  }
                ],
                expandCollapseAllButtons: false
              }
            ],
            visualizations: {
              'markup-1': {
                uid: 'markup-1',
                type: 'markup-include',
                visualizationType: 'markup-include',
                contentEditor: { title: 'Example' }
              }
            }
          } as any,
          outerContainerRef: vi.fn(),
          setParentConfig: vi.fn(),
          isDebug: false,
          isEditor: true,
          reloadURLData: vi.fn(),
          loadAPIFilters: vi.fn(),
          setAPIFilterDropdowns: vi.fn(),
          setAPILoading: vi.fn(),
          data: {}
        }}
      >
        <DashboardDispatchContext.Provider value={dispatch}>
          <DashboardCopyPasteContext.Provider
            value={{ copiedWidget: options.copiedWidget, copyWidget, clearCopiedWidget }}
          >
            <Widget title={title} toggleRow={false} type={type} widgetConfig={widgetConfig} widgetInRow />
          </DashboardCopyPasteContext.Provider>
        </DashboardDispatchContext.Provider>
      </DashboardContext.Provider>
    </GlobalContext.Provider>
  )

  return { ...renderResult, openOverlay, copyWidget, clearCopiedWidget, dispatch }
}

describe('Widget', () => {
  it('shows the active widget condition button and summary strip when a column condition exists', () => {
    renderWidget()

    expect(screen.getByTitle('Configure Dashboard Condition')).toHaveClass('is-active')
    expect(
      screen.getByRole('button', { name: 'Configure Dashboard Condition: Show when condition-data has data' })
    ).toHaveClass('dashboard-condition-summary')
  })

  it('opens the condition modal from the widget condition button or summary strip', () => {
    const { openOverlay } = renderWidget()

    fireEvent.click(screen.getByTitle('Configure Dashboard Condition'))
    fireEvent.click(
      screen.getByRole('button', { name: 'Configure Dashboard Condition: Show when condition-data has data' })
    )

    expect(openOverlay).toHaveBeenCalledTimes(2)
  })

  it('shows a copy button for populated widgets and stores the copied widget label', () => {
    const { copyWidget } = renderWidget()

    fireEvent.click(screen.getByTitle('Copy Component'))

    expect(copyWidget).toHaveBeenCalledWith({
      sourceWidgetKey: 'markup-1',
      label: 'Example',
      visualization: {
        uid: 'markup-1',
        type: 'markup-include',
        visualizationType: 'markup-include',
        contentEditor: { title: 'Example' }
      },
      dashboard: { sharedFilters: [] },
      sourceDashboardIndex: 0,
      sourceDashboardCondition: {
        id: 'column-condition-1',
        datasetKey: 'condition-data',
        operator: 'hasData'
      },
      sourceFilterTarget: 'markup-1'
    })
  })

  it('uses a delete button for removing widgets', () => {
    const { dispatch } = renderWidget()

    fireEvent.click(screen.getByRole('button', { name: 'Delete Component' }))

    expect(dispatch).toHaveBeenCalledWith({
      type: 'DELETE_WIDGET',
      payload: { uid: 'markup-1' }
    })
  })

  it('requires an unconfigured Data Bite to configure data before visualization settings', () => {
    renderWidget({
      type: 'data-bite',
      widgetConfig: {
        uid: 'data-bite-1',
        rowIdx: 0,
        colIdx: 0,
        type: 'data-bite'
      }
    })

    expect(screen.getByTitle('Configure Data')).toBeInTheDocument()
    expect(screen.queryByTitle('Configure Visualization')).not.toBeInTheDocument()
  })

  it('lets a Data Bite with visualization-level data open its visualization editor', () => {
    const { dispatch } = renderWidget({
      type: 'data-bite',
      widgetConfig: {
        uid: 'data-bite-1',
        rowIdx: 0,
        colIdx: 0,
        type: 'data-bite',
        dataKey: 'data-bite-data',
        dataDescription: { horizontal: false }
      }
    })

    expect(screen.getByTitle('Configure Data')).toBeInTheDocument()
    fireEvent.click(screen.getByTitle('Configure Visualization'))

    expect(dispatch).toHaveBeenCalledWith({
      type: 'UPDATE_VISUALIZATION',
      payload: {
        vizKey: 'data-bite-1',
        configureData: { editing: true, showEditorPanel: true }
      }
    })
  })

  it('lets a Data Bite with row-level data open its visualization editor', () => {
    const { dispatch } = renderWidget({
      type: 'data-bite',
      rowData: { dataKey: 'row-data' },
      widgetConfig: {
        uid: 'data-bite-1',
        rowIdx: 0,
        colIdx: 0,
        type: 'data-bite'
      }
    })

    fireEvent.click(screen.getByTitle('Configure Visualization'))
    expect(screen.queryByTitle('Configure Data')).not.toBeInTheDocument()
    expect(dispatch).toHaveBeenCalledWith({
      type: 'UPDATE_VISUALIZATION',
      payload: {
        vizKey: 'data-bite-1',
        configureData: { editing: true, showEditorPanel: true }
      }
    })
  })

  it('shows labels for waffle and gauge visualization type aliases', () => {
    renderWidget({
      type: 'TP5 Waffle',
      title: '',
      widgetConfig: {
        uid: 'waffle-1',
        rowIdx: 0,
        colIdx: 0,
        type: 'waffle-chart',
        visualizationType: 'TP5 Waffle'
      }
    })

    expect(screen.getByText('Waffle Chart')).toBeInTheDocument()
  })

  it.each(['Network', 'Dendrogram'])('shows the %s visualization type label', visualizationType => {
    renderWidget({
      type: visualizationType,
      title: '',
      widgetConfig: {
        uid: `${visualizationType.toLowerCase()}-1`,
        rowIdx: 0,
        colIdx: 0,
        type: 'chart',
        visualizationType
      }
    })

    expect(screen.getByText(visualizationType)).toBeInTheDocument()
  })

  it('uses the Network visualization icon', () => {
    renderWidget({
      type: 'Network',
      title: '',
      widgetConfig: {
        uid: 'network-1',
        rowIdx: 0,
        colIdx: 0,
        type: 'chart',
        visualizationType: 'Network'
      }
    })

    expect(screen.getAllByTestId('mock-icon').some(icon => icon.getAttribute('display') === 'network')).toBe(true)
  })

  it('marks the copied widget and lets the active copy button cancel copy mode', () => {
    const clearCopiedWidget = vi.fn()
    const { container, copyWidget } = renderWidget({
      copiedWidget: {
        sourceWidgetKey: 'markup-1',
        label: 'Example',
        visualization: { uid: 'markup-1', type: 'markup-include' },
        dashboard: { sharedFilters: [] },
        sourceDashboardIndex: 0,
        sourceFilterTarget: 'markup-1'
      },
      clearCopiedWidget
    })

    expect(container.querySelector('.widget')).toHaveClass('widget--copied-source')
    expect(screen.getByTitle('Copy Component')).toHaveClass('is-active')
    expect(screen.getByRole('button', { name: 'Clear copied component' })).toHaveTextContent('Copied')

    fireEvent.click(screen.getByRole('button', { name: 'Clear copied component' }))

    expect(clearCopiedWidget).toHaveBeenCalledTimes(1)

    fireEvent.click(screen.getByTitle('Copy Component'))

    expect(clearCopiedWidget).toHaveBeenCalledTimes(2)
    expect(copyWidget).not.toHaveBeenCalled()
  })

  it('clears copy mode after a successful widget move', () => {
    const clearCopiedWidget = vi.fn()
    const dispatch = vi.fn()
    renderWidget({ clearCopiedWidget, dispatch })

    latestDragSpec.end(null, { getDropResult: () => ({ rowIdx: 0, colIdx: 0 }) })

    expect(dispatch).toHaveBeenCalledWith({
      type: 'MOVE_VISUALIZATION',
      payload: {
        rowIdx: 0,
        colIdx: 0,
        entryIdx: undefined,
        widget: expect.objectContaining({ uid: 'markup-1' })
      }
    })
    expect(clearCopiedWidget).toHaveBeenCalled()
  })
})
