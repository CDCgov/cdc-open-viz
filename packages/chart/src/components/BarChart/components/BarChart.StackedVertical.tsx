import React, { useContext } from 'react'
import ConfigContext from '../../../ConfigContext'
import { BarStack } from '@visx/shape'
import { Group } from '@visx/group'
import { PatternLines, PatternCircles, PatternWaves } from '@visx/pattern'
import BarChartContext from './context'
import { addMinimumBarHeights } from '../helpers'

import createBarElement from '@cdc/core/components/createBarElement'
import { getSeriesValueLabel } from '@cdc/core/helpers/getSeriesName'
import { getPatternUrl as getPatternUrlForBar } from '../helpers/getPatternUrl'
import { getChartPatternId } from '../../../helpers/getChartPatternId'
import { buildSeriesTooltipListHtml } from '../../../helpers/tooltipHelpers'

export const getStackedVerticalBarThickness = ({
  isDateAxisType,
  dateScaleWidth,
  xMax,
  barCount,
  barThickness
}: {
  isDateAxisType: boolean
  dateScaleWidth: number
  xMax: number
  barCount: number
  barThickness: number
}) => (isDateAxisType ? dateScaleWidth : barThickness * (xMax / barCount))

export const getStackedVerticalBarX = ({
  isDateAxisType,
  isDateTimeScaleAxisType,
  scalePosition,
  scaleBandwidth,
  barThickness
}: {
  isDateAxisType: boolean
  isDateTimeScaleAxisType: boolean
  scalePosition: number
  scaleBandwidth: number
  barThickness: number
}) => {
  if (isDateTimeScaleAxisType) return scalePosition - barThickness / 2
  if (isDateAxisType) return scalePosition

  return scalePosition + (scaleBandwidth - barThickness) / 2
}

