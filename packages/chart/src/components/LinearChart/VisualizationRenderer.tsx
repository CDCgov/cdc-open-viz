import React, { useContext } from 'react'
import ConfigContext from '../../ConfigContext'
import { VISUALIZATION_TYPES, LINE_CHART_EXCLUDED_TYPES } from './linearChart.constants'

// Visualization components
import { AreaChartStacked } from '../AreaChart'
import BarChart from '../BarChart'
import BoxPlotVertical from '../BoxPlot/BoxPlot.Vertical'
import BoxPlotHorizontal from '../BoxPlot/BoxPlot.Horizontal'
import DeviationBar from '../DeviationBar'
import Forecasting from '../Forecasting'
import ForestPlot from '../ForestPlot'
import { HorizonChart } from '../HorizonChart'
import LineChart from '../LineChart'
import PairedBarChart from '../PairedBarChart'
import ScatterPlot from '../ScatterPlot'
import WarmingStripes from '../WarmingStripes'

interface VisualizationRendererProps {
  xScale: any
  yScale: any
  g1xScale?: any
  g2xScale?: any
  xMax: number
  yMax: number
  seriesScale: any
  xScaleNoPadding: any
  min: number
  max: number
  parentWidth: number
  yAxisWidth: number
  forestHeight: number
  animatedChart: boolean
  tooltipData: any
  showTooltip: any
  handleTooltipMouseOver: (e: any, additionalData?: any) => void
  handleTooltipMouseOff: () => void
  handleTooltipClick: (e: any) => void
  getXAxisData: (d: any) => any
  getYAxisData: (d: any, seriesKey: string) => any
  svgRef: React.RefObject<any>
  forestPlotRightLabelRef: React.RefObject<any>
  synchronizedXValue?: any
}

