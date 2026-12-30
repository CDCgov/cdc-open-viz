import cloneDeep from 'lodash/cloneDeep'
import omit from 'lodash/omit'
import pick from 'lodash/pick'
import remove from 'lodash/remove'
import { getUpdateConfig } from '../helpers/getUpdateConfig'
import { getFilteredData } from '../helpers/getFilteredData'
import { MultiDashboard, MultiDashboardConfig } from '../types/MultiDashboard'
import DashboardActions from './dashboard.actions'
import { devToolsWrapper } from '@cdc/core/helpers/withDevTools'
import { Tab } from '../types/Tab'
import { Dashboard } from '../types/Dashboard'
import { ConfigRow } from '../types/ConfigRow'
import { AnyVisualization } from '@cdc/core/types/Visualization'
import { initialState } from '../DashboardContext'
import {
  canInsertColumnWidget,
  getColumnWidgetEntries,
  insertColumnWidget,
  rowHasWidgetStack,
  setColumnWidgetEntries
} from '../helpers/dashboardColumnWidgets'
import { dashboardConditionsSupportedForRow } from '../helpers/dashboardFilterTargets'
import { cloneDashboardWidget } from '../helpers/cloneDashboardWidget'
import { crossTabFilterValues } from '../helpers/crossTabFilterValues'
import defaults from '../data/initial-state'
import { applyConfigDefaults } from '@cdc/core/helpers/applyConfigDefaults'
import { CURRENT_COVE_CONFIG_VERSION } from '@cdc/core/helpers/coveUpdateWorker'

type BlankMultiConfig = {
  version: string
  dashboard: Partial<Dashboard>
  rows: Partial<ConfigRow>[]
  visualizations: Record<string, Object>
  table: Object
}

const createBlankDashboard: () => BlankMultiConfig = () => ({
  version: CURRENT_COVE_CONFIG_VERSION,
  dashboard: { sharedFilters: [] },
  rows: [{ columns: [{ width: 12 }] }],
  visualizations: {},
  table: {
    label: 'Data Table',
    show: false,
    showDownloadUrl: false,
    downloadUrlLabel: '',
    showVertical: true
  }
})

export type DashboardState = {
  config: MultiDashboardConfig
  data: Record<string, any[]>
  failedDatasetKeys?: string[]
  filteredData: Object
  loading: boolean
  preview: boolean
  tabSelected: Tab
  filtersApplied: boolean
}

