import React from 'react'
import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DashboardContext, initialState } from '../DashboardContext'
import { getFilteredData } from '../helpers/getFilteredData'
import VisualizationRow from './VisualizationRow'

const visualizationProps = vi.hoisted(() => ({
  charts: [] as any[],
  maps: [] as any[]
}))

vi.mock('@cdc/chart/src/CdcChartComponent', async () => {
  const React = await vi.importActual<typeof import('react')>('react')

  return {
    default: props => {
      visualizationProps.charts.push(props)
      return React.createElement('div', {}, props.config.title)
    }
  }
})

vi.mock('@cdc/map/src/CdcMapComponent', async () => {
  const React = await vi.importActual<typeof import('react')>('react')

  return {
    default: props => {
      visualizationProps.maps.push(props)
      return React.createElement('div', {}, props.config.general?.title)
    }
  }
})

vi.mock('@cdc/markup-include/src/CdcMarkupInclude', () => ({
  default: ({ config }) => <div>{config.contentEditor?.title}</div>
}))

vi.mock('./Toggle', () => ({
  default: ({ row }) => <div>{row.columns.filter(column => column.widgets?.length).length} toggle options</div>
}))

describe('VisualizationRow', () => {
  beforeEach(() => {
    visualizationProps.charts.length = 0
    visualizationProps.maps.length = 0
  })

  it('passes dashboard datasets to chart and map visualizations', async () => {
    const row = {
      columns: [
        { width: 6, widgets: [{ widget: 'chart-widget' }] },
        { width: 6, widgets: [{ widget: 'map-widget' }] }
      ],
      expandCollapseAllButtons: false
    } as any
    const datasets = {
      sharedDataset: {
        data: [],
        dataFileName: 'shared-source.json',
        dataFileSourceType: 'url',
        dataUrl: '/wcms/vizdata/shared-source.json',
        runtimeDataUrl: '/wcms/vizdata/shared-runtime.json'
      }
    }
    const contextValue = {
      ...initialState,
      config: {
        type: 'dashboard',
        dashboard: { sharedFilters: [] },
        datasets,
        rows: [row],
        visualizations: {
          'chart-widget': {
            uid: 'chart-widget',
            type: 'chart',
            visualizationType: 'Bar',
            title: 'Dataset-backed chart',
            dataKey: 'sharedDataset',
            table: { show: true, showDataTableLink: true }
          },
          'map-widget': {
            uid: 'map-widget',
            type: 'map',
            general: { title: 'Dataset-backed map' },
            dataKey: 'sharedDataset',
            table: { forceDisplay: true, showDataTableLink: true }
          }
        }
      } as any,
      filteredData: {},
      data: {},
      outerContainerRef: vi.fn(),
      setParentConfig: vi.fn(),
      isDebug: false,
      isEditor: false,
      reloadURLData: vi.fn(),
      loadAPIFilters: vi.fn(),
      setAPIFilterDropdowns: vi.fn(),
      setAPILoading: vi.fn()
    }

    render(
      <DashboardContext.Provider value={contextValue}>
        <VisualizationRow
          allExpanded
          groupName=''
          row={row}
          rowIndex={0}
          inNoDataState={false}
          setSharedFilter={vi.fn()}
          clearSharedFilter={vi.fn()}
          hasActiveSharedFilter={vi.fn()}
          updateChildConfig={vi.fn()}
          apiFilterDropdowns={{}}
          currentViewport={{} as any}
          interactionLabel='dashboard-test'
        />
      </DashboardContext.Provider>
    )

    expect(await screen.findByText('Dataset-backed chart')).toBeInTheDocument()
    expect(await screen.findByText('Dataset-backed map')).toBeInTheDocument()
    expect(visualizationProps.charts[0].datasets).toBe(datasets)
    expect(visualizationProps.maps[0].datasets).toBe(datasets)
  })

  it.each([
    { name: 'passing', primaryData: [{ flag: 'show-primary' }], primaryVisible: true },
    { name: 'failing', primaryData: [{ flag: 'show-fallback' }], primaryVisible: false },
    { name: 'unresolved', primaryData: undefined, primaryVisible: false }
  ])('renders eligible entries in stack order with a $name sibling', async ({ primaryData, primaryVisible }) => {
    const matchingRow = {
      columns: [
        {
          width: 12,
          widgets: [
            {
              widget: 'markup-primary',
              dashboardCondition: {
                id: 'conditional-primary',
                datasetKey: 'conditional-data',
                operator: 'columnHasAnyValue',
                columnName: 'flag',
                values: ['show-primary']
              }
            },
            {
              widget: 'markup-fallback',
              dashboardCondition: {
                id: 'conditional-fallback',
                datasetKey: 'conditional-data',
                operator: 'columnHasAnyValue',
                columnName: 'flag',
                values: ['show-fallback']
              }
            }
          ]
        }
      ],
      expandCollapseAllButtons: false
    } as any

    const hiddenRow = {
      columns: [
        {
          width: 12,
          widgets: [
            {
              widget: 'markup-hidden',
              dashboardCondition: {
                id: 'conditional-hidden',
                datasetKey: 'conditional-data',
                operator: 'columnHasAnyValue',
                columnName: 'flag',
                values: ['never']
              }
            }
          ]
        }
      ],
      expandCollapseAllButtons: false
    } as any

    const contextValue = {
      ...initialState,
      config: {
        type: 'dashboard',
        dashboard: { sharedFilters: [] },
        datasets: {},
        rows: [matchingRow, hiddenRow],
        visualizations: {
          'markup-primary': {
            uid: 'markup-primary',
            type: 'markup-include',
            visualizationType: 'markup-include',
            contentEditor: { title: 'Primary conditional content' }
          },
          'markup-fallback': {
            uid: 'markup-fallback',
            type: 'markup-include',
            visualizationType: 'markup-include',
            contentEditor: { title: 'Fallback conditional content' }
          },
          'markup-hidden': {
            uid: 'markup-hidden',
            type: 'markup-include',
            visualizationType: 'markup-include',
            contentEditor: { title: 'Should not render' }
          }
        }
      } as any,
      filteredData: {
        'conditional-primary': primaryData,
        'conditional-fallback': [{ flag: 'show-fallback' }],
        'conditional-hidden': [{ flag: 'show-fallback' }]
      },
      data: {},
      outerContainerRef: vi.fn(),
      setParentConfig: vi.fn(),
      isDebug: false,
      isEditor: false,
      reloadURLData: vi.fn(),
      loadAPIFilters: vi.fn(),
      setAPIFilterDropdowns: vi.fn(),
      setAPILoading: vi.fn()
    }

    const { container } = render(
      <DashboardContext.Provider value={contextValue}>
        <>
          <VisualizationRow
            allExpanded
            groupName=''
            row={matchingRow}
            rowIndex={0}
            inNoDataState={false}
            setSharedFilter={vi.fn()}
            updateChildConfig={vi.fn()}
            apiFilterDropdowns={{}}
            currentViewport={{} as any}
            interactionLabel='dashboard-test'
          />
          <VisualizationRow
            allExpanded
            groupName=''
            row={hiddenRow}
            rowIndex={1}
            inNoDataState={false}
            setSharedFilter={vi.fn()}
            updateChildConfig={vi.fn()}
            apiFilterDropdowns={{}}
            currentViewport={{} as any}
            interactionLabel='dashboard-test'
          />
        </>
      </DashboardContext.Provider>
    )

    const secondary = await screen.findByText('Fallback conditional content')
    const primary = screen.queryByText('Primary conditional content')
    const column = secondary.closest('.col-md-12')
    if (primaryVisible) {
      expect(primary).toBeInTheDocument()
      expect(primary.closest('.col-md-12')).toBe(column)
      expect(column).toHaveClass('dashboard-column--stack')
      expect(primary.compareDocumentPosition(secondary) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    } else {
      expect(primary).not.toBeInTheDocument()
      expect(column).not.toHaveClass('dashboard-column--stack')
    }
    expect(screen.queryByText('Should not render')).not.toBeInTheDocument()
    expect(container.querySelectorAll('[data-row-index]').length).toBe(1)
  })

  it.each([
    { name: 'matching rows', region: 'North', mapVisible: true, fallbackVisible: false },
    { name: 'nonmatching rows', region: 'South', mapVisible: false, fallbackVisible: true },
    { name: 'no rows', region: 'West', mapVisible: false, fallbackVisible: true },
    { name: 'an unresolved filter', region: '', mapVisible: false, fallbackVisible: false }
  ])('renders complementary stack items with $name', async ({ region, mapVisible, fallbackVisible }) => {
    const condition = { datasetKey: 'condition-data', columnName: 'status', values: ['Yes'] }
    const row = {
      columns: [
        {
          width: 12,
          widgets: [
            {
              widget: 'map-widget',
              dashboardCondition: { ...condition, id: 'map-condition', operator: 'columnHasAnyValue' }
            },
            {
              widget: 'markup-fallback',
              dashboardCondition: { ...condition, id: 'fallback-condition', operator: 'columnHasNoneOfValues' }
            }
          ]
        }
      ],
      expandCollapseAllButtons: false
    } as const
    const contextValue = {
      ...initialState,
      config: {
        type: 'dashboard',
        dashboard: {
          sharedFilters: [
            {
              key: 'region',
              type: 'datafilter',
              columnName: 'region',
              showDropdown: true,
              active: region,
              usedBy: ['map-widget', 'markup-fallback']
            }
          ]
        },
        datasets: {},
        rows: [row],
        visualizations: {
          'map-widget': {
            uid: 'map-widget',
            type: 'map',
            general: { title: 'Status map' },
            dataKey: 'condition-data'
          },
          'markup-fallback': {
            uid: 'markup-fallback',
            type: 'markup-include',
            visualizationType: 'markup-include',
            contentEditor: { title: 'No matching locations' }
          }
        }
      } as any,
      data: {
        'condition-data': [
          { status: 'Yes', region: 'North' },
          { status: 'No', region: 'North' },
          { status: 'No', region: 'South' }
        ]
      },
      isEditor: false
    }

    const { container } = render(
      <DashboardContext.Provider value={{ ...contextValue, filteredData: getFilteredData(contextValue) }}>
        <VisualizationRow
          allExpanded
          groupName=''
          row={contextValue.config.rows[0]}
          rowIndex={0}
          inNoDataState={false}
          setSharedFilter={vi.fn()}
          updateChildConfig={vi.fn()}
          apiFilterDropdowns={{}}
          currentViewport={{} as any}
          interactionLabel='dashboard-test'
        />
      </DashboardContext.Provider>
    )

    if (mapVisible) {
      expect(await screen.findByText('Status map')).toBeInTheDocument()
    } else {
      expect(screen.queryByText('Status map')).not.toBeInTheDocument()
    }
    if (fallbackVisible) {
      expect(await screen.findByText('No matching locations')).toBeInTheDocument()
    } else {
      expect(screen.queryByText('No matching locations')).not.toBeInTheDocument()
    }
    expect(container.querySelectorAll('[data-row-index]')).toHaveLength(region ? 1 : 0)
  })

  it('does not render raw legacy filtered-text widgets that bypass migration', () => {
    const legacyRow = {
      columns: [{ width: 12, widgets: [{ widget: 'legacy-filtered-text' }] }],
      expandCollapseAllButtons: false
    } as any

    const contextValue = {
      ...initialState,
      config: {
        type: 'dashboard',
        dashboard: { sharedFilters: [] },
        datasets: {},
        rows: [legacyRow],
        visualizations: {
          'legacy-filtered-text': {
            uid: 'legacy-filtered-text',
            type: 'filtered-text',
            visualizationType: 'filtered-text',
            title: 'Legacy filtered text'
          }
        }
      } as any,
      filteredData: {},
      data: {},
      outerContainerRef: vi.fn(),
      setParentConfig: vi.fn(),
      isDebug: false,
      isEditor: false,
      reloadURLData: vi.fn(),
      loadAPIFilters: vi.fn(),
      setAPIFilterDropdowns: vi.fn(),
      setAPILoading: vi.fn()
    }

    render(
      <DashboardContext.Provider value={contextValue}>
        <VisualizationRow
          allExpanded
          groupName=''
          row={legacyRow}
          rowIndex={0}
          inNoDataState={false}
          setSharedFilter={vi.fn()}
          updateChildConfig={vi.fn()}
          apiFilterDropdowns={{}}
          currentViewport={{} as any}
          interactionLabel='dashboard-test'
        />
      </DashboardContext.Provider>
    )

    expect(screen.queryByText('Legacy filtered text')).not.toBeInTheDocument()
  })

  it('skips truly empty runtime columns in toggle rows', () => {
    const toggleRow = {
      toggle: true,
      columns: [{ width: 12, widgets: [{ widget: 'markup-visible' }] }, { width: 12 }],
      expandCollapseAllButtons: false
    } as any

    const contextValue = {
      ...initialState,
      config: {
        type: 'dashboard',
        dashboard: { sharedFilters: [] },
        datasets: {},
        rows: [toggleRow],
        visualizations: {
          'markup-visible': {
            uid: 'markup-visible',
            type: 'markup-include',
            visualizationType: 'markup-include',
            contentEditor: { title: 'Visible toggle content' }
          }
        }
      } as any,
      filteredData: {},
      data: {},
      outerContainerRef: vi.fn(),
      setParentConfig: vi.fn(),
      isDebug: false,
      isEditor: false,
      reloadURLData: vi.fn(),
      loadAPIFilters: vi.fn(),
      setAPIFilterDropdowns: vi.fn(),
      setAPILoading: vi.fn()
    }

    const { container } = render(
      <DashboardContext.Provider value={contextValue}>
        <VisualizationRow
          allExpanded
          groupName=''
          row={toggleRow}
          rowIndex={0}
          inNoDataState={false}
          setSharedFilter={vi.fn()}
          updateChildConfig={vi.fn()}
          apiFilterDropdowns={{}}
          currentViewport={{} as any}
          interactionLabel='dashboard-test'
        />
      </DashboardContext.Provider>
    )

    expect(screen.getByText('Visible toggle content')).toBeInTheDocument()
    expect(screen.getByText('1 toggle options')).toBeInTheDocument()

    const row = container.querySelector('[data-row-index="0"]')
    expect(row?.querySelectorAll('[data-dashboard-condition-hidden="true"]').length).toBe(0)
    expect(row?.querySelectorAll('.col-md-12').length).toBe(1)
  })

  it('does not render a row that only contains dashboard filters with no visible referenced filters', () => {
    const filterRow = {
      columns: [{ width: 12, widgets: [{ widget: 'dashboard-filters-hidden' }] }],
      expandCollapseAllButtons: false
    } as any

    const contextValue = {
      ...initialState,
      config: {
        type: 'dashboard',
        dashboard: {
          sharedFilters: [
            {
              key: 'Hidden year',
              type: 'datafilter',
              filterStyle: 'dropdown',
              showDropdown: false,
              values: ['2024'],
              active: '2024',
              columnName: 'year',
              parents: []
            }
          ]
        },
        datasets: {},
        rows: [filterRow],
        visualizations: {
          'dashboard-filters-hidden': {
            uid: 'dashboard-filters-hidden',
            type: 'dashboardFilters',
            visualizationType: 'dashboardFilters',
            filterBehavior: 'Filter Change',
            sharedFilterIndexes: [0]
          }
        }
      } as any,
      filteredData: {},
      data: {},
      outerContainerRef: vi.fn(),
      setParentConfig: vi.fn(),
      isDebug: false,
      isEditor: false,
      reloadURLData: vi.fn(),
      loadAPIFilters: vi.fn(),
      setAPIFilterDropdowns: vi.fn(),
      setAPILoading: vi.fn()
    }

    const { container } = render(
      <DashboardContext.Provider value={contextValue}>
        <VisualizationRow
          allExpanded
          groupName=''
          row={filterRow}
          rowIndex={0}
          inNoDataState={false}
          setSharedFilter={vi.fn()}
          updateChildConfig={vi.fn()}
          apiFilterDropdowns={{}}
          currentViewport={{} as any}
          interactionLabel='dashboard-test'
        />
      </DashboardContext.Provider>
    )

    expect(container.querySelector('[data-row-index]')).not.toBeInTheDocument()
  })

  it('does not render a row that only contains a dashboard filter widget with empty sharedFilterIndexes', () => {
    const filterRow = {
      columns: [{ width: 12, widgets: [{ widget: 'dashboard-filters-empty' }] }],
      expandCollapseAllButtons: false
    } as any

    const contextValue = {
      ...initialState,
      config: {
        type: 'dashboard',
        dashboard: { sharedFilters: [] },
        datasets: {},
        rows: [filterRow],
        visualizations: {
          'dashboard-filters-empty': {
            uid: 'dashboard-filters-empty',
            type: 'dashboardFilters',
            visualizationType: 'dashboardFilters',
            filterBehavior: 'Filter Change',
            sharedFilterIndexes: []
          }
        }
      } as any,
      filteredData: {},
      data: {},
      outerContainerRef: vi.fn(),
      setParentConfig: vi.fn(),
      isDebug: false,
      isEditor: false,
      reloadURLData: vi.fn(),
      loadAPIFilters: vi.fn(),
      setAPIFilterDropdowns: vi.fn(),
      setAPILoading: vi.fn()
    }

    const { container } = render(
      <DashboardContext.Provider value={contextValue}>
        <VisualizationRow
          allExpanded
          groupName=''
          row={filterRow}
          rowIndex={0}
          inNoDataState={false}
          setSharedFilter={vi.fn()}
          updateChildConfig={vi.fn()}
          apiFilterDropdowns={{}}
          currentViewport={{} as any}
          interactionLabel='dashboard-test'
        />
      </DashboardContext.Provider>
    )

    expect(container.querySelector('[data-row-index]')).not.toBeInTheDocument()
  })
})
