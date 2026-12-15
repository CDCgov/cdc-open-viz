import { parseCsvWithQuotes } from '@cdc/core/helpers/parseCsvWithQuotes'
import { createNewMapConfig } from '@cdc/map/src/helpers/createNewMapConfig'
import stateSampleCsv from '../components/DataImport/components/samples/valid-data-map.csv?raw'

const data = parseCsvWithQuotes(stateSampleCsv)
const mapConfig = createNewMapConfig({ type: 'map', data })

export const createStateMapRegressionConfig = (dataColumn: 'Rate' | 'Location') => ({
  ...mapConfig,
  formattedData: data,
  dataDescription: { horizontal: false, series: false },
  general: { ...mapConfig.general, geoType: 'us', type: 'data' },
  columns: {
    ...mapConfig.columns,
    geo: { ...mapConfig.columns.geo, name: 'STATE' },
    primary: { ...mapConfig.columns.primary, name: dataColumn, label: dataColumn }
  },
  legend: { ...mapConfig.legend, type: dataColumn === 'Location' ? 'category' : mapConfig.legend.type }
})
