import type { ConfigRow } from '../types/ConfigRow'
import type { DashboardConfig } from '../types/DashboardConfig'
import { getColumnWidgetEntries } from './dashboardColumnWidgets'
import { evaluateDashboardCondition } from './dashboardConditions'
import { dashboardConditionsSupportedForRow } from './dashboardFilterTargets'
import { hasVisibleDashboardFiltersForIndexes } from './filterVisibility'
import { hasDashboardApplyBehavior } from './hasDashboardApplyBehavior'

export const getConditionEligibleColumns = (row: ConfigRow, filteredData: Object): string[][] => {
  const supportsConditions = dashboardConditionsSupportedForRow(row)
  if (
    supportsConditions &&
    row.dashboardCondition &&
    !evaluateDashboardCondition(row.dashboardCondition, filteredData[row.dashboardCondition.id]).matches
  ) {
    return row.columns.map(() => [])
  }

  return row.columns.map(column => {
    if (!column.width) return []

    const entries = getColumnWidgetEntries(column)
    if (!supportsConditions) return entries.slice(0, 1).map(entry => entry.widget)

    return entries
      .filter(
        ({ dashboardCondition }) =>
          !dashboardCondition ||
          evaluateDashboardCondition(dashboardCondition, filteredData[dashboardCondition.id]).matches
      )
      .map(entry => entry.widget)
  })
}

export const getVisibleRowColumns = (
  row: ConfigRow,
  config: DashboardConfig,
  filteredData: Object,
  inNoDataState: boolean
): string[][] => {
  const sharedFilters = config.dashboard.sharedFilters
  const applyFilterIndexes =
    inNoDataState && hasDashboardApplyBehavior(config.visualizations)
      ? Object.values(config.visualizations).flatMap(viz =>
          viz.type === 'dashboardFilters' && !viz.autoLoad ? viz.sharedFilterIndexes : []
        )
      : []
  const hasPendingApplyFilter = applyFilterIndexes.some(index => {
    const filter = sharedFilters[index]
    if (!filter) return false

    const { queuedActive, active, subGrouping } = filter
    if (!active && !queuedActive) return true
    if (!queuedActive) return false
    if (subGrouping) return queuedActive[0] !== active || queuedActive[1] !== subGrouping.active
    return queuedActive !== active
  })

  return getConditionEligibleColumns(row, filteredData).map(keys =>
    keys.filter(key => {
      const viz = config.visualizations[key]
      if (!viz) return false

      if (viz.type === 'dashboardFilters') {
        return (
          hasVisibleDashboardFiltersForIndexes(sharedFilters, viz.sharedFilterIndexes) &&
          (!inNoDataState || viz.filterBehavior === 'Apply Button' || !viz.autoLoad || !hasPendingApplyFilter)
        )
      }

      return (
        !inNoDataState ||
        viz.filterBehavior === 'Apply Button' ||
        (viz.type === 'markup-include' && !row.dataKey && !viz.dataKey)
      )
    })
  )
}
