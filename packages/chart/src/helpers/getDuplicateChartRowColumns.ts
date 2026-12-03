import { isDateScale } from '@cdc/core/helpers/cove/date'
import { timeParse } from 'd3-time-format'
import type { ChartConfig } from '../types/ChartConfig'

const smallMultipleChartTypes = new Set(['Bar', 'Line', 'Area Chart', 'Combo'])
const supportedChartTypes = new Set([...smallMultipleChartTypes, 'Spark Line', 'Horizon Chart'])

export const getDuplicateChartRowColumns = (config: ChartConfig, rows: object[] | undefined): string[] => {
  const { visualizationType, visualizationSubType, xAxis, series, smallMultiples, orientation } = config
  if (
    !rows ||
    rows.length < 2 ||
    !xAxis?.dataKey ||
    !supportedChartTypes.has(visualizationType) ||
    visualizationSubType === 'racing'
  ) {
    return []
  }

  const dynamicCategory = series.find(item => item.dynamicCategory)?.dynamicCategory
  const isDynamicBar = visualizationType === 'Bar' && Boolean(dynamicCategory)
  const isHorizontalBar = visualizationType === 'Bar' && orientation === 'horizontal'
  // Static horizontal bars are laid out by row index.
  if (isHorizontalBar && !isDynamicBar) return []

  const parseDate = isDateScale(xAxis) && xAxis.dateParseFormat ? timeParse(xAxis.dateParseFormat) : undefined
  const hasStaticSeries = series.some(item => !item.dynamicCategory)
  const seriesColumn = isDynamicBar || !hasStaticSeries ? dynamicCategory : undefined
  const tileColumn =
    smallMultipleChartTypes.has(visualizationType) &&
    orientation !== 'horizontal' &&
    smallMultiples?.mode === 'by-column'
      ? smallMultiples.tileColumn
      : undefined
  const seen = new Set<string>()

  const hasDuplicate = rows.some(row => {
    const axisValue = row[xAxis.dataKey]
    if (axisValue == null || (xAxis.type === 'continuous' && String(axisValue).trim() === '')) return false
    if (tileColumn && row[tileColumn] == null) return false

    let position = axisValue
    if (isHorizontalBar) position = String(axisValue)
    else if (parseDate) position = parseDate(axisValue)?.getTime()
    else if (xAxis.type === 'continuous') position = Number(axisValue)
    else if (isDynamicBar) position = String(axisValue)
    if (position === undefined || (typeof position === 'number' && !Number.isFinite(position))) return false

    const seriesValue = seriesColumn && row[seriesColumn]
    const key = JSON.stringify([
      position,
      isDynamicBar ? String(seriesValue) : seriesValue,
      tileColumn && row[tileColumn]
    ])
    if (seen.has(key)) return true
    seen.add(key)
    return false
  })

  const columns = [xAxis.dataKey, seriesColumn, tileColumn].filter((column): column is string => Boolean(column))
  return hasDuplicate ? [...new Set(columns)] : []
}
