import { describe, it, expect } from 'vitest'
import reducer, { DashboardState } from './dashboard.reducer'
import { initialState } from '../DashboardContext'
import { stripConfig } from '../helpers/formatConfigBeforeSave'
import { createCopiedDashboardWidget } from '../helpers/cloneDashboardWidget'

const makeState = (overrides: Partial<DashboardState['config']> = {}): DashboardState => ({
  ...initialState,
  config: {
    type: 'dashboard',
    label: 'Tab A',
    activeDashboard: 0,
    datasets: {},
    visualizations: {},
    rows: [],
    dashboard: { sharedFilters: [] },
    multiDashboards: [
      { label: 'Tab A', dashboard: { sharedFilters: [] }, visualizations: {}, rows: [] },
      { label: 'Tab B', dashboard: { sharedFilters: [] }, visualizations: {}, rows: [] }
    ],
    ...overrides
  } as any
})

describe('RENAME_DASHBOARD_TAB', () => {
  it('updates config.label for the active tab', () => {
    const state = makeState()
    const next = reducer(state, { type: 'RENAME_DASHBOARD_TAB', payload: { current: 'Tab A', new: 'Renamed' } })
    expect(next.config.label).toBe('Renamed')
  })

  it('updates the matching entry in multiDashboards', () => {
    const state = makeState()
    const next = reducer(state, { type: 'RENAME_DASHBOARD_TAB', payload: { current: 'Tab A', new: 'Renamed' } })
    expect(next.config.multiDashboards[0].label).toBe('Renamed')
  })

  it('does not rename non-matching tabs', () => {
    const state = makeState()
    const next = reducer(state, { type: 'RENAME_DASHBOARD_TAB', payload: { current: 'Tab A', new: 'Renamed' } })
    expect(next.config.multiDashboards[1].label).toBe('Tab B')
  })

  it('does not mutate the previous multiDashboards state', () => {
    const state = makeState()
    const next = reducer(state, { type: 'RENAME_DASHBOARD_TAB', payload: { current: 'Tab A', new: 'Renamed' } })

    expect(state.config.multiDashboards[0].label).toBe('Tab A')
    expect(next.config.multiDashboards[0].label).toBe('Renamed')
  })
})

describe('tab-scoped async updates', () => {
  it('ignores stale SET_DATA updates from a previously active dashboard', () => {
    const state = makeState()
    state.data = { fresh: [{ value: 'tab-b' }] }
    state.config.activeDashboard = 1

    const next = reducer(state, {
      type: 'SET_DATA',
      payload: { data: { stale: [{ value: 'tab-a' }] }, activeDashboard: 0 }
    })

    expect(next).toBe(state)
    expect(next.data).toEqual({ fresh: [{ value: 'tab-b' }] })
  })

  it('ignores stale SET_FILTERED_DATA updates from a previously active dashboard', () => {
    const state = makeState()
    state.filteredData = { fresh: [{ value: 'tab-b' }] }
    state.config.activeDashboard = 1

    const next = reducer(state, {
      type: 'SET_FILTERED_DATA',
      payload: { filteredData: { stale: [{ value: 'tab-a' }] }, activeDashboard: 0 }
    })

    expect(next).toBe(state)
    expect(next.filteredData).toEqual({ fresh: [{ value: 'tab-b' }] })
  })
})

const baseState = (): DashboardState =>
  ({
    config: {
      type: 'dashboard',
      activeDashboard: 0,
      dashboard: { sharedFilters: [] },
      datasets: {},
      rows: [
        {
          columns: [
            {
              width: 12,
              widgets: [
                {
                  widget: 'viz-1',
                  dashboardCondition: {
                    id: 'condition-1',
                    datasetKey: 'condition-data',
                    operator: 'hasData'
                  }
                },
                {
                  widget: 'viz-2',
                  dashboardCondition: {
                    id: 'condition-2',
                    datasetKey: 'condition-data',
                    operator: 'hasNoData'
                  }
                }
              ]
            }
          ],
          expandCollapseAllButtons: false
        }
      ],
      visualizations: {
        'viz-1': { uid: 'viz-1', type: 'markup-include', visualizationType: 'markup-include' },
        'viz-2': { uid: 'viz-2', type: 'markup-include', visualizationType: 'markup-include' },
        'viz-3': { uid: 'viz-3', type: 'markup-include', visualizationType: 'markup-include' }
      },
      table: {},
      runtime: {}
    } as any,
    data: {},
    filteredData: {},
    loading: false,
    preview: false,
    tabSelected: undefined as any,
    filtersApplied: false
  } as DashboardState)

