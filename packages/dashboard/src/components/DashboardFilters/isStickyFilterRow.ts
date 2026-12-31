import { getColumnPrimaryWidget, hasAuthoredWidgetEntries } from '../../helpers/dashboardColumnWidgets'
import { hasVisibleDashboardFiltersForIndexes } from '../../helpers/filterVisibility'
import type { ConfigRow } from '../../types/ConfigRow'
import type { DashboardConfig } from '../../types/DashboardConfig'

export const isStickyFilterRow = (row: ConfigRow, config: Pick<DashboardConfig, 'dashboard' | 'visualizations'>) => {
  if (
    row.dashboardCondition ||
    row.toggle ||
    row.multiVizColumn ||
    row.originalMultiVizColumn ||
    row.expandCollapseAllButtons
  ) {
    return false
  }

  const authoredColumns = row.columns.filter(hasAuthoredWidgetEntries)
  const [column] = authoredColumns
  if (authoredColumns.length !== 1 || column.width !== 12 || column.conditionalWidgets?.length) return false

  const widget = getColumnPrimaryWidget(column)
  const visualization = widget ? config.visualizations?.[widget] : undefined
  return (
    visualization?.type === 'dashboardFilters' &&
    visualization.stickyFilters === true &&
    hasVisibleDashboardFiltersForIndexes(config.dashboard.sharedFilters, visualization.sharedFilterIndexes)
  )
}
