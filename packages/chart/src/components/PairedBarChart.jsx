import React, { useContext } from 'react'
import { Group } from '@visx/group'
import { Bar } from '@visx/shape'
import { Text } from '@visx/text'

import ConfigContext from '../ConfigContext'
import { getContrastColor } from '@cdc/core/helpers/cove/accessibility'
import { APP_FONT_COLOR } from '@cdc/core/helpers/constants'
import { getTextWidth } from '@cdc/core/helpers/getTextWidth'
import { getSeriesValueLabel } from '@cdc/core/helpers/getSeriesName'
import { isMobileFontViewport } from '@cdc/core/helpers/viewports'

const PairedBarChart = ({ width, height, originalWidth, yAxisWidth, g1xScale, g2xScale }) => {
  const {
    config,
    colorScale,
    transformedData: data,
    formatNumber,
    seriesHighlight,
    vizViewport
  } = useContext(ConfigContext)

  if (!config || config?.series?.length < 2) return

  const labelFontSize = isMobileFontViewport(vizViewport) ? 13 : 16
  const borderWidth = config.barHasBorder === 'true' ? 1 : 0
  const center = g1xScale(0)

  const groupOne = {
    dataKey: config.series[0].dataKey,
    dataKeyLabel: getSeriesValueLabel(config.series[0].dataKey, config),
    color: colorScale(config.runtime.seriesLabels[config.series[0].dataKey]),
    labelColor: ''
  }

  const groupTwo = {
    dataKey: config.series[1].dataKey,
    dataKeyLabel: getSeriesValueLabel(config.series[1].dataKey, config),
    color: colorScale(config.runtime.seriesLabels[config.series[1].dataKey]),
    labelColor: ''
  }

  // Set label color
  groupOne.labelColor = groupOne.color ? getContrastColor(APP_FONT_COLOR, groupOne.color) : APP_FONT_COLOR
  groupTwo.labelColor = groupTwo.color ? getContrastColor(APP_FONT_COLOR, groupTwo.color) : APP_FONT_COLOR

  const dataTipOne = d => {
    return `<p>
				${config.xAxis.dataKey}: ${d[config.xAxis.dataKey]}<br/>
				${groupOne.dataKeyLabel}: ${formatNumber(d[groupOne.dataKey], 'left')}
			</p>`
  }

  const dataTipTwo = d => {
    return `<p>
				${config.xAxis.dataKey}: ${d[config.xAxis.dataKey]}<br/>
				${groupTwo.dataKeyLabel}: ${formatNumber(d[groupTwo.dataKey], 'left')}
			</p>`
  }

  return (
    width > 0 && (
      <>
        <style>
          {`
				#cdc-visualization__paired-bar-chart,
				 #cdc-visualization__paired-bar-chart > .visx-group {
					transform-origin: center
				}
				`}
        </style>
        <svg
          id='cdc-visualization__paired-bar-chart'
          width={originalWidth}
          height={height}
          viewBox={`0 0 ${width + yAxisWidth} ${height}`}
          role='img'
          tabIndex={0}
        >
          <title>{`Paired bar chart graphic with the title ${config.title ? config.title : 'No Title Found'}`}</title>
          <Group top={0} left={yAxisWidth}>
            {data
              .filter(item => config.series[0].dataKey === groupOne.dataKey)
              .map((d, index) => {
                let transparentBar =
                  config.legend.behavior === 'highlight' &&
                  seriesHighlight.length > 0 &&
                  seriesHighlight.indexOf(config.series[0].dataKey) === -1
                let displayBar =
                  config.legend.behavior === 'highlight' ||
                  seriesHighlight.length === 0 ||
                  seriesHighlight.indexOf(config.series[0].dataKey) !== -1
                const barX = g1xScale(d[groupOne.dataKey])
                const barWidth = center - barX
                let barHeight = Number(config.barHeight) ? Number(config.barHeight) : 25
                // update bar Y to give dynamic Y when user applyes BarSpace
                let y = 0
                y = index !== 0 ? (Number(config.barSpace) + barHeight + borderWidth) * index : y
                const totalheight = (Number(config.barSpace) + barHeight + borderWidth) * data.length
                config.heights.horizontal = totalheight
                // check if text fits inside of the  bar including suffix/prefix,comma,fontSize ..etc
                const textWidth = getTextWidth(
                  formatNumber(d[groupOne.dataKey], 'left'),
                  `normal ${labelFontSize}px sans-serif`
                )
                const textFits = textWidth < barWidth - 5 // minus padding dx(5)

                return (
                  <React.Fragment key={`fragment-group1-${groupOne.dataKey}-${index}`}>
                    <Group key={`group-${groupOne.dataKey}-${d[config.xAxis.dataKey]}`} className='horizontal'>
                      <Bar
                        id={`bar-${groupOne.dataKey}-${d[config.dataDescription?.xKey]}`}
                        className='bar group-1'
                        key={`bar-${groupOne.dataKey}-${d[config.dataDescription?.xKey]}`}
                        x={barX}
                        y={y}
                        width={barWidth}
                        height={barHeight}
                        fill={groupOne.color}
                        onMouseEnter={() => {}}
                        data-tooltip-html={dataTipOne(d)}
                        data-tooltip-id={`cdc-open-viz-tooltip-${config.runtime.uniqueId}`}
                        stroke='#333'
                        strokeWidth={borderWidth}
                        opacity={transparentBar ? 0.5 : 1}
                        display={displayBar ? 'block' : 'none'}
                        tabIndex={-1}
                      />
                      {config.yAxis.displayNumbersOnBar && displayBar && (
                        <Text
                          textAnchor={textFits ? 'start' : 'end'}
                          dx={textFits ? 5 : -5}
                          verticalAnchor='middle'
                          x={barX}
                          y={y + config.barHeight / 2}
                          fill={textFits ? groupOne.labelColor : '#000'}
                          fontSize={labelFontSize}
                        >
                          {formatNumber(d[groupOne.dataKey], 'left')}
                        </Text>
                      )}
                    </Group>
                  </React.Fragment>
                )
              })}
            {data
              .filter(item => config.series[1].dataKey === groupTwo.dataKey)
              .map((d, index) => {
                const barEnd = g2xScale(d[groupTwo.dataKey])
                const barWidth = barEnd - center
                let transparentBar =
                  config.legend.behavior === 'highlight' &&
                  seriesHighlight.length > 0 &&
                  seriesHighlight.indexOf(config.series[1].dataKey) === -1
                let displayBar =
                  config.legend.behavior === 'highlight' ||
                  seriesHighlight.length === 0 ||
                  seriesHighlight.indexOf(config.series[1].dataKey) !== -1
                let barHeight = config.barHeight ? Number(config.barHeight) : 25
                // update bar Y to give dynamic Y when user applyes BarSpace
                let y = 0
                y = index !== 0 ? (Number(config.barSpace) + barHeight + borderWidth) * index : y
                const totalheight = (Number(config.barSpace) + barHeight + borderWidth) * data.length
                config.heights.horizontal = totalheight
                // check if text fits inside of the  bar including suffix/prefix,comma,fontSize ..etc
                const textWidth = getTextWidth(
                  formatNumber(d[groupTwo.dataKey], 'left'),
                  `normal ${labelFontSize}px sans-serif`
                )
                const isTextFits = textWidth < barWidth - 5 // minus padding dx(5)

                return (
                  <React.Fragment key={`fragment-group2-${groupTwo.dataKey}-${index}`}>
                    <style>
                      {`
                      .bar-${groupTwo.dataKey}-${d[config.xAxis.dataKey]} {
                          transform-origin: ${center}px ${y}px
                      }
							      `}
                    </style>
                    <Group key={`group-${groupTwo.dataKey}-${d[config.dataDescription?.xKey]}`} className='horizontal'>
                      <Bar
                        id={`bar-${groupTwo.dataKey}-${d[config.dataDescription?.xKey]}`}
                        className='bar group-2'
                        key={`bar-${groupTwo.dataKey}-${d[config.dataDescription?.xKey]}`}
                        x={center}
                        y={y}
                        width={barWidth}
                        height={barHeight}
                        fill={groupTwo.color}
                        onMouseEnter={() => {}}
                        data-tooltip-html={dataTipTwo(d)}
                        data-tooltip-id={`cdc-open-viz-tooltip-${config.runtime.uniqueId}`}
                        strokeWidth={borderWidth}
                        stroke='#333'
                        opacity={transparentBar ? 0.5 : 1}
                        display={displayBar ? 'block' : 'none'}
                        tabIndex={-1}
                      />
                      {config.yAxis.displayNumbersOnBar && displayBar && (
                        <Text
                          textAnchor={isTextFits ? 'end' : 'start'}
                          dx={isTextFits ? -5 : 5}
                          verticalAnchor='middle'
                          x={barEnd}
                          y={y + config.barHeight / 2}
                          fill={isTextFits ? groupTwo.labelColor : '#000'}
                          fontSize={labelFontSize}
                        >
                          {formatNumber(d[groupTwo.dataKey], 'left')}
                        </Text>
                      )}
                    </Group>
                  </React.Fragment>
                )
              })}
          </Group>
        </svg>
      </>
    )
  )
}

export default PairedBarChart
