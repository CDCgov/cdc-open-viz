import { CURRENT_COVE_CONFIG_VERSION } from '@cdc/core/helpers/coveUpdateWorker'
import { parseTextByMimeType } from '../components/DataImport/helpers/parseTextByMimeType'

export const prepareRegressionCsv = (csv: string, fileName: string, hasMultipleSeries?: boolean) => {
  const data = parseTextByMimeType(csv, 'text/csv', undefined, errors => {
    throw new Error(errors.join(' '))
  })
  const source = {
    data,
    dataMetadata: {},
    dataFileName: fileName,
    dataFileSourceType: 'file',
    newViz: true,
    version: CURRENT_COVE_CONFIG_VERSION
  }

  if (hasMultipleSeries === undefined) return source

  return {
    ...source,
    formattedData: data,
    dataDescription: {
      horizontal: false,
      series: hasMultipleSeries,
      ...(hasMultipleSeries ? { singleRow: true } : {})
    }
  }
}
