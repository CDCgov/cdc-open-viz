import { getSelectedBarSeriesKeys } from '../helpers/barLegendHighlight'
import { useContext, useRef, useLayoutEffect } from 'react'
// Local imports
import parse from 'html-react-parser'
import ConfigContext from '../ConfigContext'
import { type ChartContext } from '../types/ChartContext'
import { formatNumber as formatColNumber } from '@cdc/core/helpers/cove/number'
import { isDateScale } from '@cdc/core/helpers/cove/date'
import { getSeriesValueLabel } from '@cdc/core/helpers/getSeriesName'
// Third-party library imports
import { localPoint } from '@visx/event'
import { bisector } from 'd3-array'
import find from 'lodash/find'
import omit from 'lodash/omit'
import pick from 'lodash/pick'
import round from 'lodash/round'
import uniq from 'lodash/uniq'
import { getHorizontalBarHeights } from '../components/BarChart/helpers/getBarHeights'
import {
  findColumnConfigByName,
  getAdditionalColumnFormattingParams,
  getSeriesColumnFormattingParams,
  getSeriesOwnedColumnNames
} from '../helpers/seriesColumnSettings'
import {
  buildTooltipRow,
  combineTooltipBodyRows,
  getTooltipSeriesMarker,
  orderTooltipRows,
  shouldShowTooltipSeriesRow,
  tooltipHasMarkerColumn,
  type TooltipRow
} from '../helpers/tooltipHelpers'
import { publishAnalyticsEvent } from '@cdc/core/helpers/metrics/helpers'
import { getVizSubType, getVizTitle } from '@cdc/core/helpers/metrics/utils'

type TooltipListItemProps = {
  row: TooltipRow
  index: number
  useMarkerColumn?: boolean
}

type TooltipBodyProps = Omit<TooltipListItemProps, 'useMarkerColumn'> & {
  activeLabel: string
  useMarkerColumn: boolean
}

const renderTooltipMarker = (
  shouldRenderMarkerSlot: boolean,
  markerColor: TooltipRow['markerColor'],
  markerShape: NonNullable<TooltipRow['markerShape']>
) => {
  if (!shouldRenderMarkerSlot) return null

  return (
    <span className='tooltip-marker-slot' aria-hidden='true'>
      {markerColor ? (
        <span
          className={`tooltip-marker-swatch tooltip-marker-swatch--${markerShape}`}
          style={{ backgroundColor: markerColor }}
        />
      ) : null}
    </span>
  )
}

