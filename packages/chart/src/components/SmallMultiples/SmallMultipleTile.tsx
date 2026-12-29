import parse from 'html-react-parser'
import escape from 'lodash/escape'
import React, { useContext, useRef, useEffect, useState } from 'react'
import LinearChart from '../LinearChart'
import { ParentSize } from '@visx/responsive'
import ConfigContext from '../../ConfigContext'
import { ColorScale } from '../../types/ChartContext'
import cloneConfig from '@cdc/core/helpers/cloneConfig'
import { getTileDisplayTitle, getTileTitleTemplate, processTileTitle } from '../../helpers/smallMultiplesHelpers'
import getViewport from '@cdc/core/helpers/getViewport'
import { ChartConfig } from '../../types/ChartConfig'
import { getAxisLabelFontSize } from '../../helpers/axisLabelFontSize'

interface SmallMultipleTileProps {
  mode: 'by-series' | 'by-column'
  config: ChartConfig
  data: object[]
  tileKey: string
  seriesKey?: string
  tileValue?: string | number
  tileColumn?: string
  customColorScale?: ColorScale
  svgRef?: React.RefObject<SVGAElement>
  parentWidth?: number
  parentHeight?: number
  globalYAxisMax?: number
  globalYAxisMin?: number
  globalYAxisTickValues?: number[]
  isFirstInRow?: boolean
  onHeightChange?: (tileKey: string, height: number) => void
  onChartRef?: (ref: any) => void
  onHeaderRef?: (ref: HTMLDivElement | null) => void
  onChartHover?: (xAxisValue: any, yCoordinate: number) => void
}

