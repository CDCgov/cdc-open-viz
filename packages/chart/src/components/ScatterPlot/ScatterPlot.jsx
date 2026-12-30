import React, { useContext, useState } from 'react'
import ConfigContext from '../../ConfigContext'
import { Group } from '@visx/group'
import { formatNumber as formatColNumber } from '@cdc/core/helpers/cove/number'
import { publishAnalyticsEvent } from '@cdc/core/helpers/metrics/helpers'
import { getVizTitle, getVizSubType } from '@cdc/core/helpers/metrics/utils'
import { buildSeriesTooltipListHtml } from '../../helpers/tooltipHelpers'
import { getSeriesValueLabel } from '@cdc/core/helpers/getSeriesName'
import {
  findColumnConfigByName,
  getAdditionalColumnFormattingParams,
  getSeriesColumnFormattingParams,
  getSeriesOwnedColumnNames
} from '../../helpers/seriesColumnSettings'

const ScatterPlot = ({ xScale, yScale, yAxisWidth, getXAxisData }) => {
  const {
    transformedData: data,
    config,
    tableData,
    formatNumber,
    seriesHighlight,
    colorScale,
    interactionLabel
  } = useContext(ConfigContext)

  // TODO: copied from line chart should probably be a constant somewhere.
  const circleRadii = 4.5

  // Track current hover for analytics
  const [currentHover, setCurrentHover] = useState({ dataIndex: null, seriesKey: null })
  // tooltips for additional columns
  const seriesOwnedColumnNames = getSeriesOwnedColumnNames([
    ...(config.series || []),
    ...(config.runtime?.series || [])
  ])
  const additionalColumns = Object.entries(config.columns)
    .filter(([columnKey, value]) => {
      const columnName = value.name || columnKey
      if (!value.tooltips || !columnName) return false
      if (columnName === config.xAxis.dataKey) return false
      return !seriesOwnedColumnNames.includes(columnName)
    })
    .map(([columnKey, value]) => {
      const columnName = value.name || columnKey
      return [value.label || columnName, columnName, getAdditionalColumnFormattingParams(value), value.tooltipPosition]
    })
  const handleTooltip = (item, s, dataIndex) => `<div>
    ${buildSeriesTooltipListHtml({
      config,
      colorScale,
      heading: `${config.runtime?.xAxis?.label || config.xAxis.label}: ${formatNumber(
        item[config.xAxis.dataKey],
        'bottom'
      )}`,
      seriesKey: s,
      seriesText: `${getSeriesValueLabel(s, config)}: ${formatColNumber(
        item[s],
        'left',
        false,
        config,
        getSeriesColumnFormattingParams(findColumnConfigByName(config.columns || {}, s)?.columnConfig)
      )}`,
      extraRows: additionalColumns
        .map(([label, name, options, tooltipPosition]) => ({
          text: `${label} : ${formatColNumber(tableData[dataIndex][name], 'left', false, config, options)}`,
          tooltipPosition
        }))
        .filter(Boolean)
    })}
</div>`

  return (
    <Group className='scatter-plot' left={yAxisWidth}>
      {data.map((item, dataIndex) => {
        // prettier-ignore
        return config.runtime.seriesKeys.map((s, index) => {
          const transparentArea = config.legend.behavior === 'highlight' && seriesHighlight.length > 0 && seriesHighlight.indexOf(s) === -1
          const displayArea = config.legend.behavior === 'highlight' || seriesHighlight.length === 0 || seriesHighlight.indexOf(s) !== -1
          const seriesColor = colorScale(config.runtime.seriesLabels?.[s] || s)

          let pointStyles = {
            filter: 'unset',
            opacity: 1,
            stroke: displayArea ? 'black' : ''
          }
          if (item[s] === '') {
            return <> </>
          }



          return (
            <circle
              key={`${dataIndex}-${index}`}
              r={circleRadii}
              cx={xScale(getXAxisData(item))}
              cy={yScale(item[s])}
              fill={displayArea ? seriesColor : 'transparent'}
              fillOpacity={transparentArea ? 0.25 : 1}
              style={pointStyles}
              data-tooltip-html={handleTooltip(item, s, dataIndex)}
              data-tooltip-id={`cdc-open-viz-tooltip-${config.runtime.uniqueId}`}
              tabIndex={-1}
              onMouseEnter={() => {
                // Track hover analytics event if this is a new hover
                if ((currentHover.dataIndex !== dataIndex || currentHover.seriesKey !== s)) {
                  const seriesName = config.runtime.seriesLabels?.[s] || s
                  const safeSeriesName = String(seriesName).replace(/[^a-zA-Z0-9]/g, '_')
                  const xAxisValue = item[config.xAxis.dataKey]
                  const yAxisValue = item[s]

                  publishAnalyticsEvent({
                    vizType: config?.type,
                    vizSubType: getVizSubType(config),
                    eventType: `chart_hover`,
                    eventAction: 'hover',
                    eventLabel: interactionLabel || 'unknown',
                    vizTitle: getVizTitle(config),
                    series: seriesName,
                    specifics: `series: ${String(safeSeriesName).toLowerCase()}, ${config.xAxis.dataKey}: ${xAxisValue}, ${s}: ${yAxisValue}`
                  })
                  setCurrentHover({ dataIndex, seriesKey: s })
                }
              }}
            />
          )
        })
      })}
    </Group>
  )
}
export default ScatterPlot