const reducer = (state: DashboardState, action: DashboardActions): DashboardState => {
  switch (action.type) {
    case 'ADD_NEW_DASHBOARD': {
      const currentMultiDashboards = state.config.multiDashboards
      const label = 'New Dashboard ' + (currentMultiDashboards.length + 1)
      const newMultiDashboards = [...currentMultiDashboards, { ...createBlankDashboard(), label }]
      return applyMultiDashboards(state, newMultiDashboards)
    }
    case 'UPDATE_CONFIG': {
      const [config, filteredData] = getUpdateConfig(state)(...action.payload)
      return { ...state, config: saveMultiChanges(config, state.config.activeDashboard), filteredData }
    }
    case 'APPLY_CONFIG': {
      // using advanced editor. Wipe all existing data and apply new config
      const [config, filteredData] = getUpdateConfig(state)(...action.payload)
      // get the default data state
      const data = [...Object.values(config.visualizations), ...config.rows]
        .map(viz => viz.dataKey)
        .reduce((acc, key) => {
          const data = state.data[key] || state.config.datasets[key]?.data
          if (data) acc[key] = data
          return acc
        }, {})
      return { ...initialState, config: saveMultiChanges(config, state.config.activeDashboard), filteredData, data }
    }
    case 'SET_CONFIG': {
      if (
        action.payload.activeDashboard === undefined ||
        state.config.activeDashboard === action.payload.activeDashboard
      ) {
        return {
          ...state,
          config: saveMultiChanges({ ...state.config, ...action.payload }, action.payload.activeDashboard)
        }
      } else return state // ignore SET_CONFIG calls that have the wrong activeDashboard due to async api fetching
    }
    case 'SET_DATA': {
      if (
        action.payload.activeDashboard !== undefined &&
        state.config.activeDashboard !== action.payload.activeDashboard
      ) {
        return state
      }
      return {
        ...state,
        data: action.payload.data,
        failedDatasetKeys: action.payload.failedDatasetKeys ?? state.failedDatasetKeys
      }
    }
    case 'SET_FILTERED_DATA': {
      if (
        action.payload.activeDashboard !== undefined &&
        state.config.activeDashboard !== action.payload.activeDashboard
      ) {
        return state
      }
      return { ...state, filteredData: action.payload.filteredData }
    }
    case 'SET_LOADING': {
      return { ...state, loading: action.payload }
    }
    case 'SET_PREVIEW': {
      return { ...state, preview: action.payload }
    }
    case 'SET_SHARED_FILTERS': {
      const newSharedFilters = action.payload
      const newDashboardConfig = { ...state.config.dashboard, sharedFilters: newSharedFilters }
      const nextConfig = saveMultiChanges(
        { ...state.config, dashboard: newDashboardConfig },
        state.config.activeDashboard
      )
      const filteredData = getFilteredData({ ...state, config: nextConfig })
      return {
        ...state,
        config: nextConfig,
        filteredData
      }
    }
    case 'SET_TAB_SELECTED': {
      return { ...state, tabSelected: action.payload }
    }
    case 'REMOVE_MULTIDASHBOARD_AT_INDEX': {
      const newMultiDashboards = [...state.config.multiDashboards]
      remove(newMultiDashboards, (_, index) => {
        return index === action.payload
      })
      const config = {
        ...state.config,
        multiDashboards: newMultiDashboards,
        ...newMultiDashboards[0],
        activeDashboard: 0
      }
      if (newMultiDashboards.length === 0) return { ...state, config: omit(state.config, 'multiDashboards') }
      return applyMultiDashboards({ ...state, config }, newMultiDashboards)
    }
    case 'RENAME_DASHBOARD_TAB': {
      const newMultiDashboards = state.config.multiDashboards.map(dashboard => {
        if (dashboard.label === action.payload.current) {
          return { ...dashboard, label: action.payload.new }
        }
        return dashboard
      })
      const newConfig = { ...state.config, label: action.payload.new } // make sure active label is updated
      return applyMultiDashboards({ ...state, config: newConfig }, newMultiDashboards)
    }
    case 'REORDER_MULTIDASHBOARDS': {
      const { newIndex, currentIndex } = action.payload
      const newMultiDashboards = [...state.config.multiDashboards]
      newMultiDashboards.splice(newIndex, 0, newMultiDashboards.splice(currentIndex, 1)[0])
      // set activeDashboard to newIndex
      const config = { ...state.config, activeDashboard: newIndex }
      return applyMultiDashboards({ ...state, config }, newMultiDashboards)
    }
    case 'SAVE_CURRENT_CHANGES': {
      const saveSlot = state.config.activeDashboard
      const newMultiDashboards = [...state.config.multiDashboards]
      const label = newMultiDashboards[saveSlot].label
      const toSave = pick(state.config, ['dashboard', 'visualizations', 'rows'])
      newMultiDashboards[saveSlot] = { ...newMultiDashboards[saveSlot], ...toSave, label }
      const newConfig = saveMultiChanges(state.config, saveSlot)
      return { ...state, config: newConfig }
    }
    case 'INITIALIZE_MULTIDASHBOARDS': {
      const label = 'New Dashboard 1'
      const toSave = pick(state.config, ['dashboard', 'visualizations', 'rows'])
      const newMultiDashboards = [{ ...toSave, label }]
      const config = { ...state.config, activeDashboard: 0 }
      return applyMultiDashboards({ ...state, config }, newMultiDashboards)
    }
    case 'SWITCH_CONFIG': {
      const slot = action.payload
      const newConfigFields = state.config.multiDashboards[slot]
      const _newDatasets = cloneDeep(state.data)
      const nextConfig = applyConfigDefaults(
        { ...state.config, ...newConfigFields, activeDashboard: slot },
        defaults
      ) as MultiDashboardConfig
      if (state.config.persistFiltersAcrossTabs) {
        nextConfig.dashboard = {
          ...newConfigFields.dashboard,
          sharedFilters: crossTabFilterValues(
            state.config.dashboard?.sharedFilters || [],
            newConfigFields.dashboard?.sharedFilters || []
          )
        }
      }
      return { ...state, data: _newDatasets, config: nextConfig }
    }
    case 'TOGGLE_ROW': {
      const { rowIndex, colIndex } = action.payload
      const newRows = state.config.rows.map((row, index) => {
        if (index === rowIndex) {
          const newColumns = row.columns.map((col, i) => ({ ...col, hide: i === colIndex }))
          return { ...row, columns: newColumns }
        }
        return row
      })
      return { ...state, config: { ...state.config, rows: newRows } }
    }
    case 'ADD_VISUALIZATION': {
      const { newViz, rowIdx, colIdx, entryIdx } = action.payload
      const vizKey = newViz.uid
      const newRows = cloneDeep(state.config.rows)
      const row = newRows[rowIdx]
      if (!canInsertColumnWidget(row, colIdx, entryIdx)) return state
      row.columns[colIdx] = insertColumnWidget(row.columns[colIdx], { widget: vizKey })

      return {
        ...state,
        config: saveMultiChanges(
          { ...state.config, visualizations: { ...state.config.visualizations, [vizKey]: newViz }, rows: newRows },
          state.config.activeDashboard
        )
      }
    }
    case 'CLONE_VISUALIZATION': {
      const { copiedWidget, rowIdx, colIdx, entryIdx, isCrossDashboardPaste } = action.payload
      const nextConfig = cloneDashboardWidget(
        state.config,
        copiedWidget,
        { rowIdx, colIdx, entryIdx },
        { isCrossDashboardPaste }
      )

      if (nextConfig === state.config) return state

      const config = saveMultiChanges(nextConfig, state.config.activeDashboard)
      const filteredData = getFilteredData({ ...state, config })

      return {
        ...state,
        config,
        filteredData
      }
    }
    case 'MOVE_VISUALIZATION': {
      const { rowIdx, colIdx, entryIdx, widget } = action.payload
      const newRows = cloneDeep(state.config.rows)
      const sourceColumn = newRows[widget.rowIdx]?.columns[widget.colIdx]
      const sourceEntries = getColumnWidgetEntries(sourceColumn)
      const sourceIndex = sourceEntries.findIndex(entry => entry.widget === widget.uid)
      if (sourceIndex === -1) return state

      const targetRow = newRows[rowIdx]
      const sameColumn = rowIdx === widget.rowIdx && colIdx === widget.colIdx
      if (sameColumn && (entryIdx === undefined || !dashboardConditionsSupportedForRow(targetRow))) return state
      if (!sameColumn && !canInsertColumnWidget(targetRow, colIdx, entryIdx)) return state

      const [widgetEntry] = sourceEntries.splice(sourceIndex, 1)
      if (sameColumn) {
        sourceEntries.splice(entryIdx, 0, widgetEntry)
        targetRow.columns[colIdx] = setColumnWidgetEntries(sourceColumn, sourceEntries)
      } else {
        newRows[widget.rowIdx].columns[widget.colIdx] = setColumnWidgetEntries(sourceColumn, sourceEntries)
        targetRow.columns[colIdx] = insertColumnWidget(targetRow.columns[colIdx], widgetEntry)
      }

      const nextConfig = saveMultiChanges({ ...state.config, rows: newRows }, state.config.activeDashboard)
      const filteredData = getFilteredData({ ...state, config: nextConfig })

      return {
        ...state,
        config: nextConfig,
        filteredData
      }
    }
    case 'RESET_VISUALIZATION': {
      const { vizKey } = action.payload
      const updatedViz = { ...state.config.visualizations[vizKey] } as AnyVisualization
      delete updatedViz.data
      delete updatedViz.dataKey
      delete updatedViz.dataDescription
      delete updatedViz.formattedData
      return {
        ...state,
        config: saveMultiChanges(
          { ...state.config, visualizations: { ...state.config.visualizations, [vizKey]: updatedViz } },
          state.config.activeDashboard
        )
      }
    }
    case 'UPDATE_VISUALIZATION': {
      const { vizKey, configureData } = action.payload
      const updatedViz = { ...state.config.visualizations[vizKey], ...configureData } as AnyVisualization
      return {
        ...state,
        config: saveMultiChanges(
          { ...state.config, visualizations: { ...state.config.visualizations, [vizKey]: updatedViz } },
          state.config.activeDashboard
        )
      }
    }
    case 'UPDATE_ROW': {
      const { rowIndex, rowData } = action.payload
      const row = { ...state.config.rows[rowIndex], ...rowData }
      if (!dashboardConditionsSupportedForRow(row) && rowHasWidgetStack(row)) return state

      const newRows = [...state.config.rows]
      newRows[rowIndex] = row
      const config = saveMultiChanges({ ...state.config, rows: newRows }, state.config.activeDashboard)
      const conditionUpdated = 'dashboardCondition' in rowData || 'columns' in rowData
      const filteredData = conditionUpdated ? getFilteredData({ ...state, config }) : state.filteredData
      return { ...state, config, filteredData }
    }
    case 'DELETE_WIDGET': {
      const { uid } = action.payload
      const newRows = cloneDeep(state.config.rows)
      const newVisualizations = cloneDeep(state.config.visualizations)
      delete newVisualizations[uid]
      const newSharedFilters = cloneDeep(state.config.dashboard.sharedFilters)
      if (newSharedFilters && newSharedFilters.length > 0) {
        newSharedFilters.forEach(sharedFilter => {
          if (sharedFilter.usedBy && sharedFilter.usedBy.indexOf(uid) !== -1) {
            sharedFilter.usedBy.splice(sharedFilter.usedBy.indexOf(uid), 1)
          }
        })
      }

      const filteredRows = newRows.map(row => ({
        ...row,
        columns: row.columns.map(column =>
          setColumnWidgetEntries(
            column,
            getColumnWidgetEntries(column).filter(entry => entry.widget !== uid)
          )
        )
      }))

      const nextConfig = {
        ...state.config,
        dashboard: {
          ...state.config.dashboard,
          sharedFilters: newSharedFilters
        },
        visualizations: newVisualizations,
        rows: filteredRows
      }

      return {
        ...state,
        config: saveMultiChanges(nextConfig, state.config.activeDashboard)
      }
    }
    case 'UPDATE_TOGGLE_NAME': {
      const { rowIndex, columnIndex, toggleName } = action.payload
      const newRows = state.config.rows.map((row, index) => {
        if (index === rowIndex) {
          const newColumns = row.columns.map((col, i) => ({
            ...col,
            toggleName: i === columnIndex ? toggleName : col.toggleName
          }))
          return { ...row, columns: newColumns }
        }
        return row
      })
      return { ...state, config: { ...state.config, rows: newRows } }
    }
    case 'SET_FILTERS_APPLIED': {
      return { ...state, filtersApplied: action.payload }
    }
    default:
      return state
  }
}

const saveMultiChanges = (config: MultiDashboardConfig, saveSlot?: number): MultiDashboardConfig => {
  if (saveSlot === undefined || !config.multiDashboards) return config
  const newMultiDashboards = [...config.multiDashboards]
  const label = newMultiDashboards[saveSlot].label
  const toSave = pick(config, ['dashboard', 'visualizations', 'rows'])
  newMultiDashboards[saveSlot] = { ...newMultiDashboards[saveSlot], ...toSave, label }
  return { ...config, multiDashboards: newMultiDashboards }
}

const applyMultiDashboards = (state: DashboardState, newMultiDashboards: MultiDashboard[]): DashboardState => ({
  ...state,
  config: { ...state.config, multiDashboards: newMultiDashboards }
})

export default devToolsWrapper<DashboardState, DashboardActions>(reducer)
