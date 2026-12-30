export type DashboardCondition = {
  id?: string
  datasetKey?: string
  operator?: 'hasData' | 'hasNoData' | 'columnHasAnyValue' | 'columnHasNoneOfValues' | 'filtersIncomplete'
  columnName?: string
  values?: string[]
}

export type DashboardColumnWidget = {
  widget: string
  dashboardCondition?: DashboardCondition
}

type ColumnWithWidgets = {
  widgets?: DashboardColumnWidget[]
}

export const getColumnWidgetEntries = (column?: ColumnWithWidgets): DashboardColumnWidget[] =>
  column?.widgets?.filter(entry => !!entry?.widget) || []

export const getColumnWidgetKeys = (column?: ColumnWithWidgets): string[] =>
  getColumnWidgetEntries(column).map(entry => entry.widget)

export const hasAuthoredWidgetEntries = (column?: ColumnWithWidgets): boolean =>
  getColumnWidgetEntries(column).length > 0

export const setColumnWidgetEntries = <T extends ColumnWithWidgets>(column: T, entries: DashboardColumnWidget[]): T => {
  const populated = entries.filter(entry => !!entry?.widget)
  if (populated.length) return { ...column, widgets: populated }

  const nextColumn = { ...column }
  delete nextColumn.widgets
  return nextColumn
}
