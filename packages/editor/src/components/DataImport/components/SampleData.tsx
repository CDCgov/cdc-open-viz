import React, { useContext } from 'react'
import SampleDataContext from './samples/SampleDataContext'
import { cityTemperature } from '@visx/mock-data'
import { isCoveDeveloperMode } from '@cdc/core/helpers/queryStringUtils'

// Data Samples
import pivotData from './samples/pivotData.json?raw'
import describeDataHorizontal from './samples/describe-data-horizontal.csv?raw'
import describeDataHorizontalMultipleSeries from './samples/describe-data-horizontal-multiple-series.csv?raw'
import describeDataMultipleRows from './samples/describe-data-multiple-rows.csv?raw'
import vaidWorldData from './samples/valid-world-data.json?raw'
import validAreaChart from './samples/valid-area-chart.json?raw'
import validBarRaceData from './samples/valid-bar-race.csv?raw'
import validBoxPlotData from './samples/valid-boxplot.csv?raw'
import validChartData from './samples/valid-data-chart.csv?raw'
import validCountyMapData from './samples/valid-county-data.csv?raw'
import validForecastData from './samples/valid-forecast-data.csv?raw'
import validHeatMapData from './samples/valid-heatmap-varicella-cases.csv?raw'
import validGeoPoint from './samples/valid-geo-point.csv?raw'
import validHorizonData from './samples/valid-horizon-chart.json?raw'
import validMapData from './samples/valid-data-map.csv?raw'
import validMapDataFootnotes from './samples/valid-data-map-footnotes.csv?raw'
import validRadarData from './samples/valid-radar-chart.csv?raw'
import validRegionData from './samples/valid-region-data.json?raw'
import validSankeyData from './samples/valid-sankey-data.json?raw'
import validNetworkData from './samples/valid-network-data.csv?raw'
import validDendrogramData from './samples/valid-dendrogram-data.csv?raw'
import validScatterPlot from './samples/valid-scatterplot.csv?raw'
import validWorldGeocodeData from './samples/valid-world-geocode.json?raw'
import validWorldTimePlaybackData from './samples/valid-world-time-playback.csv?raw'

// Convert visx cityTemperature data to CSV format
const visxTemperatureData = (() => {
  const headers = Object.keys(cityTemperature[0])
  const rows = cityTemperature.map(row => Object.values(row).join(','))
  return [headers.join(','), ...rows].join('\n')
})()

// Add additional data to samples
const sampleData = {
  charts: [
    {
      text: 'Describe Data: Multiple Rows Example',
      fileName: 'describe-data-multiple-rows.csv',
      data: describeDataMultipleRows,
      developerOnly: true,
      standardDescribeDataOnly: true
    },
    {
      text: 'Describe Data: Horizontal Example',
      fileName: 'describe-data-horizontal.csv',
      data: describeDataHorizontal,
      developerOnly: true,
      standardDescribeDataOnly: true
    },
    {
      text: 'Describe Data: Horizontal Multiple Series Example',
      fileName: 'describe-data-horizontal-multiple-series.csv',
      data: describeDataHorizontalMultipleSeries,
      developerOnly: true,
      standardDescribeDataOnly: true
    },
    {
      text: 'Chart Sample Data',
      fileName: 'valid-data-chart.csv',
      data: validChartData
    },
    {
      text: 'Box Plot Sample Data',
      fileName: 'valid-boxplot.csv',
      data: validBoxPlotData
    },
    {
      text: 'Scatter Plot Sample Data',
      fileName: 'valid-scatterplot.csv',
      data: validScatterPlot
    },
    {
      text: 'Area Chart Sample Data',
      fileName: 'valid-area-chart.json',
      data: validAreaChart
    },
    {
      text: 'Bar Race Sample Data',
      fileName: 'valid-bar-race.csv',
      data: validBarRaceData
    },
    {
      text: 'Forecast Chart Data',
      fileName: 'valid-forecast-data.csv',
      data: validForecastData
    },
    {
      text: 'Horizon Chart Data',
      fileName: 'valid-horizon-data.json',
      data: validHorizonData
    },
    {
      text: 'HeatMap Data (Synthetic Varicella Cases)',
      fileName: 'valid-heatmap-varicella-cases.csv',
      data: validHeatMapData
    },
    {
      text: 'Sankey Chart Data',
      fileName: 'valid-sankey-data.json',
      data: validSankeyData
    },
    {
      text: 'Radar Chart Data (Program Comparison)',
      fileName: 'valid-radar-chart.csv',
      data: validRadarData
    },
    {
      text: 'Pivot Table Data',
      fileName: 'pivotData.json',
      data: pivotData
    },
    {
      text: 'Warming Stripes Temperature Data',
      fileName: 'visx-temperature-data.csv',
      data: visxTemperatureData
    }
  ],
  network: [
    {
      text: 'Network Chart Data',
      fileName: 'valid-network-data.csv',
      data: validNetworkData
    }
  ],
  dendrogram: [
    {
      text: 'Dendrogram Chart Data',
      fileName: 'valid-dendrogram-data.csv',
      data: validDendrogramData
    }
  ],
  maps: [
    {
      text: 'United States: State Sample Data',
      fileName: 'valid-data-map.csv',
      data: validMapData
    },
    {
      text: 'United States: State Sample Data Footnotes',
      fileName: 'valid-data-map-footnotes.csv',
      data: validMapDataFootnotes
    },
    {
      text: 'United States: County Sample Data',
      fileName: 'valid-county-data.csv',
      data: validCountyMapData
    },
    {
      text: 'United States: Geo Point Sample Data',
      fileName: 'supported-cities.csv',
      data: validGeoPoint
    },
    {
      text: 'United States: Region',
      fileName: 'valid-region-data.json',
      data: validRegionData
    },
    {
      text: 'World: Geocode Sample Data',
      fileName: 'valid-world-geocode.json',
      data: validWorldGeocodeData
    },
    {
      text: 'World: Default Data',
      fileName: 'valid-world-data.json',
      data: vaidWorldData
    },
    {
      text: 'World: Time Playback Sample Data',
      fileName: 'valid-world-time-playback.csv',
      data: validWorldTimePlaybackData
    }
  ]
}

