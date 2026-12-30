import { DashboardState } from '../store/dashboard.reducer'
import { DashboardConfig as Config, DashboardConfig } from '../types/DashboardConfig'
import { ensureRowConditionIds, getDashboardConditionFilteredData } from './dashboardConditions'
import { getApplicableFiltersForTarget, getDashboardConditionTargets } from './dashboardFilterTargets'
import { filterData } from './filterData'
import { generateValuesForFilter } from './generateValuesForFilter'
import { getFormattedData } from './getFormattedData'
import { getVizKeys } from './getVizKeys'
import { getVizRowColumnLocator } from './getVizRowColumnLocator'
import { getSourceOrderDropdownActive, isSourceOrderDataDropdown } from './sourceOrderDropdown'

import { getQueryStringFilterValue } from '@cdc/core/helpers/queryStringUtils'

type UpdateState = Omit<DashboardState, 'config'> & {
  config?: DashboardConfig
}

export const getUpdateConfig =
  (state: UpdateState) =>
  (newConfig, dataOverride?: Object): [Config, Object] => {
    let newFilteredData = {}
    newConfig.rows = ensureRowConditionIds(newConfig.rows)
    let visualizationKeys = getVizKeys(newConfig)

    const vizRowColumnLocator = getVizRowColumnLocator(newConfig.rows)

    if (newConfig.dashboard.sharedFilters) {
      newConfig.dashboard.sharedFilters.forEach((filter, i) => {
        const filterIsSetByVizData = !!visualizationKeys.find(key => key === filter.setBy)
        const _filter = newConfig.dashboard.sharedFilters[i]

        const setValuesAndActive = filterValues => {
          _filter.values = filterValues
          if (filterValues.length > 0) {
            const defaultValues = _filter.pivot ? _filter.values : _filter.values[0]
            const hasValidDefault = _filter.defaultValue !== undefined && filterValues.includes(_filter.defaultValue)
            const configuredDefault = hasValidDefault
              ? _filter.pivot || _filter.filterStyle === 'multi-select'
                ? [_filter.defaultValue]
                : _filter.defaultValue
              : undefined

            const queryStringFilterValue = getQueryStringFilterValue(_filter)
            if (queryStringFilterValue) {
              _filter.active = queryStringFilterValue
            } else if (isSourceOrderDataDropdown(_filter)) {
              _filter.active = getSourceOrderDropdownActive(_filter)
            } else {
              _filter.active = _filter.active || configuredDefault || defaultValues
            }
          }
        }

        const filterValues = generateValuesForFilter(filter.columnName, dataOverride || state.data)
        if (filterIsSetByVizData) {
          if (_filter.order === 'asc') {
            filterValues.sort()
          }
          if (_filter.order === 'desc') {
            filterValues.sort().reverse()
          }

          setValuesAndActive(filterValues)
        } else if ((!filter.values || filter.values.length === 0) && filter.showDropdown) {
          setValuesAndActive(filterValues)
        } else if (isSourceOrderDataDropdown(filter)) {
          setValuesAndActive(filter.values)
        }
      })

      visualizationKeys.forEach(visualizationKey => {
        const locator = vizRowColumnLocator[visualizationKey]
        if (newConfig.rows[locator?.row]?.dataKey) return // data configured on the row level
        const applicableFilters = getApplicableFiltersForTarget(newConfig.dashboard, visualizationKey, {
          includeUnscoped: true
        })

        if (applicableFilters) {
          const visualization = newConfig.visualizations[visualizationKey]
          const _newConfigDataSet = newConfig.datasets[visualization.dataKey]
          const formattedData = getFormattedData(
            _newConfigDataSet?.data || visualization.data,
            visualization.dataDescription
          )
          const _data = formattedData || (dataOverride || state.data)[visualization.dataKey]
          newFilteredData[visualizationKey] = filterData(applicableFilters, _data)
        }
      })

      newConfig.rows.forEach((row, rowIndex) => {
        if (!row.dataKey) return

        const applicableFilters = getApplicableFiltersForTarget(newConfig.dashboard, rowIndex, {
          includeUnscoped: true
        })

        if (applicableFilters) {
          const datasetData = newConfig.datasets?.[row.dataKey]?.data
          const formattedData = getFormattedData(row.data || datasetData, row.dataDescription)
          const _data = formattedData || (dataOverride || state.data)[row.dataKey]
          newFilteredData[rowIndex] = filterData(applicableFilters, _data)
        }
      })

      const conditionDataSource = {
        ...(state.data || {}),
        ...(dataOverride || {}),
        ...Object.keys(newConfig.datasets || {}).reduce((acc, datasetKey) => {
          const datasetData = newConfig.datasets[datasetKey]?.data
          if (datasetData) {
            acc[datasetKey] = datasetData
          }
          return acc
        }, {} as Record<string, any[]>)
      }

      getDashboardConditionTargets(newConfig.rows).forEach(conditionTarget => {
        const filteredData = getDashboardConditionFilteredData(
          conditionTarget.dashboardCondition,
          newConfig.dashboard,
          conditionDataSource,
          conditionTarget.filterTarget
        )

        if (filteredData !== undefined) {
          newFilteredData[conditionTarget.id] = filteredData
        }
      })
    }
    //Enforce default values that need to be calculated at runtime
    newConfig.runtime = {}
    return [newConfig, newFilteredData]
  }
