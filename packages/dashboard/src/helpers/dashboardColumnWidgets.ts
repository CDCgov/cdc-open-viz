import type { ConfigRow } from '../types/ConfigRow'
import {
  getColumnWidgetEntries,
  setColumnWidgetEntries,
  type DashboardColumnWidget
} from '@cdc/core/helpers/dashboardColumnWidgets'

export {
  getColumnWidgetEntries,
  getColumnWidgetKeys,
  hasAuthoredWidgetEntries,
  setColumnWidgetEntries
} from '@cdc/core/helpers/dashboardColumnWidgets'

export const rowHasWidgetStack = (row: ConfigRow) =>
  row.columns.some(column => getColumnWidgetEntries(column).length > 1)

export const canInsertColumnWidget = (row: ConfigRow, columnIndex: number, entryIndex?: number) => {
  const column = row?.columns?.[columnIndex]
  if (!column) return false

  const count = getColumnWidgetEntries(column).length
  if (!count) return entryIndex === undefined || entryIndex === 0

  return !row.toggle && !row.multiVizColumn && !row.originalMultiVizColumn && entryIndex === count
}

export const insertColumnWidget = (column: ConfigRow['columns'][number], entry: DashboardColumnWidget) =>
  setColumnWidgetEntries(column, [...getColumnWidgetEntries(column), entry])