const BarChartStackedVertical = () => {
  const { xScale, yScale, seriesScale, xMax, yMax, barChart } = useContext(BarChartContext)
  const {
    isHorizontal,
    barBorderWidth,
    hoveredBar,
    getAdditionalColumn,
    formatTooltipValue,
    onMouseLeaveBar,
    onMouseOverBar,
    barStackedSeriesKeys
  } = barChart
  const { transformedData, colorScale, seriesHighlight, config, formatNumber, formatDate, parseDate, setSharedFilter } =
    useContext(ConfigContext)

  const { orientation } = config

  let data = transformedData

  const isDateAxisType = config.runtime.xAxis.type === 'date-time' || config.runtime.xAxis.type === 'date'
  const isDateTimeScaleAxisType = config.runtime.xAxis.type === 'date-time'

  // Pattern helper function
  const renderPatternDefs = () => {
    if (!config.legend.patterns || Object.keys(config.legend.patterns).length === 0) {
      return null
    }

    return (
      <defs>
        {Object.entries(config.legend.patterns).map(([key, pattern]) => {
          const patternId = getChartPatternId(key)
          const size = pattern.patternSize || 10

          switch (pattern.shape) {
            case 'circles':
              return (
                <PatternCircles
                  key={patternId}
                  id={patternId}
                  height={size}
                  width={size}
                  fill={pattern.color}
                  radius={1.25}
                />
              )
            case 'lines':
              return (
                <PatternLines
                  key={patternId}
                  id={patternId}
                  height={size}
                  width={size}
                  stroke={pattern.color}
                  strokeWidth={0.75}
                  orientation={['horizontal']}
                />
              )
            case 'diagonalLines':
              return (
                <PatternLines
                  key={patternId}
                  id={patternId}
                  height={size}
                  width={size}
                  stroke={pattern.color}
                  strokeWidth={0.75}
                  orientation={['diagonalRightToLeft']}
                />
              )
            case 'waves':
              return (
                <PatternWaves
                  key={patternId}
                  id={patternId}
                  height={size}
                  width={size}
                  fill='transparent'
                  stroke={pattern.color}
                  strokeWidth={0.75}
                />
              )
            default:
              return null
          }
        })}
      </defs>
    )
  }

  return (
    config.visualizationSubType === 'stacked' &&
    !isHorizontal && (
      <>
        {renderPatternDefs()}
        <BarStack
          data={data}
          keys={barStackedSeriesKeys}
          x={d => d[config.runtime.xAxis.dataKey]}
          xScale={xScale}
          yScale={yScale}
          color={colorScale}
        >
          {barStacks => {
            return addMinimumBarHeights(barStacks)
              .reverse()
              .map(barStack => {
                return barStack.bars.map(bar => {
                  let transparentBar =
                    config.legend.behavior === 'highlight' &&
                    seriesHighlight.length > 0 &&
                    seriesHighlight.indexOf(bar.key) === -1
                  let displayBar =
                    config.legend.behavior === 'highlight' ||
                    seriesHighlight.length === 0 ||
                    seriesHighlight.indexOf(bar.key) !== -1
                  const barThickness = getStackedVerticalBarThickness({
                    isDateAxisType,
                    dateScaleWidth: seriesScale.range()[1] - seriesScale.range()[0],
                    xMax,
                    barCount: barStack.bars.length,
                    barThickness: config.barThickness
                  })
                  // tooltips
                  const rawXValue = bar.bar.data[config.runtime.xAxis.dataKey]
                  const xAxisValue = isDateAxisType ? formatDate(parseDate(rawXValue)) : rawXValue
                  const yAxisValue = formatNumber(bar.bar ? bar.bar.data[bar.key] : 0, 'left')
                  if (!yAxisValue) return
                  const tooltipValue = formatTooltipValue(bar.key, rawXValue, yAxisValue, bar.index)
                  const barX = getStackedVerticalBarX({
                    isDateAxisType,
                    isDateTimeScaleAxisType,
                    scalePosition: xScale(isDateAxisType ? parseDate(rawXValue) : rawXValue),
                    scaleBandwidth: isDateTimeScaleAxisType ? 0 : xScale.bandwidth(),
                    barThickness
                  })
                  const xAxisTooltip = config.runtime.xAxis.label
                    ? `${config.runtime.xAxis.label}: ${xAxisValue}`
                    : xAxisValue
                  const additionalColTooltip = getAdditionalColumn(bar.key, hoveredBar)
                  const tooltipBody = `${getSeriesValueLabel(bar.key, config)}: ${tooltipValue}`
                  const tooltip = buildSeriesTooltipListHtml({
                    config,
                    colorScale,
                    heading: xAxisTooltip,
                    seriesKey: bar.key,
                    seriesText: tooltipBody,
                    extraRows: additionalColTooltip ? [additionalColTooltip] : []
                  })

                  // Check if this bar should use a pattern
                  const patternUrl = getPatternUrlForBar({
                    patterns: config.legend?.patterns,
                    datum: bar.bar.data,
                    seriesKey: bar.key,
                    seriesValue: bar.bar.data[bar.key],
                    seriesLabels: config.runtime?.seriesLabels,
                    seriesKeys: config.series?.map(series => series.dataKey),
                    allowNonSeriesFieldMatch: true
                  })

                  return (
                    <Group key={`${barStack.index}--${bar.index}--${orientation}`}>
                      <Group
                        key={`bar-stack-${barStack.index}-${bar.index}`}
                        id={`barStack${barStack.index}-${bar.index}`}
                        className='stack vertical'
                      >
                        {/* Base colored bar */}
                        {createBarElement({
                          config: config,
                          seriesHighlight,
                          index: barStack.index,
                          background: colorScale(config.runtime.seriesLabels[bar.key]),
                          borderColor: '#333',
                          borderStyle: 'solid',
                          borderWidth: `${config.barHasBorder === 'true' ? barBorderWidth : 0}px`,
                          width: barThickness,
                          height: bar.height,
                          x: barX,
                          y: bar.y,
                          onMouseOver: e => onMouseOverBar(xAxisValue, bar.key, e, data, bar.bar.data[bar.key]),
                          onMouseLeave: onMouseLeaveBar,
                          tooltipHtml: tooltip,
                          tooltipId: `cdc-open-viz-tooltip-${config.runtime.uniqueId}`,
                          onClick: e => {
                            e.preventDefault()
                            if (setSharedFilter) {
                              bar[config.xAxis.dataKey] = xAxisValue
                              setSharedFilter(config.uid, bar)
                            }
                          },
                          styleOverrides: {
                            animationDelay: `${barStack.index * 0.5}s`,
                            transformOrigin: `${barThickness / 2}px ${bar.y + bar.height}px`,
                            opacity: transparentBar ? 0.2 : 1,
                            display: displayBar ? 'block' : 'none'
                          }
                        })}

                        {/* Pattern overlay if pattern exists */}
                        {patternUrl &&
                          createBarElement({
                            config: config,
                            seriesHighlight,
                            index: barStack.index,
                            background: patternUrl, // Use pattern as background
                            borderColor: 'transparent',
                            borderStyle: 'none',
                            borderWidth: '0px',
                            width: barThickness,
                            height: bar.height,
                            x: barX,
                            y: bar.y,
                            onMouseOver: () => {}, // No interaction
                            onMouseLeave: () => {}, // No interaction
                            tooltipHtml: '',
                            tooltipId: '',
                            onClick: () => {}, // No interaction
                            styleOverrides: {
                              animationDelay: `${barStack.index * 0.5}s`,
                              transformOrigin: `${barThickness / 2}px ${bar.y + bar.height}px`,
                              opacity: transparentBar ? 0.2 : 1,
                              display: displayBar ? 'block' : 'none',
                              pointerEvents: 'none' // Let clicks pass through to base bar
                            }
                          })}
                      </Group>
                    </Group>
                  )
                })
              })
          }}
        </BarStack>
      </>
    )
  )
}

export default BarChartStackedVertical