const VisualizationRenderer: React.FC<VisualizationRendererProps> = ({
  xScale,
  yScale,
  g1xScale,
  g2xScale,
  xMax,
  yMax,
  seriesScale,
  xScaleNoPadding,
  min,
  max,
  parentWidth,
  yAxisWidth,
  forestHeight,
  animatedChart,
  tooltipData,
  showTooltip,
  handleTooltipMouseOver,
  handleTooltipMouseOff,
  handleTooltipClick,
  getXAxisData,
  getYAxisData,
  svgRef,
  forestPlotRightLabelRef,
  synchronizedXValue
}) => {
  const { config, convertLineToBarGraph } = useContext(ConfigContext)
  const { visualizationType, visualizationSubType } = config
  const isCombo = visualizationType === VISUALIZATION_TYPES.COMBO
  const comboHasAreaSeries = isCombo && Boolean(config.runtime?.areaSeriesKeys?.length)
  const comboHasBarSeries = isCombo && Boolean(config.runtime?.barSeriesKeys?.length)
  const comboHasLineSeries = isCombo && Boolean(config.runtime?.lineSeriesKeys?.length)
  const comboHasForecastingSeries = isCombo && Boolean(config.runtime?.forecastingSeriesKeys?.length)
  const shouldRenderAreaChart =
    (visualizationType === VISUALIZATION_TYPES.AREA_CHART && visualizationSubType === 'stacked') || comboHasAreaSeries
  const shouldRenderBarChart =
    visualizationType === VISUALIZATION_TYPES.BAR || comboHasBarSeries || convertLineToBarGraph
  const shouldRenderLineChart =
    comboHasLineSeries ||
    (!isCombo && !LINE_CHART_EXCLUDED_TYPES.includes(visualizationType as any) && !convertLineToBarGraph)
  const shouldRenderForecasting = visualizationType === VISUALIZATION_TYPES.FORECASTING || comboHasForecastingSeries

  return (
    <>
      {/* Deviation Bar */}
      {visualizationType === 'Deviation Bar' && config.runtime.series?.length === 1 && (
        <DeviationBar
          animatedChart={animatedChart}
          xScale={xScale}
          yScale={yScale}
          width={xMax}
          height={yMax}
          yAxisWidth={yAxisWidth}
        />
      )}

      {/* Paired Bar Chart */}
      {visualizationType === 'Paired Bar' && (
        <PairedBarChart
          originalWidth={parentWidth}
          width={xMax}
          height={yMax}
          yAxisWidth={yAxisWidth}
          g1xScale={g1xScale}
          g2xScale={g2xScale}
        />
      )}

      {/* Scatter Plot */}
      {visualizationType === 'Scatter Plot' && (
        <ScatterPlot
          xScale={xScale}
          yScale={yScale}
          yAxisWidth={yAxisWidth}
          getXAxisData={getXAxisData}
          getYAxisData={getYAxisData}
          xMax={xMax}
          yMax={yMax}
          handleTooltipMouseOver={handleTooltipMouseOver}
          handleTooltipMouseOff={handleTooltipMouseOff}
          handleTooltipClick={handleTooltipClick}
          tooltipData={tooltipData}
          showTooltip={showTooltip}
        />
      )}

      {/* Warming Stripes */}
      {visualizationType === 'Warming Stripes' && (
        <WarmingStripes
          xScale={xScale}
          yScale={yScale}
          xMax={xMax}
          yMax={yMax}
          yAxisWidth={yAxisWidth}
          synchronizedXValue={synchronizedXValue}
          showTooltip={showTooltip}
          handleTooltipMouseOff={handleTooltipMouseOff}
        />
      )}

      {/* Horizon Chart */}
      {visualizationType === 'Horizon Chart' && (
        <HorizonChart
          xScale={xScale}
          yScale={yScale}
          xMax={xMax}
          yMax={yMax}
          yAxisWidth={yAxisWidth}
          handleTooltipMouseOver={handleTooltipMouseOver}
          handleTooltipMouseOff={handleTooltipMouseOff}
          tooltipData={tooltipData}
          showTooltip={showTooltip}
        />
      )}

      {/* Box Plot - Vertical */}
      {visualizationType === 'Box Plot' && config.orientation === 'vertical' && (
        <BoxPlotVertical
          seriesScale={seriesScale}
          xMax={xMax}
          yMax={yMax}
          min={min}
          max={max}
          xScale={xScale}
          yScale={yScale}
          yAxisWidth={yAxisWidth}
        />
      )}

      {/* Box Plot - Horizontal */}
      {visualizationType === 'Box Plot' && config.orientation === 'horizontal' && (
        <BoxPlotHorizontal
          seriesScale={seriesScale}
          xMax={xMax}
          yMax={yMax}
          min={min}
          max={max}
          xScale={xScale}
          yScale={yScale}
        />
      )}

      {/* Area Chart (Stacked) - also used by Combo */}
      {shouldRenderAreaChart && (
        <AreaChartStacked
          xScale={xScale}
          yScale={yScale}
          yMax={yMax}
          xMax={xMax}
          yAxisWidth={yAxisWidth}
          chartRef={svgRef}
          width={xMax}
          height={yMax}
          handleTooltipMouseOver={handleTooltipMouseOver}
          handleTooltipMouseOff={handleTooltipMouseOff}
          tooltipData={tooltipData}
          showTooltip={showTooltip}
        />
      )}

      {/* Bar Chart - also used by Combo and when line is converted to bar */}
      {shouldRenderBarChart && (
        <BarChart
          xScale={xScale}
          yScale={yScale}
          seriesScale={seriesScale}
          xMax={xMax}
          yMax={yMax}
          yAxisWidth={yAxisWidth}
          getXAxisData={getXAxisData}
          getYAxisData={getYAxisData}
          animatedChart={animatedChart}
          visible={animatedChart}
          handleTooltipMouseOver={handleTooltipMouseOver}
          handleTooltipMouseOff={handleTooltipMouseOff}
          handleTooltipClick={handleTooltipClick}
          tooltipData={tooltipData}
          showTooltip={showTooltip}
          chartRef={svgRef}
        />
      )}

      {/* Line Chart */}
      {shouldRenderLineChart && (
        <LineChart
          xScale={xScale}
          yScale={yScale}
          yAxisWidth={yAxisWidth}
          getXAxisData={getXAxisData}
          getYAxisData={getYAxisData}
          xMax={xMax}
          yMax={yMax}
          seriesStyle={config.runtime.series}
          handleTooltipMouseOver={handleTooltipMouseOver}
          handleTooltipMouseOff={handleTooltipMouseOff}
          handleTooltipClick={handleTooltipClick}
          tooltipData={tooltipData}
          showTooltip={showTooltip}
        />
      )}

      {/* Forecasting - also used by Combo */}
      {shouldRenderForecasting && (
        <Forecasting
          showTooltip={showTooltip}
          tooltipData={tooltipData}
          xScale={xScale}
          yScale={yScale}
          yAxisWidth={yAxisWidth}
          width={xMax}
          height={yMax}
          xScaleNoPadding={xScaleNoPadding}
          chartRef={svgRef}
          handleTooltipMouseOver={handleTooltipMouseOver}
          handleTooltipMouseOff={handleTooltipMouseOff}
        />
      )}

      {/* Forest Plot */}
      {visualizationType === 'Forest Plot' && (
        <ForestPlot
          xScale={xScale}
          yScale={yScale}
          seriesScale={seriesScale}
          width={parentWidth}
          height={forestHeight}
          getXAxisData={getXAxisData}
          getYAxisData={getYAxisData}
          animatedChart={animatedChart}
          visible={animatedChart}
          handleTooltipMouseOver={handleTooltipMouseOver}
          handleTooltipMouseOff={handleTooltipMouseOff}
          handleTooltipClick={handleTooltipClick}
          tooltipData={tooltipData}
          showTooltip={showTooltip}
          chartRef={svgRef}
          config={config}
          forestPlotRightLabelRef={forestPlotRightLabelRef}
        />
      )}
    </>
  )
}

export default VisualizationRenderer
