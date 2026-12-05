import { useContext, useEffect, useState } from 'react'
import CdcDashboard from './CdcDashboardComponent'
import { MultiDashboardConfig } from './types/MultiDashboard'
import Loading from '@cdc/core/components/Loading'
import defaults from './data/initial-state'
import { getVizKeys } from './helpers/getVizKeys'
import { processDataLegacy } from './helpers/processDataLegacy'
import { WCMSProps } from '@cdc/core/types/WCMSProps'
import { initialState } from './DashboardContext'
import { getUpdateConfig } from './helpers/getUpdateConfig'
import { InitialState } from './types/InitialState'
import { DashboardConfig } from './types/DashboardConfig'
import { coveUpdateWorker } from '@cdc/core/helpers/coveUpdateWorker'
import { applyConfigDefaults } from '@cdc/core/helpers/applyConfigDefaults'
import pick from 'lodash/pick'
import { getQueryParams } from '@cdc/core/helpers/queryStringUtils'
import EditorContext from '@cdc/core/contexts/EditorContext'

type MultiDashboardProps = Omit<WCMSProps, 'configUrl'> & {
  configUrl?: string
  config?: MultiDashboardConfig
  interactionLabel?: string
}

export const formatDashboardInitialState = (
  newConfig: MultiDashboardConfig | DashboardConfig,
  datasets: Record<string, Object[]>
) => {
  const effectiveConfig = applyConfigDefaults(newConfig, defaults)
  const [config, filteredData] = getUpdateConfig(initialState)(effectiveConfig, datasets)
  return { ...initialState, config, filteredData, data: datasets }
}

const MultiDashboardWrapper: React.FC<MultiDashboardProps> = ({
  configUrl,
  isEditor,
  isDebug,
  config,
  interactionLabel = ''
}) => {
  const [initial, setInitial] = useState<InitialState>(undefined)
  const editorContext = useContext(EditorContext)

  const getSelectedConfig = (config: MultiDashboardConfig): number | null => {
    if (!config.multiDashboards) return null
    // if query parameter, select based on query parameter
    const selectedConfig = Number(getQueryParams()['cove-tab'])
    if (Number.isInteger(selectedConfig) && selectedConfig >= 0 && selectedConfig < config.multiDashboards.length) {
      return selectedConfig
    }
    // else select the first available
    return 0
  }

  const loadConfig = async () => {
    const rawConfig: MultiDashboardConfig = config || editorContext.config || (await (await fetch(configUrl)).json())
    const migratedConfig = coveUpdateWorker(rawConfig)
    const selected = getSelectedConfig(migratedConfig)

    const { newConfig, datasets } =
      selected !== null ? await loadMultiDashboard(migratedConfig, selected) : await loadSingleDashboard(migratedConfig)
    setInitial(formatDashboardInitialState(newConfig, datasets))
  }

  useEffect(() => {
    loadConfig()
  }, [])

  const prepareDatasets = (initialConfig: DashboardConfig | MultiDashboardConfig) => {
    let newConfig = { ...initialConfig }
    const datasets: Record<string, Object[]> = Object.keys(initialConfig.datasets).reduce((acc, key) => {
      const dataset = initialConfig.datasets[key]
      acc[key] = dataset.formattedData || dataset.data
      return acc
    }, {})
    getVizKeys(newConfig).forEach(vizKey => {
      const dataKey = newConfig.visualizations[vizKey].dataKey
      const formattedData = dataKey ? datasets[dataKey] : undefined
      if (formattedData) {
        newConfig.visualizations[vizKey].formattedData = formattedData
      }
    })

    Object.keys(datasets).forEach(key => {
      newConfig.datasets[key].data = datasets[key]
    })

    return { newConfig, datasets }
  }

  const loadSingleDashboard = async config => {
    let newConfig = { ...config } as DashboardConfig

    if (config.datasets && Object.keys(config.datasets).length > 0) {
      return prepareDatasets(newConfig)
    } else {
      const dataKey = newConfig.dataFileName || 'backwards-compatibility'
      const { data, dataMetadata } = await processDataLegacy(config)

      const datasetsFull = {}
      datasetsFull[dataKey] = {
        data,
        dataMetadata,
        dataDescription: newConfig.dataDescription
      }
      newConfig.datasets = datasetsFull

      getVizKeys(newConfig).forEach(vizKey => {
        const newData = { dataKey, ...pick(newConfig, 'dataDescription', 'formattedData') }
        newConfig.visualizations[vizKey] = { ...newConfig.visualizations[vizKey], ...newData }
      })

      const blankFields = {
        data: [],
        dataUrl: '',
        dataFileName: '',
        dataFileSourceType: '',
        dataDescription: {},
        formattedData: []
      }
      newConfig = { ...newConfig, ...blankFields }

      const datasets: Record<string, Object[]> = { [dataKey]: data }
      return { newConfig, datasets }
    }
  }

  const loadMultiDashboard = async (multiConfig: MultiDashboardConfig, selectedConfig: number) => {
    const selectedDashboard = multiConfig.multiDashboards[selectedConfig]
    const projectedConfig = {
      ...multiConfig,
      ...selectedDashboard,
      multiDashboards: multiConfig.multiDashboards,
      activeDashboard: selectedConfig
    } as MultiDashboardConfig
    const newConfig = projectedConfig
    if (!newConfig.datasets || Object.keys(newConfig.datasets).length === 0) {
      return { newConfig, datasets: {} }
    }
    return prepareDatasets(newConfig)
  }

  if (!initial) return <Loading />
  return (
    <CdcDashboard isEditor={isEditor} isDebug={isDebug} initialState={initial} interactionLabel={interactionLabel} />
  )
}

export default MultiDashboardWrapper
