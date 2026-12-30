import cloneConfig from '../cloneConfig'
import { setColumnWidgetEntries } from '../dashboardColumnWidgets'

const migrateDashboardColumns = rows => {
  if (!Array.isArray(rows)) return

  rows.forEach(row => {
    if (!Array.isArray(row?.columns)) return

    row.columns = row.columns.map(column => {
      if (!column || typeof column !== 'object') return column

      const { widget, conditionalWidgets, ...currentColumn } = column
      if (Array.isArray(currentColumn.widgets)) return setColumnWidgetEntries(currentColumn, currentColumn.widgets)

      const entries = Array.isArray(conditionalWidgets) ? conditionalWidgets.filter(entry => entry?.widget) : []
      if (!entries.length && widget) entries.push({ widget })
      return setColumnWidgetEntries(currentColumn, entries)
    })
  })
}

const backfillTileTitleTemplate = config => {
  if (
    config.type === 'chart' &&
    config.smallMultiples &&
    typeof config.smallMultiples === 'object' &&
    !Array.isArray(config.smallMultiples)
  ) {
    if (config.smallMultiples.titleTemplate === undefined) {
      config.smallMultiples.titleTemplate = '{{tileTitle}}'
    }
  }
}

const run_4_27_1_migrations = config => {
  if (!config || typeof config !== 'object') return

  backfillTileTitleTemplate(config)

  if (config.type !== 'dashboard') return

  migrateDashboardColumns(config.rows)
  if (config.visualizations) {
    Object.values(config.visualizations).forEach(visualization => {
      run_4_27_1_migrations(visualization)
    })
  }
}

const update_4_27_1 = config => {
  const newConfig = cloneConfig(config)
  run_4_27_1_migrations(newConfig)
  newConfig.version = '4.27.1'
  return newConfig
}

export default update_4_27_1