export const useTooltip = props => {
  // Track the last X-axis value to prevent duplicate analytics events
  const lastAnalyticsXValue = useRef<string | number | null>(null)
  const {
    tableData: data,
    config,
    colorScale,
    formatNumber,
    capitalize,
    formatDate,
    formatTooltipsDate,
    parseDate,
    setSharedFilter,
    isDraggingAnnotation,
    seriesHighlight
  } = useContext<ChartContext>(ConfigContext)
  const { xScale, yScale, seriesScale, showTooltip, hideTooltip, interactionLabel = '' } = props
  const { xAxis, visualizationType, orientation, yAxis, runtime } = config
  const seriesOwnedColumnNames = getSeriesOwnedColumnNames(config.series)
  // Track the latest xScale in a ref to prevent stale closures
  const xScaleRef = useRef(xScale)

  // Update ref whenever xScale prop changes
  useLayoutEffect(() => {
    xScaleRef.current = xScale
  }, [xScale])

  const Y_AXIS_SIZE = Number(props.yAxisWidth || 0)

  // function handles only Single series hovered data tooltips
  const findDataKeyByThreshold = (mouseY, datapoint) => {
    let hoveredKey = null
    let hoveredValue = null
    const dynamicSeries = config.series.find(s => s.dynamicCategory)
    if (dynamicSeries) {
      hoveredKey = datapoint[dynamicSeries.dynamicCategory]
      hoveredValue = datapoint[dynamicSeries.dataKey]
    } else {
      let sum = 0
      let threshold
      try {
        threshold = Number(yScale.invert(mouseY))
      } catch (e) {
        return []
      }
      for (let key of config.runtime?.seriesKeys) {
        if (datapoint.hasOwnProperty(key)) {
          sum += Number(datapoint[key])
          if (sum >= threshold) {
            hoveredValue = datapoint[key]
            hoveredKey = key
            break
          }
        }
      }
    }

    // Return null if no matching data is found
    return [hoveredKey, hoveredValue]
  }

  const getFormattedValue = (seriesKey, value, config, getAxisPosition) => {
    // handle case where data is missing
    const showMissingDataValue =
      config.general.showMissingDataLabel && (value === null || value === undefined || value === '' || value === 'null')
    const seriesColumnConfig = findColumnConfigByName(config.columns || {}, seriesKey)?.columnConfig
    const formattingParams = getSeriesColumnFormattingParams(seriesColumnConfig)
    const formattedValue =
      seriesKey === config.xAxis.dataKey
        ? value
        : formatColNumber(value, getAxisPosition(seriesKey), false, config, formattingParams)

    return showMissingDataValue ? 'N/A' : formattedValue
  }

  const createTooltipRow = ({
    key,
    value,
    kind,
    axisPosition,
    seriesKey
  }: {
    key: string
    value: string | number
    kind: TooltipRow['kind']
    axisPosition?: string
    seriesKey?: string
  }): TooltipRow =>
    (() => {
      const marker = kind === 'series' ? getTooltipSeriesMarker(config, colorScale, seriesKey || key) : null

      return buildTooltipRow({
        key,
        value,
        axisPosition,
        kind,
        seriesKey,
        markerColor: marker?.markerColor ?? null,
        markerShape: marker?.markerShape
      })
    })()

  /**
   * Handles the mouse over event for the tooltip.
   * @function handleTooltipMouseOver
   * @param {Event} e - The event object.
   * @return {void} - The tooltip information is displayed
   */
  const handleTooltipMouseOver = (e, additionalChartData) => {
    if (visualizationType === 'Bump Chart') return
    //e.stopPropagation()
    if (isDraggingAnnotation) return

    const eventSvgCoords = localPoint(e)
    const { x, y } = eventSvgCoords

    const resolvedScaleValues = getResolvedScaleValues([x, y])
    const singleSeriesValue = getYValueFromCoordinate(y, resolvedScaleValues)

    const columnsWithTooltips = []
    const tooltipItems: TooltipRow[] = []
    for (const [colKey, column] of Object.entries(config.columns)) {
      const columnName = column.name || colKey
      if (seriesOwnedColumnNames.includes(columnName)) continue

      // Extra columns own their affixes; explicit blanks prevent fallback to the value-axis units.
      const formattingParams = getAdditionalColumnFormattingParams(column)

      const pieColumnData = additionalChartData?.data?.[column.name]
      const columnData =
        config.tooltips.singleSeries && visualizationType === 'Line'
          ? resolvedScaleValues.filter(
              value => value[config.runtime.series[0].dynamicCategory] === singleSeriesValue
            )[0][colKey]
          : resolvedScaleValues[0]?.[colKey]
      const closestValue = config.visualizationType === 'Pie' ? pieColumnData : columnData

      const formattedValue = formatColNumber(closestValue, 'left', false, config, formattingParams)

      if (column.tooltips) {
        columnsWithTooltips.push({
          label: column.label,
          value: formattedValue,
          tooltipPosition: column.tooltipPosition
        })
      }
    }
    const additionalTooltipItems: TooltipRow[] = []

    columnsWithTooltips.forEach(columnData => {
      additionalTooltipItems.push({
        ...createTooltipRow({ key: columnData.label, value: columnData.value, kind: 'extra' }),
        tooltipPosition: columnData.tooltipPosition
      })
    })

    if (visualizationType === 'Pie') {
      const roundTo = Number(config.dataFormat.roundTo) || 0

      const pieData = additionalChartData?.data ?? {}
      const startAngle = additionalChartData?.startAngle ?? 0
      const endAngle = additionalChartData?.endAngle ?? 0
      const actualPieValue = Number(additionalChartData.data[config?.yAxis?.dataKey])

      const degrees = ((endAngle - startAngle) * 180) / Math.PI
      const pctOf360 = (degrees / 360) * 100
      const pctString = value => value.toFixed(roundTo) + '%'
      const showPiePercent = config.dataFormat.showPiePercent || false

      if (showPiePercent && pieData[config.xAxis.dataKey] === 'Calculated Area') {
        tooltipItems.push(
          createTooltipRow({
            key: '',
            value: 'Calculated Area',
            kind: 'heading'
          })
        )
      } else {
        tooltipItems.push(
          createTooltipRow({
            key: config.xAxis.dataKey,
            value: pieData[config.xAxis.dataKey],
            kind: 'heading'
          }),
          createTooltipRow({
            key: config.runtime.yAxis.label || config.runtime.yAxis.dataKey,
            value: showPiePercent ? pctString(actualPieValue) : formatNumber(pieData[config.runtime.yAxis.dataKey]),
            kind: 'extra'
          })
        )
        if (!showPiePercent) {
          tooltipItems.push(
            createTooltipRow({
              key: 'Percent',
              value: pctString(pctOf360),
              kind: 'extra'
            })
          )
        }
      }
    }

    if (visualizationType === 'Forest Plot') {
      tooltipItems.push(
        createTooltipRow({
          key: config.xAxis.dataKey,
          value: getClosestYValue(y),
          kind: 'heading'
        })
      )
    }

    const isLinearChart = !['Pie', 'Forest Plot'].includes(visualizationType)
    if (isLinearChart) {
      const getAxisPosition = seriesKey => {
        const seriesObj = config.runtime.series.filter(s => s.dataKey === seriesKey)[0]
        const position = seriesObj?.axis ? String(seriesObj.axis).toLowerCase() : 'left'
        return position
      }
      if (!config.tooltips.singleSeries || visualizationType === 'Line') {
        // Collect analytics data for all series
        const analyticsSeriesData: string[] = []
        let xAxisValue: string | number | null = null

        tooltipItems.push(
          ...getIncludedTooltipSeries()
            ?.filter(seriesKey => {
              const series = config.runtime.series?.find(
                s => s.dataKey === seriesKey && s?.tooltip && !s.dynamicCategory
              )
              return series || config.xAxis?.dataKey == seriesKey || visualizationType === 'Forecasting'
            })
            ?.flatMap(seriesKey => {
              const value = resolvedScaleValues[0]?.[seriesKey]
              const formattedValue = getFormattedValue(seriesKey, value, config, getAxisPosition)
              const seriesObjWithName = config.runtime.series.find(
                series => series.dataKey === seriesKey && series.name !== undefined
              )
              const showTooltipSeriesRow = shouldShowTooltipSeriesRow({
                legendBehavior: config.legend?.behavior,
                seriesHighlight:
                  config.visualizationType === 'Bar' && config.visualizationSubType !== 'stacked'
                    ? getSelectedBarSeriesKeys(config, seriesHighlight)
                    : seriesHighlight,
                seriesKey
              })

              if (
                (value === null || value === undefined || value === '' || formattedValue === 'N/A') &&
                config.general.hideNullValue
              ) {
                return []
              } else if (config.xAxis?.dataKey == seriesKey) {
                return [
                  createTooltipRow({
                    key: seriesKey,
                    value: formattedValue,
                    axisPosition: getAxisPosition(seriesKey),
                    kind: 'heading'
                  })
                ]
              } else if (!showTooltipSeriesRow) {
                return []
              } else if (seriesObjWithName && seriesObjWithName.name === '') {
                return [
                  createTooltipRow({
                    key: '',
                    value: formattedValue,
                    axisPosition: getAxisPosition(seriesKey),
                    kind: 'series',
                    seriesKey
                  })
                ]
              } else {
                return [
                  createTooltipRow({
                    key: seriesKey,
                    value: formattedValue,
                    axisPosition: getAxisPosition(seriesKey),
                    kind: 'series',
                    seriesKey
                  })
                ]
              }
            })
        )

        // Publish a single analytics event with all tooltip data
        // Only publish if the X-axis value has changed (different from last hover)
        if (analyticsSeriesData.length > 0 && xAxisValue !== lastAnalyticsXValue.current) {
          lastAnalyticsXValue.current = xAxisValue

          // Extract series names for the series field
          const seriesNames = analyticsSeriesData.map(item => item.split(':')[0].trim()).join(', ')

          const specifics = xAxisValue
            ? `series: ${seriesNames}, x: ${xAxisValue}, ${analyticsSeriesData.join(', ')}`
            : `series: ${seriesNames}, ${analyticsSeriesData.join(', ')}`

          publishAnalyticsEvent({
            vizType: config?.type,
            vizSubType: getVizSubType(config),
            eventType: `chart_hover`,
            eventAction: 'hover',
            eventLabel: interactionLabel || 'unknown',
            vizTitle: getVizTitle(config),
            specifics
          })
        }

        const runtimeSeries =
          config.tooltips.singleSeries && visualizationType === 'Line'
            ? [find(config.runtime.series, d => d.dataKey === singleSeriesValue)]
            : config.runtime.series

        runtimeSeries?.forEach(series => {
          if (series?.dynamicCategory) {
            const seriesKey = series.dataKey
            const resolvedScaleValue = resolvedScaleValues.find(v => v[series.dynamicCategory] === seriesKey)
            if (resolvedScaleValue) {
              const value = resolvedScaleValue[series.originalDataKey]
              const formattedValue = getFormattedValue(seriesKey, value, config, getAxisPosition)
              tooltipItems.push(
                createTooltipRow({
                  key: seriesKey,
                  value: formattedValue,
                  axisPosition: getAxisPosition(seriesKey),
                  kind: 'series',
                  seriesKey
                })
              )
            }
          }
        })
      } else {
        const dynamicSeries = config.series.find(s => s.dynamicCategory)

        // Show Only the Hovered Series in Tooltip
        const dataColumn = resolvedScaleValues[0]
        const [seriesKey, value] = findDataKeyByThreshold(y, dataColumn)
        if (seriesKey && value) {
          const xVal = dataColumn[config.xAxis.dataKey]
          const closestXScaleValue = getXValueFromCoordinate(x - Y_AXIS_SIZE)

          tooltipItems.push(
            createTooltipRow({
              key: config.xAxis.dataKey,
              value: closestXScaleValue || xVal,
              kind: 'heading'
            })
          )
          const formattedValue = getFormattedValue(seriesKey, value, config, getAxisPosition)
          tooltipItems.push(
            createTooltipRow({
              key: seriesKey,
              value: formattedValue,
              kind: 'series',
              seriesKey
            })
          )
        } else if (dynamicSeries) {
          Object.keys(dataColumn).forEach(key => {
            tooltipItems.push(
              createTooltipRow({
                key,
                value: dataColumn[key],
                kind: key === config.xAxis.dataKey ? 'heading' : 'extra'
              })
            )
          })
        }
      }
    }

    const dataXPosition = eventSvgCoords.x + 10
    const dataYPosition = eventSvgCoords.y

    // Helper to strip <a> tags and only show link text
    function stripLinkTags(str) {
      if (typeof str !== 'string') return str
      // Remove HTML <a> tags, keep inner text
      return str.replace(/<a [^>]*>(.*?)<\/a>/gi, '$1')
    }

    const tooltipRows = [
      ...tooltipItems.filter(item => item.kind === 'heading'),
      ...combineTooltipBodyRows(
        tooltipItems.filter(item => item.kind !== 'heading'),
        additionalTooltipItems
      )
    ]
    const orderedRows = orderTooltipRows(tooltipRows, config)
    // Keep the original formatting target when additional columns appear above the chart values.
    const inlineLabelRow = config.yAxis?.inlineLabel
      ? orderedRows.filter(
          item => item.tooltipPosition !== 'top' && (visualizationType === 'Pie' || item.value !== undefined)
        )[1]
      : undefined
    const cleanTooltipItems = orderedRows.map(item => ({
      ...item,
      value: stripLinkTags(item.value),
      ...(config.yAxis?.inlineLabel && { useInlineLabelAffixes: item === inlineLabelRow })
    }))
    const useMarkerColumn = tooltipHasMarkerColumn(cleanTooltipItems)

    const tooltipInformation = {
      tooltipLeft: dataXPosition,
      tooltipTop: dataYPosition,
      tooltipData: {
        data: cleanTooltipItems,
        dataXPosition,
        dataYPosition,
        useMarkerColumn
      }
    }
    showTooltip(tooltipInformation)
  }

  /**
   * Handles the mouse off event for the tooltip.
   * @function handleTooltipMouseOff
   * @returns {void} - The tooltip information is hidden
   */
  const handleTooltipMouseOff = () => {
    // Reset the analytics tracking when mouse leaves
    lastAnalyticsXValue.current = null

    if (config.visualizationType === 'Area Chart') {
      setTimeout(() => {
        hideTooltip()
      }, 3000)
    } else {
      hideTooltip()
    }
  }

  /**
   * Helper for getting data to the closest date/category hovered.
   * @function getXValueFromCoordinateDate
   * @returns {String} - the closest x value to the cursor position
   */
  const getXValueFromCoordinateDate = x => {
    if (config.xAxis.type === 'categorical' || config.visualizationType === 'Combo') {
      let eachBand = xScaleRef.current.step()
      let numerator = x
      const index = Math.floor(Number(numerator) / eachBand)
      return xScaleRef.current.domain()[index - 1] // fixes off by 1 error
    }

    if (isDateScale(config.xAxis) && config.visualizationType !== 'Combo') {
      const bisectDate = bisector(d => parseDate(d[config.xAxis.dataKey])).left
      const x0 = xScaleRef.current.invert(xScaleRef.current(x))
      const index = bisectDate(config.data, x0, 1)
      const val = parseDate(config.data[index - 1][config.xAxis.dataKey])
      return val
    }
  }

  /**
   * Helper for getting data to the closest date/category hovered.
   * @function getXValueFromCoordinate
   * @returns {String} - the closest x value to the cursor position
   */
  const getXValueFromCoordinate = x => {
    if (visualizationType === 'Pie') return
    if (orientation === 'horizontal') return

    // Check the type of x equal to point or if the type of xAxis is equal to continuous or date
    if (xScaleRef.current.type === 'point' || xAxis.type === 'continuous' || isDateScale(xAxis)) {
      // Find the closest x value by calculating the minimum distance
      let closestX = null
      let minDistance = Number.MAX_VALUE
      let offset = x

      const barThicknessOffset = config.xAxis.type === 'date' ? xScale.bandwidth() / 2 : 0
      data.forEach(d => {
        const xPosition = isDateScale(xAxis)
          ? xScaleRef.current(parseDate(d[xAxis.dataKey]))
          : xScaleRef.current(d[xAxis.dataKey])
        let bwOffset = config.barHeight
        const distance = Math.abs(Number(xPosition + barThicknessOffset - offset))

        if (distance <= minDistance) {
          minDistance = distance
          closestX = isDateScale(xAxis) ? d[xAxis.dataKey] : d[xAxis.dataKey]
        }
      })
      return closestX
    }

    // For band scales, find which band the mouse x-coordinate falls within
    if (config.xAxis.type === 'categorical' || visualizationType === 'Combo') {
      const domain = xScaleRef.current.domain()
      const bandwidth = xScaleRef.current.bandwidth()

      let closestValue = null
      let minDistance = Number.MAX_VALUE

      domain.forEach(value => {
        const bandStart = xScaleRef.current(value)
        const bandCenter = bandStart + bandwidth / 2
        const distance = Math.abs(x - bandCenter)

        if (distance < minDistance) {
          minDistance = distance
          closestValue = value
        }
      })

      return closestValue
    }
  }

  /**
   * Helper for converting data value to pixel coordinate (inverse of getXValueFromCoordinate)
   * @function getCoordinateFromXValue
   * @param {any} xAxisValue - X-axis data value (date, number, or category)
   * @returns {number} - pixel coordinate for the data value
   */
  const getCoordinateFromXValue = xAxisValue => {
    if (visualizationType === 'Pie') return 0
    if (orientation === 'horizontal') return 0

    // Convert data value to pixel coordinate using current xScale
    let pixelX = isDateScale(xAxis) ? xScaleRef.current(parseDate(xAxisValue)) : xScaleRef.current(xAxisValue)

    // For band scales (bar charts, categorical axes), add bandwidth offset to point to center of bar
    if (xScaleRef.current.bandwidth) {
      pixelX += xScaleRef.current.bandwidth() / 2
    }

    return pixelX
  }

  const findClosest = (dataArray: [any, number][], mouseXorY) => {
    let dataColumn: Object
    dataArray.find(([d, xOrY]) => {
      if (xOrY > mouseXorY) {
        return true
      }
      dataColumn = d
    })
    return dataColumn
  }

  const getYValueFromCoordinate = (y, xData) => {
    let closestYSeriesValue = null
    let minDistance = Number.MAX_VALUE
    let offset = y

    xData.forEach(d => {
      const yPosition = yScale(d[config.runtime.series[0].originalDataKey])
      const distance = Math.abs(Number(yPosition - offset))

      if (distance <= minDistance) {
        minDistance = distance
        closestYSeriesValue = d[config.runtime.series[0].dynamicCategory]
      }
    })
    return closestYSeriesValue
  }

  const getClosestYValueHorizontalChart = mouseY => {
    const barGroups = yScale.domain().map((group, index) => ({ group, index }))
    const barsWithHeights = getHorizontalBarHeights<{ group }>(config, barGroups)

    const barGroup = findClosest(
      barsWithHeights.map(d => [d, round(d.y)]),
      mouseY
    )

    const subGroupMouseY = mouseY - barGroup.y
    const columns = data.filter(d => d[config.xAxis.dataKey] === barGroup.group)

    if (config.series.length > 1 && !config.series.find(s => s.dynamicCategory)) {
      const seriesWithY = config.series.map((c, i) => [c, config.barHeight * i]) as [Object, number][]
      const hoveredSeries = findClosest(seriesWithY, subGroupMouseY)
      const exludeColumns = config.series.filter(s => s.dataKey !== hoveredSeries.dataKey).map(s => s.dataKey)
      const dataColumn = omit(columns[0], exludeColumns)
      return dataColumn
    } else {
      const columnsWithY = columns.map((c, i) => [c, config.barHeight * i]) as [Object, number][]
      const dataColumn = findClosest(columnsWithY, subGroupMouseY)
      return dataColumn
    }
  }

  const getClosestYValue = (yPosition, key = '') => {
    if (visualizationType === 'Pie') return
    let minDistance = Number.MAX_VALUE
    let closestYValue = null

    data.forEach((d, index) => {
      const yPositionOnPlot = visualizationType !== 'Forest Plot' ? yScale(d[config.xAxis.dataKey]) : yScale(index)

      const distance = Math.abs(yPositionOnPlot - yPosition)
      if (distance < minDistance) {
        minDistance = distance
        closestYValue = key ? d[key] : d[config.xAxis.dataKey]
      }
    })
    return closestYValue
  }

  /**
   * handleTooltipClick - used on dashboard filters
   *  with visx tooltips, the handler is overwritten and we have to get the closest
   *  x axis value.
   *
   * @param {*} e
   * @param {*} data
   */
  const handleTooltipClick = e => {
    try {
      // Get the closest x axis value from the pointer.
      // After getting the closest value, return the data entry with that x scale value.
      // Pass the config.visual uid (not uuid) along with that data entry to setSharedFilters
      if (config.visualizationType === 'Bump Chart') return
      const eventSvgCoords = localPoint(e)
      const { x } = eventSvgCoords
      if (!x) throw new Error('COVE: no x value in handleTooltipClick.')
      let closestXScaleValue = getXValueFromCoordinate(x)
      let datum = config.data?.filter(item => item[config.xAxis.dataKey] === closestXScaleValue)
      if (!closestXScaleValue) throw new Error('COVE: no closest x scale value in handleTooltipClick')
      if (isDateScale(xAxis) && closestXScaleValue) {
        closestXScaleValue = new Date(closestXScaleValue)
        closestXScaleValue = formatDate(closestXScaleValue)
        datum = config.data?.filter(item => formatDate(new Date(item[config.xAxis.dataKey])) === closestXScaleValue)
      }

      if (!datum[0]) {
        throw new Error(`COVE: no data found matching the closest xScale value: ${closestXScaleValue}`)
      }

      if (setSharedFilter && config?.uid && datum?.[0]) {
        setSharedFilter(config.uid, datum[0])
      }
    } catch (e) {
      // eslint-disable-next-line no-console
      console.error(e.message)
    }
  }

  /**
   * Provides an array of objects with the closest series data items
   */
  const getResolvedScaleValues = ([x, y]) => {
    if (orientation !== 'vertical') {
      if (config.visualizationType === 'Bar' && config.tooltips.singleSeries) {
        return [getClosestYValueHorizontalChart(y)]
      }
      return data.filter(d => d[xAxis.dataKey] === getClosestYValue(y))
    }
    const runtimeSeries = config.runtime.series.filter(
      series => visualizationType === 'Pie' || (series.tooltip === true && !series.dynamicCategory)
    )
    const includedSeries = runtimeSeries.map(item => item.dataKey)
    includedSeries.push(config.xAxis.dataKey)
    // get dynamic category series
    const dynamicDataCategories = uniq(
      config.runtime.series.flatMap(series => {
        if (series.dynamicCategory) {
          return [series.dynamicCategory, series.originalDataKey]
        }
      })
    )
    includedSeries.push(...dynamicDataCategories)

    if (config.visualizationType === 'Forecasting') {
      config.runtime.series
        .filter(s => s.type === 'Forecasting' && s.confidenceIntervals)
        .forEach(s => {
          s.confidenceIntervals.forEach(c => {
            if (c.showInTooltip) {
              includedSeries.push(c.high)
              includedSeries.push(c.low)
            }
          })
        })
    }

    const colNames = Object.values(config.columns).map(column => column.name)
    // @ Murad why are we adding them twice?
    includedSeries.push(...colNames, ...colNames)
    const closestXScaleValue = getXValueFromCoordinate(x - Y_AXIS_SIZE)

    let dataToSearch = (data || []).filter(d => d[xAxis.dataKey] === closestXScaleValue)

    if (config.tooltips.singleSeries && config.visualizationType !== 'Line') {
      const dynamicSeries = config.series.find(s => s.dynamicCategory)
      if (dynamicSeries) {
        const dataWithXScale = dataToSearch.map(
          d => [d, seriesScale(d[dynamicSeries.dynamicCategory])] as [Object, number]
        )
        const xOffset = x - Y_AXIS_SIZE - xScaleRef.current(closestXScaleValue)
        dataToSearch = [findClosest(dataWithXScale, xOffset)]
      }
    }

    return dataToSearch.map(d => pick(d, includedSeries))
  }

  /**
   * Retrieves an array of items to be included in a tooltip.
   *
   * @function getIncludedTooltipSeries
   * @returns {Array} Array of items to be included in the tooltip.
   */
  const getIncludedTooltipSeries = () => {
    const forcastingSeries = config.runtime.series.filter(series => series.type === 'Forecasting')
    const stageColumns = forcastingSeries.map(series => series.stageColumn)
    const ciItems = forcastingSeries.flatMap(series =>
      series.confidenceIntervals?.filter(ci => ci.showInTooltip).map(ci => [ci.low, ci.high])
    )
    const common = [runtime.xAxis.dataKey, ...runtime?.seriesKeys]
    switch (visualizationType) {
      case 'Line':
      case 'Area Chart':
      case 'Pie':
      case 'Horizon Chart':
        return common
      case 'Combo':
        return [...common, ...ciItems]
      case 'Forecasting':
        return [runtime.xAxis.dataKey, ...stageColumns, ...ciItems]

      case 'Bar':
        return orientation === 'vertical' ? common : [runtime.yAxis.dataKey, ...runtime?.seriesKeys]
      case 'Warming Stripes':
        return common
      default:
        throw new Error('No visualization type found in handleTooltipMouseOver')
    }
  }

  /**
   * Updates the tooltip style dynamically, primarily opacity and tooltip x/y positions
   * @param {*} tooltipData
   * @returns {Object} - tooltip styles
   */
  const tooltipStyles = tooltipData => {
    const { dataXPosition, dataYPosition } = tooltipData

    return {
      opacity: config.tooltips.opacity ? config.tooltips.opacity / 100 : 1,
      position: 'absolute',
      backgroundColor: 'white',
      borderRadius: '4px',
      transform: `translate(${dataXPosition}px, ${Number(dataYPosition)}px)`
    }
  }

  const renderForestPlotTooltipItem = (row: TooltipRow, activeLabel: string) => {
    if (row.key === config.xAxis.dataKey)
      return (
        <li className='tooltip-heading'>{`${capitalize(config.xAxis.dataKey ? `${config.xAxis.dataKey}: ` : '')} ${
          isDateScale(yAxis) ? formatDate(parseDate(row.key, false)) : row.value
        }`}</li>
      )

    return <li className='tooltip-body'>{`${activeLabel}: ${formatNumber(row.value, 'left')}`}</li>
  }

  const renderTooltipHeading = (row: TooltipRow) => {
    const { key, value } = row
    const formattedDate = config.tooltips.dateDisplayFormat
      ? formatTooltipsDate(parseDate(value, false))
      : formatDate(parseDate(value, false))

    if (visualizationType === 'Bar' && orientation === 'horizontal' && key === config.xAxis.dataKey)
      return (
        <li className='tooltip-heading'>{`${capitalize(
          config.runtime.yAxis.label ? `${config.runtime.yAxis.label}: ` : ''
        )} ${config.xAxis.type === 'date' ? formattedDate : value}`}</li>
      )
    if (visualizationType === 'Pie' && config.dataFormat.showPiePercent && value === 'Calculated Area') {
      return <li className='tooltip-heading'>{`${capitalize('Calculated Area')} `}</li>
    }
    if (key === config.xAxis.dataKey)
      return (
        <li className='tooltip-heading'>{`${capitalize(
          config.runtime.xAxis.label ? `${config.runtime.xAxis.label}: ` : ''
        )} ${isDateScale(xAxis) ? formattedDate : value}`}</li>
      )

    return null
  }

  const getSuppressionEntry = (row: TooltipRow) => {
    if (config.visualizationSubType === 'stacked' || !config.preliminaryData) return undefined

    return config.preliminaryData.find(
      pd =>
        pd.label &&
        pd.type === 'suppression' &&
        pd.displayTooltip &&
        row.value === pd.value &&
        (!pd.column || row.key === pd.column)
    )
  }

  const renderTooltipBody = ({ row, index, useMarkerColumn, activeLabel }: TooltipBodyProps) => {
    const { value, kind, markerColor, markerShape = 'circle' } = row
    const suppressionEntry = getSuppressionEntry(row)

    // Remove suppressed items entirely if not showing symbols
    if (suppressionEntry && !config.general.showSuppressedSymbol) {
      return null
    }

    const { label, displayGray } = suppressionEntry || {}

    let newValue = label || value
    const style = displayGray ? { color: '#8b8b8a' } : {}

    if (config.yAxis?.inlineLabel && (row.useInlineLabelAffixes ?? index === 1)) {
      newValue = `${config.dataFormat.prefix}${newValue}${config.dataFormat.suffix}`
    }
    const displayText = activeLabel ? `${activeLabel}: ${newValue}` : newValue
    const shouldRenderMarkerSlot = useMarkerColumn && kind !== 'heading'
    const markerSlot = renderTooltipMarker(shouldRenderMarkerSlot, markerColor, markerShape)
    const content = displayText !== undefined ? parse(String(displayText)) : displayText

    return (
      <li
        style={style}
        className={['tooltip-body', 'mb-1', shouldRenderMarkerSlot ? 'tooltip-body--marker-layout' : '']
          .filter(Boolean)
          .join(' ')}
      >
        {markerSlot}
        {shouldRenderMarkerSlot ? <span className='tooltip-body-content'>{content}</span> : content}
      </li>
    )
  }

  const TooltipListItem = ({ row, index, useMarkerColumn = false }: TooltipListItemProps) => {
    const activeLabel = row.kind === 'series' ? getSeriesValueLabel(row.key, config) : row.key

    if (visualizationType === 'Forest Plot') {
      return renderForestPlotTooltipItem(row, activeLabel)
    }

    const heading = renderTooltipHeading(row)
    if (heading) return heading

    return renderTooltipBody({ row, index, useMarkerColumn, activeLabel })
  }

  return {
    getIncludedTooltipSeries,
    getXValueFromCoordinate,
    getXValueFromCoordinateDate,
    getCoordinateFromXValue,
    handleTooltipClick,
    handleTooltipMouseOff,
    handleTooltipMouseOver,
    TooltipListItem,
    tooltipStyles
  }
}
