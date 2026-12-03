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

  const dynamicBarSeries = visualizationType === 'Bar' ? series.find(item => item.dynamicCategory) : undefined
  const isHorizontalBar = visualizationType === 'Bar' && orientation === 'horizontal'
  // Static horizontal bars are laid out by row index.
  if (isHorizontalBar && !dynamicBarSeries) return []

  const parseDate = isDateScale(xAxis) && xAxis.dateParseFormat ? timeParse(xAxis.dateParseFormat) : undefined
  const tileColumn =
    smallMultipleChartTypes.has(visualizationType) &&
    orientation !== 'horizontal' &&
    smallMultiples?.mode === 'by-column'
      ? smallMultiples.tileColumn
      : undefined
  const plottedSeries = (dynamicBarSeries ? [dynamicBarSeries] : series)
    .filter(({ dataKey }) => dataKey)
    .map(({ dataKey, dynamicCategory }) => ({ dataKey, dynamicCategory, seen: new Set<string>() }))

  for (const row of rows) {
    const axisValue = row[xAxis.dataKey]
    if (axisValue == null || (xAxis.type === 'continuous' && String(axisValue).trim() === '')) continue
    if (tileColumn && row[tileColumn] == null) continue

    let position = axisValue
    if (isHorizontalBar) position = String(axisValue)
    else if (parseDate) position = parseDate(axisValue)?.getTime()
    else if (xAxis.type === 'continuous') position = Number(axisValue)
    else if (dynamicBarSeries) position = String(axisValue)
    if (position === undefined || (typeof position === 'number' && !Number.isFinite(position))) continue

    for (const { dataKey, dynamicCategory, seen } of plottedSeries) {
      const measure = row[dataKey]
      const hasMeasure = measure != null && (typeof measure !== 'string' || measure.trim() !== '')
      // The dynamic bar pivot can overwrite an existing value with a blank.
      if (!hasMeasure && !dynamicBarSeries) continue

      const seriesValue = dynamicCategory && row[dynamicCategory]
      const key = JSON.stringify([
        position,
        dynamicBarSeries ? String(seriesValue) : seriesValue,
        tileColumn && row[tileColumn]
      ])
      if (seen.has(key)) {
        const columns = [xAxis.dataKey, dynamicCategory, tileColumn].filter((column): column is string =>
          Boolean(column)
        )
        return [...new Set(columns)]
      }
      if (hasMeasure) seen.add(key)
    }
  }

  return []
}