// Single Button
const Button = ({ text, fileName, data }) => {
  const { editingDataset, loadData } = useContext(SampleDataContext)
  const handleClick = e => loadData(new Blob([data], { type: 'text/csv' }), fileName, editingDataset)
  const handleKeyDown = e =>
    e.keyCode === 13 && loadData(new Blob([data], { type: 'text/csv' }), fileName, editingDataset)
  // prettier-ignore
  return (
    <button
      className='link link-upload'
      onClick={handleClick}
      onKeyDown={handleKeyDown}>
      {text}
    </button>
  )
}

// Map Buttons
const MapSampleDataButtons = () => {
  return sampleData.maps.map(sample => (
    <Button key={sample.fileName} text={sample.text} fileName={sample.fileName} data={sample.data} />
  ))
}

// Chart Buttons
const ChartSampleDataButtons = ({ showDeveloperSamples, supportsStandardDescribeData }) => {
  return sampleData.charts
    .filter(sample => showDeveloperSamples || !sample.developerOnly)
    .filter(sample => supportsStandardDescribeData || !sample.standardDescribeDataOnly)
    .map(sample => <Button key={sample.fileName} text={sample.text} fileName={sample.fileName} data={sample.data} />)
}

const NetworkSampleDataButtons = () => {
  return sampleData.network.map(sample => (
    <Button key={sample.fileName} text={sample.text} fileName={sample.fileName} data={sample.data} />
  ))
}

const DendrogramSampleDataButtons = () => {
  return sampleData.dendrogram.map(sample => (
    <Button key={sample.fileName} text={sample.text} fileName={sample.fileName} data={sample.data} />
  ))
}

// All Buttons
const Buttons = () => {
  const { config } = useContext(SampleDataContext)
  const showDeveloperSamples = isCoveDeveloperMode()
  const supportsStandardDescribeData =
    config.type !== 'dashboard' &&
    !config.vegaType &&
    !['Box Plot', 'Scatter Plot', 'Sankey', 'Forest Plot'].includes(config.visualizationType)

  return (
    <>
      <h3 className='heading-3'>Load Sample Data:</h3>
      <ul className='sample-data-list'>
        {config.visualizationType === 'Network' ? (
          <NetworkSampleDataButtons />
        ) : config.visualizationType === 'Dendrogram' ? (
          <DendrogramSampleDataButtons />
        ) : (
          <>
            {config.type !== 'map' && (
              <ChartSampleDataButtons
                showDeveloperSamples={showDeveloperSamples}
                supportsStandardDescribeData={supportsStandardDescribeData}
              />
            )}
            {config.type !== 'chart' && <MapSampleDataButtons />}
          </>
        )}
      </ul>
    </>
  )
}

const SampleData = () => null
SampleData.data = sampleData
SampleData.Buttons = Buttons

export default SampleData