const SmallMultipleTile: React.FC<SmallMultipleTileProps> = ({
  mode,
  config,
  data,
  tileKey,
  seriesKey,
  tileValue,
  tileColumn,
  customColorScale,
  svgRef,
  parentWidth,
  globalYAxisMax,
  globalYAxisMin,
  globalYAxisTickValues,
  isFirstInRow,
  onHeightChange,
  onChartRef,
  onHeaderRef,
  onChartHover
}) => {
  let tileConfig = cloneConfig(config)
  let tileData = data

  if (mode === 'by-series') {
    // BY-SERIES: One series per tile, all data
    const singleSeries = tileConfig.series.find(s => s.dataKey === seriesKey)
    tileConfig = {
      ...tileConfig,
      series: [singleSeries], // Single series
      runtime: {
        ...tileConfig.runtime,
        series: tileConfig.runtime.series.filter(s => s.dataKey === seriesKey),
        seriesKeys: [seriesKey],
        seriesLabels: { [seriesKey]: tileConfig.runtime.seriesLabels?.[seriesKey] || seriesKey },
        seriesLabelsAll: [tileConfig.runtime.seriesLabels?.[seriesKey] || seriesKey],
        // Filter area chart specific series keys for proper rendering
        ...(tileConfig.runtime.areaSeriesKeys && {
          areaSeriesKeys: tileConfig.runtime.areaSeriesKeys.filter(s => s.dataKey === seriesKey)
        }),
        // Filter line chart specific series keys for proper rendering
        ...(tileConfig.runtime.lineSeriesKeys && {
          lineSeriesKeys: tileConfig.runtime.lineSeriesKeys.filter(key => key === seriesKey)
        })
      },
      showTitle: false, // Individual tiles don't need the main title
      smallMultiples: undefined // Remove smallMultiples to prevent infinite loop
    }
    tileData = data // All data, but only one series will render
  } else if (mode === 'by-column') {
    // BY-COLUMN: All series, filtered data by tile column value
    tileConfig = {
      ...tileConfig,
      showTitle: false, // Individual tiles don't need the main title
      smallMultiples: undefined // Remove smallMultiples to prevent infinite loop
    }
    tileData = data.filter(row => row[tileColumn] === tileValue) // Filtered data
  }

  // Apply global Y-axis values for consistent scaling if provided
  if (globalYAxisMax !== undefined) {
    tileConfig = {
      ...tileConfig,
      yAxis: {
        ...tileConfig.yAxis,
        max: globalYAxisMax,
        min: globalYAxisMin
      },
      // Also update runtime properties since LinearChart checks runtime.yAxis.max
      runtime: {
        ...tileConfig.runtime,
        yAxis: {
          ...tileConfig.runtime?.yAxis,
          max: globalYAxisMax,
          min: globalYAxisMin
        }
      }
    }
  }

  const titlePlacementIsTop = tileConfig.yAxis?.titlePlacement === 'top'

  // Small multiples-specific modifications
  tileConfig = {
    ...tileConfig,
    hideXAxisLabel: !isFirstInRow,
    hideYAxisLabel: config.hideYAxisLabel || (!isFirstInRow && !titlePlacementIsTop),
    legend: {
      ...tileConfig.legend,
      tooltipLegendVisible: !config.legend?.hide,
      hide: true // Hide legends for all small multiple tiles
    },
    xAxis: {
      ...tileConfig.xAxis,
      brushActive: false // Hide brush slider for all small multiple tiles
    },
    showAreaUnderLine: config.smallMultiples?.showAreaUnderLine || false
  }

  const displayTitle = getTileDisplayTitle(mode, seriesKey, tileValue, tileKey, config)
  const titleTemplate = getTileTitleTemplate(config)
  const showTopYAxisTitle =
    titlePlacementIsTop && isFirstInRow && !config.hideYAxisLabel && Boolean(tileConfig.runtime?.yAxis?.label)

  // Get the original context values to merge with our filtered config
  const originalContextValues = useContext(ConfigContext)

  // Create a tile-specific parentRef for this tile's chart
  const tileParentRef = useRef<HTMLDivElement>(null)

  // Create a ref for the entire tile (including header) for height measurement
  const fullTileRef = useRef<HTMLDivElement>(null)
  const [tileChartWidth, setTileChartWidth] = useState(0)

  // Create a ref for the LinearChart instance for tooltip coordination
  const linearChartRef = useRef<any>(null)

  // Create new context values with our filtered config
  const tileContextValues = {
    ...originalContextValues,
    config: tileConfig,
    transformedData: tileData,
    tableData: tileData, // Override with tile-specific filtered data (important for tooltip data lookup)
    parentRef: tileParentRef, // Override with tile-specific parentRef
    updateConfig: () => {}, // Prevent tile hooks from modifying global config
    yAxisTickValues: globalYAxisTickValues,
    ...(customColorScale && { colorScale: customColorScale }) // Override colorScale if provided
  }

  // Use ResizeObserver to capture actual full tile height changes (including header)
  useEffect(() => {
    if (!fullTileRef.current || !onHeightChange) return

    const resizeObserver = new ResizeObserver(entries => {
      entries.forEach(entry => {
        const { height } = entry.contentRect
        onHeightChange(tileKey, height)
      })
    })

    resizeObserver.observe(fullTileRef.current)
    return () => resizeObserver.disconnect()
  }, [tileKey, onHeightChange])

  useEffect(() => {
    if (!tileParentRef.current) return

    const resizeObserver = new ResizeObserver(entries => {
      entries.forEach(entry => {
        setTileChartWidth(entry.contentRect.width)
      })
    })

    resizeObserver.observe(tileParentRef.current)
    return () => resizeObserver.disconnect()
  }, [])

  const tileVizViewport = tileChartWidth > 0 ? getViewport(tileChartWidth) : originalContextValues.vizViewport || 'lg'
  const topYAxisTitleFontSize = getAxisLabelFontSize(tileVizViewport)

  // Pass chart ref to parent SmallMultiples component for tooltip coordination
  useEffect(() => {
    if (onChartRef && linearChartRef.current) {
      onChartRef(linearChartRef.current)
    }
  }, [onChartRef])

  return (
    <div ref={fullTileRef} className='small-multiple-tile'>
      <div ref={onHeaderRef} className={`tile-header${showTopYAxisTitle ? ' tile-header--with-top-y-axis-title' : ''}`}>
        {titleTemplate.trim() && (
          <div className='tile-title cove-prose'>
            {parse(titleTemplate, {
              replace: node => {
                if (node.type === 'text' && node.data.includes('{{')) {
                  const content = processTileTitle(config, displayTitle, tileData, escape(node.data))
                  // Reparse to render registry SVGs. The processor escapes data values.
                  return <>{parse(content)}</>
                }
                if (node.type !== 'tag') return
                // Fill textual attributes after parsing so labels cannot change HTML structure.
                for (const [name, value] of Object.entries(node.attribs)) {
                  if (value.includes('{{') && /^(title|alt|aria-label|aria-description|data-.+)$/.test(name)) {
                    node.attribs[name] = processTileTitle(config, displayTitle, tileData, value, 'attribute')
                  }
                }
              }
            })}
          </div>
        )}
        {showTopYAxisTitle && (
          <div className='y-axis-top-title' style={{ fontSize: `${topYAxisTitleFontSize}px` }}>
            {tileConfig.runtime.yAxis.label}
          </div>
        )}
      </div>
      <div ref={tileParentRef} className='tile-chart'>
        <ParentSize
          key={`${mode}-${seriesKey || tileValue}-${config.smallMultiples?.tilesPerRowDesktop}-${
            config.smallMultiples?.tilesPerRowMobile
          }-${parentWidth}`}
        >
          {parent => (
            <ConfigContext.Provider
              value={{
                ...tileContextValues,
                dimensions: [parent.width, parent.height], // Override with tile-specific dimensions
                vizViewport: getViewport(parent.width), // Override with tile-specific viewport
                handleSmallMultipleHover: onChartHover
              }}
            >
              <LinearChart ref={linearChartRef} parentWidth={parent.width} parentHeight={parent.height} />
            </ConfigContext.Provider>
          )}
        </ParentSize>
      </div>
    </div>
  )
}

export default SmallMultipleTile