const copyWidgetFromState = (state: DashboardState, sourceWidgetKey: string, activeDashboard = 0) => ({
  sourceWidgetKey,
  label: sourceWidgetKey,
  visualization: structuredClone(state.config.visualizations[sourceWidgetKey]),
  dashboard: structuredClone(state.config.dashboard),
  sourceDashboardIndex: activeDashboard,
  sourceDashboardCondition: structuredClone(
    state.config.rows[0]?.columns[0]?.widgets?.find(entry => entry.widget === sourceWidgetKey)?.dashboardCondition
  ),
  sourceFilterTarget: sourceWidgetKey
})

describe('dashboard reducer column stacks', () => {
  it('keeps a one-item array after deleting the other item', () => {
    const state = baseState()
    state.config.rows[0].columns[0].widgets = [
      { widget: 'viz-1' },
      {
        widget: 'viz-2',
        dashboardCondition: {
          id: 'condition-2',
          datasetKey: 'condition-data',
          operator: 'hasData'
        }
      }
    ]

    const nextState = reducer(state, {
      type: 'DELETE_WIDGET',
      payload: { uid: 'viz-2' }
    })

    expect(nextState.config.rows[0].columns[0]).toMatchObject({
      width: 12,
      widgets: [{ widget: 'viz-1' }]
    })
  })

  it('appends to a one-item column and reorders without replacing either item', () => {
    const state = baseState()
    state.config.rows[0].columns = [{ width: 12, widgets: [{ widget: 'viz-1' }] }]
    const added = reducer(state, {
      type: 'ADD_VISUALIZATION',
      payload: { rowIdx: 0, colIdx: 0, entryIdx: 1, newViz: state.config.visualizations['viz-2'] }
    })
    expect(added.config.rows[0].columns[0].widgets).toEqual([{ widget: 'viz-1' }, { widget: 'viz-2' }])

    const reordered = reducer(added, {
      type: 'MOVE_VISUALIZATION',
      payload: { rowIdx: 0, colIdx: 0, entryIdx: 0, widget: { uid: 'viz-2', rowIdx: 0, colIdx: 0 } }
    } as any)
    expect(reordered.config.rows[0].columns[0].widgets).toEqual([{ widget: 'viz-2' }, { widget: 'viz-1' }])
  })

  it.each([{ toggle: true }, { multiVizColumn: 'category' }])(
    'guards conversion to %o while a stack exists',
    rowData => {
      const state = baseState()
      expect(reducer(state, { type: 'UPDATE_ROW', payload: { rowIndex: 0, rowData } })).toBe(state)
    }
  )

  it('moves a conditional entry into a new conditional slot without dropping its condition', () => {
    const state = baseState()
    state.config.rows[0].columns.push({
      width: 12,
      widgets: [
        {
          widget: 'viz-3',
          dashboardCondition: {
            id: 'condition-3',
            datasetKey: 'condition-data',
            operator: 'hasData'
          }
        }
      ]
    })

    const nextState = reducer(state, {
      type: 'MOVE_VISUALIZATION',
      payload: {
        rowIdx: 0,
        colIdx: 1,
        entryIdx: 1,
        widget: {
          uid: 'viz-1',
          rowIdx: 0,
          colIdx: 0,
          entryIdx: 0
        }
      }
    } as any)

    expect(nextState.config.rows[0].columns[1].widgets).toEqual([
      {
        widget: 'viz-3',
        dashboardCondition: {
          id: 'condition-3',
          datasetKey: 'condition-data',
          operator: 'hasData'
        }
      },
      {
        widget: 'viz-1',
        dashboardCondition: {
          id: 'condition-1',
          datasetKey: 'condition-data',
          operator: 'hasData'
        }
      }
    ])
    expect(nextState.config.rows[0].columns[0].widgets).toEqual([
      {
        widget: 'viz-2',
        dashboardCondition: {
          id: 'condition-2',
          datasetKey: 'condition-data',
          operator: 'hasNoData'
        }
      }
    ])
  })

  it('recomputes condition filtered data when moving a conditional widget to a row-data target', () => {
    const state = baseState()
    const data = [
      { name: 'Alice', value: 1 },
      { name: 'Bob', value: 2 }
    ]
    state.data = {
      'condition-data': data,
      'row-data': data
    }
    state.config.datasets = {
      'condition-data': { data },
      'row-data': { data }
    } as any
    state.config.rows = [
      state.config.rows[0],
      {
        dataKey: 'row-data',
        columns: [{ width: 12, widgets: [{ widget: 'viz-3' }] }],
        expandCollapseAllButtons: false
      }
    ] as any
    state.config.dashboard.sharedFilters = [
      {
        key: 'Source Name',
        type: 'datafilter',
        columnName: 'name',
        active: 'Alice',
        usedBy: ['viz-1']
      },
      {
        key: 'Target Row Name',
        type: 'datafilter',
        columnName: 'name',
        active: 'Bob',
        usedBy: [1]
      }
    ] as any
    state.filteredData = {
      'condition-1': [data[0]]
    }

    const nextState = reducer(state, {
      type: 'MOVE_VISUALIZATION',
      payload: {
        rowIdx: 1,
        colIdx: 0,
        entryIdx: 1,
        widget: {
          uid: 'viz-1',
          rowIdx: 0,
          colIdx: 0,
          entryIdx: 0
        }
      }
    } as any)

    expect(nextState.config.rows[1].columns[0].widgets?.[1].widget).toBe('viz-1')
    expect(nextState.filteredData).toMatchObject({
      '1': [data[1]],
      'condition-1': [data[1]]
    })
  })

  it('preserves shared filter widget and unknown targets when a condition edit replaces an id', () => {
    const state = baseState()
    state.config.dashboard.sharedFilters = [
      {
        key: 'County',
        type: 'datafilter',
        columnName: 'county',
        usedBy: ['legacy-footnote-target', 'viz-1']
      }
    ] as any

    const nextState = reducer(state, {
      type: 'UPDATE_ROW',
      payload: {
        rowIndex: 0,
        rowData: {
          columns: [
            {
              width: 12,
              widgets: [
                {
                  widget: 'viz-1',
                  dashboardCondition: {
                    id: 'condition-1-replacement',
                    datasetKey: 'condition-data',
                    operator: 'hasData'
                  }
                },
                {
                  widget: 'viz-2',
                  dashboardCondition: {
                    id: 'condition-2',
                    datasetKey: 'condition-data',
                    operator: 'hasNoData'
                  }
                }
              ]
            }
          ]
        }
      }
    } as any)

    expect(nextState.config.dashboard.sharedFilters[0].usedBy).toEqual(['legacy-footnote-target', 'viz-1'])
  })

  it('preserves shared filter widget and unknown targets when a row condition is cleared', () => {
    const state = baseState()
    state.filteredData = { 'row-condition-1': [{}] }
    state.config.rows[0].dashboardCondition = {
      id: 'row-condition-1',
      datasetKey: 'condition-data',
      operator: 'hasData'
    }
    state.config.dashboard.sharedFilters = [
      {
        key: 'County',
        type: 'datafilter',
        columnName: 'county',
        usedBy: ['legacy-footnote-target', 'viz-1']
      }
    ] as any

    const nextState = reducer(state, {
      type: 'UPDATE_ROW',
      payload: {
        rowIndex: 0,
        rowData: {
          dashboardCondition: undefined
        }
      }
    } as any)

    expect(nextState.config.dashboard.sharedFilters[0].usedBy).toEqual(['legacy-footnote-target', 'viz-1'])
    expect(nextState.filteredData).not.toHaveProperty('row-condition-1')
  })

  it('retains cached filtered data when only the row layout controls change', () => {
    const state = baseState()
    state.filteredData = { 'condition-1': [{}] }

    const nextState = reducer(state, {
      type: 'UPDATE_ROW',
      payload: { rowIndex: 0, rowData: { expandCollapseAllButtons: true } }
    })

    expect(nextState.config.rows[0].expandCollapseAllButtons).toBe(true)
    expect(nextState.filteredData).toBe(state.filteredData)
  })

  it('removes deleted widget targets while preserving unknown targets', () => {
    const state = baseState()
    state.config.dashboard.sharedFilters = [
      {
        key: 'County',
        type: 'datafilter',
        columnName: 'county',
        usedBy: ['legacy-footnote-target', 'viz-2']
      }
    ] as any

    const nextState = reducer(state, {
      type: 'DELETE_WIDGET',
      payload: { uid: 'viz-2' }
    })

    expect(nextState.config.dashboard.sharedFilters[0].usedBy).toEqual(['legacy-footnote-target'])
  })

  it.each([false, true])(
    'persists component-paste tracking through tab saves (cross-tab: %s)',
    isCrossDashboardPaste => {
      const state = baseState()
      delete state.config.rows[0].columns[0].widgets[0].dashboardCondition
      state.config.rows[0].columns.push({ width: 12 })
      state.config.multiDashboards = [
        {
          label: 'Tab A',
          dashboard: state.config.dashboard,
          visualizations: state.config.visualizations,
          rows: state.config.rows
        },
        {
          label: 'Tab B',
          dashboard: { sharedFilters: [] },
          visualizations: {},
          rows: [{ columns: [{ width: 6 }, { width: 6 }], expandCollapseAllButtons: false }]
        }
      ] as any
      state.config.activeDashboard = 0
      const previousTracking = {
        modernizationAccepted: true,
        fileToUrlConverted: true,
        columnRemappingApplied: true,
        customMetadata: 'preserve'
      }
      state.config.tracking = previousTracking

      const copiedWidget = createCopiedDashboardWidget(state.config, 'viz-1', 'Source')
      expect(copiedWidget.sourceDashboardIndex).toBe(0)
      expect(state.config.tracking).not.toHaveProperty('dashboardComponentPasted')
      const destinationTab = isCrossDashboardPaste ? 1 : 0
      const destinationState = isCrossDashboardPaste ? reducer(state, { type: 'SWITCH_CONFIG', payload: 1 }) : state
      const nextState = reducer(destinationState, {
        type: 'CLONE_VISUALIZATION',
        payload: {
          copiedWidget,
          rowIdx: 0,
          colIdx: 1,
          isCrossDashboardPaste
        }
      })
      const clonedWidgetKey = nextState.config.rows[0].columns[1].widgets?.[0]?.widget

      expect(clonedWidgetKey).toBeTruthy()
      expect(clonedWidgetKey).not.toBe('viz-1')
      expect(nextState.config.visualizations[clonedWidgetKey].uid).toBe(clonedWidgetKey)
      expect(nextState.config.multiDashboards[destinationTab].rows[0].columns[1].widgets?.[0]?.widget).toBe(
        clonedWidgetKey
      )
      expect(nextState.config.multiDashboards[1].label).toBe('Tab B')
      expect(nextState.config.tracking).toEqual({ ...previousTracking, dashboardComponentPasted: true })
      expect(nextState.config.multiDashboards[0]).not.toHaveProperty('tracking')

      const switched = reducer(nextState, { type: 'SWITCH_CONFIG', payload: isCrossDashboardPaste ? 0 : 1 })
      const saved = reducer(switched, { type: 'SAVE_CURRENT_CHANGES' })
      const published = JSON.parse(JSON.stringify(stripConfig(saved.config)))
      expect(published.tracking).toEqual({ ...previousTracking, dashboardComponentPasted: true })
      expect(published.multiDashboards[destinationTab].rows[0].columns[1].widgets?.[0]?.widget).toBe(clonedWidgetKey)
      expect(published.multiDashboards[1]).not.toHaveProperty('tracking')
    }
  )

  it('precomputes filtered data for a cloned visualization targeted by shared filters', () => {
    const state = baseState()
    const data = [
      { name: 'Alice', value: 1 },
      { name: 'Bob', value: 2 }
    ]

    delete state.config.rows[0].columns[0].widgets[0].dashboardCondition
    state.config.rows[0].columns.push({ width: 12 })
    state.config.datasets = {
      data1: { data }
    } as any
    state.data = { data1: data }
    state.config.visualizations['viz-1'] = {
      uid: 'viz-1',
      type: 'chart',
      visualizationType: 'Bar',
      dataKey: 'data1'
    } as any
    state.config.dashboard.sharedFilters = [
      {
        key: 'name',
        id: 1,
        type: 'datafilter',
        filterStyle: 'dropdown',
        showDropdown: true,
        parents: [],
        values: ['Alice', 'Bob'],
        active: 'Alice',
        columnName: 'name',
        usedBy: ['viz-1']
      }
    ] as any

    const nextState = reducer(state, {
      type: 'CLONE_VISUALIZATION',
      payload: { copiedWidget: copyWidgetFromState(state, 'viz-1'), rowIdx: 0, colIdx: 1 }
    })
    const clonedWidgetKey = nextState.config.rows[0].columns[1].widgets?.[0]?.widget

    expect(nextState.config.dashboard.sharedFilters[0].usedBy).toEqual(['viz-1', clonedWidgetKey])
    expect(nextState.filteredData).toMatchObject({
      'viz-1': [data[0]],
      [clonedWidgetKey]: [data[0]]
    })
  })

  it('uses the destination row as the cloned filter target when cloning a conditioned widget into row data', () => {
    const state = baseState()
    const data = [
      { name: 'Alice', value: 1 },
      { name: 'Bob', value: 2 }
    ]

    state.config.rows.push({
      dataKey: 'row-data',
      columns: [{ width: 12 }],
      expandCollapseAllButtons: false
    } as any)
    state.config.datasets = {
      'condition-data': { data },
      'row-data': { data }
    } as any
    state.data = {
      'condition-data': data,
      'row-data': data
    }
    state.config.dashboard.sharedFilters = [
      {
        key: 'name',
        id: 1,
        type: 'datafilter',
        filterStyle: 'dropdown',
        showDropdown: true,
        parents: [],
        values: ['Alice', 'Bob'],
        active: 'Alice',
        columnName: 'name',
        usedBy: ['viz-1']
      }
    ] as any

    const nextState = reducer(state, {
      type: 'CLONE_VISUALIZATION',
      payload: { copiedWidget: copyWidgetFromState(state, 'viz-1'), rowIdx: 1, colIdx: 0 }
    })
    const clonedEntry = nextState.config.rows[1].columns[0].widgets?.[0]
    const clonedConditionId = clonedEntry?.dashboardCondition?.id

    expect(clonedEntry?.widget).toBeTruthy()
    expect(clonedConditionId).toBeTruthy()
    expect(nextState.config.dashboard.sharedFilters[0].usedBy).toEqual(['viz-1', 1])
    expect(nextState.config.dashboard.sharedFilters[0].usedBy).not.toContain(clonedEntry?.widget)
    expect(nextState.filteredData[clonedConditionId as string]).toEqual([data[0]])
  })
})

