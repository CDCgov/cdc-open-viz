import { ConfigRow } from '../types/ConfigRow'
import { getColumnWidgetEntries } from './dashboardColumnWidgets'

// returns a dictionary of widget names and their corresponding row and column index
export const getVizRowColumnLocator = (
  rows: ConfigRow[]
): Record<string, { row: number; column: number; entry?: number }> =>
  rows.reduce((acc, curr, index) => {
    curr.columns?.forEach((column, columnIndex) => {
      getColumnWidgetEntries(column).forEach((entry, entryIndex) => {
        acc[entry.widget] = { row: index, column: columnIndex, entry: entryIndex }
      })
    })
    return acc
  }, {})
