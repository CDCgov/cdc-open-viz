import React, { useState, useEffect, useContext } from 'react'
import CdcMapComponent from './CdcMapComponent'
import fetchRemoteData from '@cdc/core/helpers/fetchRemoteData'
import { DataTransform } from '@cdc/core/helpers/DataTransform'
import initialState from './data/initial-state'
import coveUpdateWorker from '@cdc/core/helpers/coveUpdateWorker'
import { applyConfigDefaults } from '@cdc/core/helpers/applyConfigDefaults'
import { addUIDs } from './helpers/addUIDs'
import { validateFipsCodeLength } from './helpers/validateFipsCodeLength'
import EditorContext from '@cdc/core/contexts/EditorContext'
import { MapConfig } from './types/MapConfig'
import { cloneConfig } from '@cdc/core/helpers/cloneConfig'
import { normalizeDotDensityLegend } from './helpers/dotDensityConfig'
import { getPrimaryBubbleLayer } from './helpers/bubbleLayers'
import type { Datasets } from '@cdc/core/types/DataSet'

type CdcMapProps = {
  config: MapConfig
  configUrl?: string
  isEditor?: boolean
  isDashboard?: boolean
  link?: string
  logo?: string
  navigationHandler: Function
  setConfig: Function
  /** @deprecated Use `datasets` instead. Kept as a legacy alias for existing consumers. */
  dataset?: Datasets
  datasets?: Datasets
  interactionLabel?: string
}

const CdcMap: React.FC<CdcMapProps> = ({
  navigationHandler: customNavigationHandler,
  isEditor,
  isDashboard,
  configUrl,
  logo = '',
  link,
  config: editorsConfig,
  dataset,
  datasets,
  interactionLabel = ''
}) => {
  const editorContext = useContext(EditorContext)
  const [config, _setConfig] = useState(editorsConfig ?? null)

  const setConfig = newConfig => {
    _setConfig(newConfig)
    if (isEditor && !isDashboard) {
      editorContext.setTempConfig(newConfig)
    }
  }

  const [loading, setLoading] = useState(true)
  const transform = new DataTransform()

  const loadConfig = async configObj => {
    if (!loading) setLoading(true)
    const configToLoad = editorsConfig ?? configObj

    const migratedConfig = isDashboard ? configToLoad : coveUpdateWorker(configToLoad)
    let newState = applyConfigDefaults(normalizeDotDensityLegend(migratedConfig), initialState)
    if (newState.dataUrl) {
      let { data: newData, dataMetadata } = await fetchRemoteData(newState.dataUrl)
      newState.dataMetadata = dataMetadata

      if (newState.vegaConfig) {
        const { extractCoveData, updateVegaData } = await import('@cdc/core/helpers/vegaRuntimeData')
        newData = extractCoveData(updateVegaData(newState.vegaConfig, newData))
      }

      if (newData && newState.dataDescription) {
        newData = transform.autoStandardize(newData)
        newData = transform.standardizeForVisualization(newData, newState.dataDescription)
      }

      if (newData) {
        newState.data = newData
      }
    } else if (newState.formattedData) {
      newState.data = newState.formattedData
    } else if (newState.dataDescription) {
      newState.data = transform.autoStandardize(newState.data)
      newState.data = transform.standardizeForVisualization(newState.data, newState.dataDescription)
    }

    if (newState.columns.geo.name || newState.columns.geo.fips) {
      addUIDs(newState, newState.columns.geo.name || newState.columns.geo.fips)
    }

    if (newState.table.forceDisplay === undefined) {
      newState.table.forceDisplay = true
    }

    validateFipsCodeLength(newState)

    const processedGeoColumnName = newState.columns.geo.name || getPrimaryBubbleLayer(newState)?.columns.geo.name
    if (processedGeoColumnName) {
      addUIDs(newState, processedGeoColumnName)
    }

    setTimeout(() => {
      setConfig(newState)
      setLoading(false)
    }, 10)
  }

  const init = async () => {
    let _newConfig = cloneConfig(config ?? initialState)

    if (configUrl) {
      _newConfig = await fetch(configUrl).then(r => r.json())
    }
    if ('object' === typeof _newConfig) {
      loadConfig(_newConfig)
    }
  }

  useEffect(() => {
    init()
  }, [configUrl])

  useEffect(() => {
    if (!loading) loadConfig(editorsConfig)
  }, [editorsConfig])

  if (loading) return null

  return (
    <CdcMapComponent
      config={config}
      configIsPrepared
      navigationHandler={customNavigationHandler}
      isEditor={isEditor}
      isDashboard={isDashboard}
      logo={logo}
      link={link}
      datasets={datasets || dataset}
      loadConfig={loadConfig}
      interactionLabel={interactionLabel}
    />
  )
}

export default CdcMap