describe('SET_SHARED_FILTERS', () => {
  it('recomputes filteredData when shared filter targets change', () => {
    const state = {
      ...makeState({
        datasets: {
          data1: { data: [{ name: 'Alice' }, { name: 'Bob' }] }
        },
        rows: [{ columns: [{ width: 12, widgets: [{ widget: 'vizA' }] }] }],
        visualizations: {
          vizA: { uid: 'vizA', type: 'data-bite', visualizationType: 'data-bite', dataKey: 'data1' }
        }
      }),
      data: {
        data1: [{ name: 'Alice' }, { name: 'Bob' }]
      },
      filteredData: { vizA: [{ name: 'Bob' }] }
    } as DashboardState

    const next = reducer(state, {
      type: 'SET_SHARED_FILTERS',
      payload: [
        {
          key: 'Name',
          type: 'datafilter',
          columnName: 'name',
          active: 'Alice',
          usedBy: ['vizA']
        }
      ]
    } as any)

    expect(next.filteredData).toEqual({
      vizA: [{ name: 'Alice' }]
    })
  })
})

describe('SWITCH_CONFIG', () => {
  const stateWithFilters = (persistFiltersAcrossTabs?: boolean): DashboardState => {
    const tabAFilters = [
      {
        key: 'State/Territory (1)',
        type: 'datafilter',
        columnName: 'State/Territory',
        order: 'asc',
        values: ['Alabama', 'California', 'Texas'],
        active: 'California'
      }
    ]
    const tabBFilters = [
      {
        key: 'State/Territory',
        type: 'datafilter',
        columnName: 'State/Territory',
        order: 'asc',
        values: ['Alabama', 'California', 'Texas'],
        active: 'Alabama'
      }
    ]
    return makeState({
      persistFiltersAcrossTabs,
      dashboard: { sharedFilters: tabAFilters },
      multiDashboards: [
        { label: 'Tab A', dashboard: { sharedFilters: tabAFilters }, visualizations: {}, rows: [] },
        { label: 'Tab B', dashboard: { sharedFilters: tabBFilters }, visualizations: {}, rows: [] }
      ]
    } as any)
  }

  it('carries the active filter value across tabs when persistFiltersAcrossTabs is enabled', () => {
    const state = stateWithFilters(true)
    const next = reducer(state, { type: 'SWITCH_CONFIG', payload: 1 })

    expect(next.config.activeDashboard).toBe(1)
    expect(next.config.dashboard.sharedFilters[0].active).toBe('California')
  })

  it('leaves the target tab default in place when persistFiltersAcrossTabs is disabled', () => {
    const state = stateWithFilters(false)
    const next = reducer(state, { type: 'SWITCH_CONFIG', payload: 1 })

    expect(next.config.activeDashboard).toBe(1)
    expect(next.config.dashboard.sharedFilters[0].active).toBe('Alabama')
  })

  it('handles undefined sharedFilters gracefully when flag is enabled', () => {
    const state = makeState({
      persistFiltersAcrossTabs: true,
      dashboard: { sharedFilters: undefined } as any,
      multiDashboards: [
        { label: 'Tab A', dashboard: { sharedFilters: undefined } as any, visualizations: {}, rows: [] },
        { label: 'Tab B', dashboard: { sharedFilters: undefined } as any, visualizations: {}, rows: [] }
      ]
    } as any)

    const next = reducer(state, { type: 'SWITCH_CONFIG', payload: 1 })

    expect(next.config.activeDashboard).toBe(1)
    expect(next.config.dashboard.sharedFilters).toEqual([])
  })

  it('hydrates the active projection without writing defaults into the stored target tab', () => {
    const state = makeState({
      dashboard: { sharedFilters: [] },
      multiDashboards: [
        { label: 'Tab A', dashboard: { sharedFilters: [] }, visualizations: {}, rows: [] },
        { label: 'Tab B', dashboard: { title: 'Sparse' }, visualizations: {}, rows: [] }
      ]
    } as any)

    const next = reducer(state, { type: 'SWITCH_CONFIG', payload: 1 })

    expect(next.config.dashboard).toMatchObject({ title: 'Sparse', theme: 'theme-blue', sharedFilters: [] })
    expect(next.config.multiDashboards[1].dashboard).toEqual({ title: 'Sparse' })
  })
})
