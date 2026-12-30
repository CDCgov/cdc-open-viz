import { useState, useContext, useMemo, useEffect, useRef } from 'react'
import ConfigContext, { EditorDispatchContext } from '@cdc/core/contexts/EditorContext'
import fetchRemoteData from '@cdc/core/helpers/fetchRemoteData'
import validateFipsCodeLength from '@cdc/core/helpers/validateFipsCodeLength'
import { DataSet } from '@cdc/core/types/DataSet'
import DataPreviewTable, { EmptyDataPreview } from '@cdc/core/components/managers/DataPreviewTable'
import { errorMessages } from '../helpers/errorMessages'

export type RemotePreview = { url: string; data: object[] }

const PreviewDataTable = ({ onRemotePreview }: { onRemotePreview?: (preview: RemotePreview) => void }) => {
  const { config, errors } = useContext(ConfigContext)
  const previewData = useMemo(() => {
    if (config.type === 'dashboard') {
      const previewDataset = Object.values(config.datasets).find((dataset: DataSet) => {
        return dataset.preview && Array.isArray(dataset.data)
      })
      return previewDataset?.data
    }
    return config.data
  }, [config.type, config.data, config.datasets])
  const [tableData, _setTableData] = useState(Array.isArray(previewData) ? previewData : null)
  const lastDataSourceRef = useRef<any[]>(null)
  const runSideEffects = (td: any[]) => {
    if (!Array.isArray(td) || td.length === 0) return td

    validateFipsCodeLength(td)
    return td
  }
  const setTableData = td => {
    if (!Array.isArray(td) || td.length === 0) {
      // When the active dataset is removed, clear the cached source so the placeholder can render again.
      lastDataSourceRef.current = null
      _setTableData(null)
      return
    }
    if (lastDataSourceRef.current === td) return

    lastDataSourceRef.current = td
    _setTableData(runSideEffects(td))
  }

  const dispatch = useContext(EditorDispatchContext)

  const fetchDatasetData = async (datasetKey, datasetConfig) => {
    if (datasetConfig.preview) {
      if (datasetConfig.dataUrl) {
        const { data: remoteData } = await fetchRemoteData(datasetConfig.dataUrl)
        if (Array.isArray(remoteData)) {
          setTableData(remoteData)
        }
      } else if (Array.isArray(datasetConfig.data)) {
        setTableData(datasetConfig.data)
      }
    }
  }

  const handleDashboardData = async datasets => {
    for (const datasetKey of Object.keys(datasets)) {
      await fetchDatasetData(datasetKey, datasets[datasetKey])
    }
  }

  useEffect(() => {
    let active = true
    const loadData = async () => {
      if (!config.data) {
        if (config.type === 'dashboard') {
          if (!previewData) {
            setTableData(null)
            return
          }
          await handleDashboardData(config.datasets)
        } else {
          const url = config.dataUrl
          setTableData(null)
          if (!url) return

          const { data: remoteData } = await fetchRemoteData(url)
          if (active && Array.isArray(remoteData)) {
            setTableData(remoteData)
            onRemotePreview?.({ url, data: remoteData })
          }
        }
      } else {
        setTableData(previewData)
      }
    }

    loadData()
    return () => {
      active = false
    }
  }, [config.data, config.dataUrl, config.datasets, config.type, onRemotePreview, previewData]) // eslint-disable-line

  useEffect(() => {
    if (!tableData) return
    const columns = Object.keys(tableData[0] ?? {})
    if (columns.length > 0 && columns.includes('') && !errors?.includes(errorMessages.emptyCols)) {
      dispatch({ type: 'EDITOR_SET_ERRORS', payload: [errorMessages.emptyCols] })
    }
  }, [dispatch, errors, tableData])

  return tableData?.length ? <DataPreviewTable data={tableData} /> : <EmptyDataPreview />
}

export default PreviewDataTable
