import React, { useState, useContext, useEffect, useRef } from 'react'
import { useDropzone } from 'react-dropzone'
import { csvFormat } from 'd3'

import { DataTransform } from '@cdc/core/helpers/DataTransform'

import ConfigContext, { EditorDispatchContext } from '@cdc/core/contexts/EditorContext'

import TabPane from '../../TabPane'
import Tabs from '../../Tabs'
import PreviewDataTable from '../../PreviewDataTable'
import DataPreviewPanel from './DataPreviewPanel'
import ColumnRemapModal from './ColumnRemapModal'
import LinkIcon from '../../../assets/icons/link.svg'
import SampleDataContext from './samples/SampleDataContext'
import SampleData from './SampleData'

import FileUploadIcon from '../../../assets/icons/file-upload-solid.svg'
import CloseIcon from '@cdc/core/assets/icon-close.svg'

import DataDesigner from '@cdc/core/components/managers/DataDesigner'
import Tooltip from '@cdc/core/components/ui/Tooltip'
import Icon from '@cdc/core/components/ui/Icon'
import Button from '@cdc/core/components/elements/Button'
import { isSolrCsv, isSolrJson } from '@cdc/core/helpers/isSolr'
import { addCsvCacheBuster } from '@cdc/core/helpers/csvCacheBuster'
import { type Visualization } from '@cdc/core/types/Visualization'
import { type DataSet } from '@cdc/core/types/DataSet'

import './data-import.css'
import '@cdc/core/components/managers/data-designer.css'

import { errorMessages, maxFileSize } from '../../../helpers/errorMessages'
import { displaySize } from '../helpers/displaySize'
import { supportedDataTypes } from '../helpers/supportedDataTypes'
import { getFileExtension } from '../helpers/getFileExtension'
import { parseTextByMimeType } from '../helpers/parseTextByMimeType'
import { getMimeType } from '../helpers/getMimeType'
import { applyAutoDetectedDateParseFormat } from '../helpers/applyAutoDetectedDateParseFormat'
import { dataExists } from '../helpers/dataExists'
import { extractCoveData, getSampleVegaJson, loadedVegaConfigData, updateVegaData } from '@cdc/core/helpers/vegaConfig'
import { parseVegaConfig } from '@cdc/core/helpers/parseVegaConfig'
import { extractDataAndMetadata } from '@cdc/core/helpers/extractDataAndMetadata'
import { getDatasetDisplayLabel, getDatasetLabel, getUniqueDatasetKey } from '@cdc/core/helpers/dashboardDatasetLabels'
import { createVizFilter } from '@cdc/core/helpers/createVizFilter'
import { markFileToUrlConversion } from '@cdc/core/helpers/markFileToUrlConversion'
import {
  buildReplacementConfig,
  createColumnRemapPlan,
  evaluateRemapMappings,
  isRawDataForDescription,
  type PendingDataReplacement
} from '../helpers/columnRemap'

const DataImport = () => {
  const { config, errors, tempConfig, sharepath } = useContext(ConfigContext)
  const dispatch = useContext(EditorDispatchContext)
  const transform = new DataTransform()

  const setConfig = (conf: Visualization) => {
    dispatch({ type: 'EDITOR_SET_CONFIG', payload: conf })
  }
  const setErrors = (err: string[]) => {
    dispatch({ type: 'EDITOR_SET_ERRORS', payload: err })
  }

  const [externalURL, setExternalURL] = useState(
    config.dataFileSourceType === 'url' ? config.dataFileName : config.dataUrl || ''
  )

  const [keepURL, setKeepURL] = useState(!!config.dataUrl || !!config.vegaType)
  const [addingDataset, setAddingDataset] = useState(config.type === 'dashboard' || !config.data?.length)
  const [editingDataset, _setEditingDataset] = useState<string>(undefined)
  const [newDatasetName, setNewDatasetName] = useState<string>(undefined)
  const [replacementFile, setReplacementFile] = useState<File>(undefined)
  const [pastedConfig, setPastedConfig] = useState<string>(undefined)
  const [replacingFileWithUrl, setReplacingFileWithUrl] = useState(false)
  const [pendingReplacement, setPendingReplacement] = useState<PendingDataReplacement>(undefined)
  const standaloneRawData = useRef<Object[]>(undefined)
  if (
    Array.isArray(config.data) &&
    config.data.length > 0 &&
    isRawDataForDescription(config.data, config.dataDescription)
  ) {
    standaloneRawData.current = config.data
  }
  const setEditingDataset = (datasetKey: string) => {
    _setEditingDataset(datasetKey)
    setNewDatasetName(datasetKey ? getDatasetLabel(datasetKey, config.datasets?.[datasetKey]) : undefined)
    setReplacementFile(undefined)
    setReplacingFileWithUrl(false)
  }

  const finishDataImport = () => {
    if (editingDataset) setEditingDataset(undefined)
    setNewDatasetName(undefined)
    setReplacingFileWithUrl(false)
    setAddingDataset(false)
  }

  const commitReplacement = (pending: PendingDataReplacement) => {
    if (!pending.datasetKey) standaloneRawData.current = pending.newData
    const replacementConfig = buildReplacementConfig(pending, keepURL)
    setConfig(applyAutoDetectedDateParseFormat(replacementConfig, pending.newData as Record<string, unknown>[]))
    setPendingReplacement(undefined)
    finishDataImport()
  }

  const openRemapWorkflow = (
    newData: Object[],
    dataMetadata: Record<string, string>,
    fileSource: string,
    fileSourceType: string,
    fileSize: number,
    mimeType: string,
    datasetKey?: string,
    datasetLabel?: string,
    oldDataOverride?: Object[]
  ) => {
    const pending = createColumnRemapPlan({
      config,
      tempConfig,
      keepURL,
      newData,
      dataMetadata,
      fileSource,
      fileSourceType,
      fileSize,
      mimeType,
      datasetKey,
      datasetLabel,
      oldDataOverride,
      standaloneRawData: standaloneRawData.current
    })
    if (!pending) return false
    setPendingReplacement(pending)
    return true
  }

  const loadExternal = async (sourceURL = externalURL) => {
    let responseBlob: Blob = null
    let dataURL: URL
    // Is URL valid?

    try {
      dataURL = isSolrCsv(sourceURL) || isSolrJson(sourceURL) ? sourceURL : new URL(sourceURL, window.location.origin)
    } catch {
      throw errorMessages.urlInvalid
    }
    const fileExtension = getFileExtension(dataURL)

    try {
      const requestUrl =
        fileExtension === '.csv' || isSolrCsv(sourceURL) ? addCsvCacheBuster(dataURL.toString()) : dataURL.toString()
      // eslint-disable-next-line no-unused-vars
      const response = await fetch(requestUrl, { cache: 'no-store' })
      if (!response.ok) {
        throw new Error(`HTTP error ${response.status}`)
      }
      responseBlob = await response.blob()

      // Strip charset/parameters — fetch preserves the full Content-Type (e.g. 'application/json; charset=utf-8')
      // while XHR (axios) would strip them, so normalise before comparing.
      const blobBaseType = responseBlob.type.split(';')[0].trim()

      // Sometimes the files are coming in as plain text types... Maybe when saved from Macs
      const csvTypes = ['text/csv', 'text/plain']
      if ((fileExtension === '.csv' && csvTypes.includes(blobBaseType)) || isSolrCsv(sourceURL)) {
        responseBlob = responseBlob.slice(0, responseBlob.size, 'text/csv')
      } else if (
        blobBaseType === 'application/json' ||
        (fileExtension === '.json' && blobBaseType === 'text/plain') ||
        isSolrJson(sourceURL)
      ) {
        responseBlob = responseBlob.slice(0, responseBlob.size, 'application/json')
      }
    } catch (err) {
      // eslint-disable-next-line no-console
      console.error('Error in loadExternal', err)

      const error = err.toString()

      if (Object.values(errorMessages).includes(err)) {
        throw error
      }

      throw errorMessages.failedFetch
    }

    return responseBlob
  }

  const onDrop = ([uploadedFile]) => loadData(uploadedFile, uploadedFile?.name, editingDataset)

  /**
   * Handle loading data
   */
  const loadData = async (fileBlob = null, fileName, editingDatasetKey: string) => {
    let fileData = fileBlob
    let fileSource = fileName ?? fileData?.path ?? externalURL
    if (fileSource && typeof fileSource === 'string') fileSource = fileSource.trim()
    const fileSourceType = fileBlob ? 'file' : 'url'
    const currentSource = editingDatasetKey ? config.datasets?.[editingDatasetKey] : config
    const unchangedLiveURL =
      keepURL && fileSourceType === 'url' && currentSource?.dataUrl && currentSource.dataUrl === fileSource

    if (unchangedLiveURL) {
      if (editingDatasetKey && newDatasetName?.trim()) {
        setConfig({
          ...config,
          datasets: {
            ...config.datasets,
            [editingDatasetKey]: {
              ...config.datasets[editingDatasetKey],
              label: newDatasetName.trim()
            }
          }
        })
      }
      setErrors([errorMessages.unchangedLiveUrl])
      return
    }

    // Get the raw data as text from the file
    if (fileSourceType === 'url') {
      try {
        fileData = await loadExternal()
        if (config.type === 'dashboard') setExternalURL('')
      } catch (error) {
        setErrors([error])
        return
      }
    }

    const fileSize = fileData.size

    // Check if file is too big
    if (fileSize > maxFileSize * 1048576) {
      setErrors([errorMessages.fileTooLarge])
      return
    }

    const mimeType = getMimeType({
      fileBlob,
      externalURL,
      fileName,
      fileSourceType,
      fileData
    })

    // Convert from blob into raw text
    // Have to use FileReader instead of just .text because IE11 and the polyfills for this are bugged
    const filereader = new FileReader()

    filereader.onload = async function () {
      const handleSetConfig = (newData: Object[], useTempConfig = false, dataMetadata = {}) => {
        const setDataURL = keepURL && fileSourceType === 'url'
        if (config.type === 'dashboard') {
          const dataFileFormat = mimeType.split('/')[1].toUpperCase()
          const datasetLabel = (newDatasetName || fileSource).trim()
          const dataset = {
            label: datasetLabel,
            data: newData,
            dataMetadata,
            dataFileSize: fileSize,
            dataFileName: fileSource, // new file source
            dataFileSourceType: fileSourceType, // new file source type
            dataFileFormat,
            preview: true
          } as DataSet

          if (setDataURL) {
            dataset.dataUrl = fileSource
          }

          const conf = useTempConfig ? { ...config, ...tempConfig } : config
          setConfig(conf)

          const datasetKey = editingDatasetKey || getUniqueDatasetKey(datasetLabel, config.datasets)

          dispatch({
            type: 'SET_DASHBOARD_DATASET',
            payload: { datasetKey, dataset }
          })
        } else {
          standaloneRawData.current = newData
          const configWithAutoDetectedDateFormat = applyAutoDetectedDateParseFormat(
            {
              ...config,
              ...tempConfig
            },
            newData as Record<string, unknown>[]
          )

          let newConfig = {
            ...configWithAutoDetectedDateFormat,
            data: newData,
            dataMetadata,
            dataFileName: fileSource, // new file source
            dataFileSourceType: fileSourceType, // new file source type
            formattedData: transform.developerStandardize(newData, configWithAutoDetectedDateFormat.dataDescription)
          }
          if (setDataURL) {
            newConfig.dataUrl = fileSource
          } else {
            delete newConfig.dataUrl
          }
          setConfig(markFileToUrlConversion(newConfig, config, newConfig))
        }
      }

      // Validate parsed data and set if no issues.
      try {
        let result = parseTextByMimeType(this.result.toString(), mimeType, externalURL, setErrors)
        if (undefined === result) return

        if (config.vegaConfig) {
          return updateDataFromVegaData(result, fileSource, fileSourceType)
        }
        const { data: extractedData, dataMetadata } = extractDataAndMetadata(result)
        const text = transform.autoStandardize(extractedData)
        if (!text) {
          const isEmptyData = null == extractedData || (Array.isArray(extractedData) && extractedData.length === 0)
          setErrors([isEmptyData ? errorMessages.emptyData : errorMessages.dataType])
          return
        }

        const replacementDatasetKey = config.type === 'dashboard' ? editingDatasetKey : undefined
        let oldDataOverride: Object[]
        const changingLiveURL =
          keepURL && fileSourceType === 'url' && currentSource?.dataUrl && currentSource.dataUrl !== fileSource
        if (changingLiveURL) {
          try {
            const oldBlob = await loadExternal(currentSource.dataUrl)
            const oldMimeType = getMimeType({
              fileBlob: null,
              externalURL: currentSource.dataUrl,
              fileName: currentSource.dataUrl,
              fileSourceType: 'url',
              fileData: oldBlob
            })
            const oldResult = parseTextByMimeType(await oldBlob.text(), oldMimeType, currentSource.dataUrl, setErrors)
            if (undefined === oldResult) return
            const { data: oldExtractedData } = extractDataAndMetadata(oldResult)
            oldDataOverride = transform.autoStandardize(oldExtractedData)
            if (!oldDataOverride) {
              setErrors([errorMessages.dataType])
              return
            }
          } catch (error) {
            setErrors([typeof error === 'string' ? error : errorMessages.failedFetch])
            return
          }
        }
        if (
          openRemapWorkflow(
            text,
            dataMetadata,
            fileSource,
            fileSourceType,
            fileSize,
            mimeType,
            replacementDatasetKey,
            replacementDatasetKey ? newDatasetName?.trim() : undefined,
            oldDataOverride
          )
        ) {
          return
        }

        if (config.data && config.series) {
          const configForReplacement = { ...config, ...tempConfig }
          const transformedData = transform.developerStandardize(text, configForReplacement.dataDescription)

          if (dataExists(text, configForReplacement.series, configForReplacement?.xAxis?.dataKey, transformedData)) {
            handleSetConfig(text, true, dataMetadata)
          } else {
            resetEditor(
              {
                type: config.type,
                visualizationType: config.visualizationType,
                data: text,
                dataMetadata,
                dataFileName: fileSource,
                dataFileSourceType: fileSourceType
              } as Visualization,
              'It appears that your data does not contain all of the columns that your last dataset contained. Continuing will reset your configuration. Do you want to continue?'
            )
          }
        } else {
          handleSetConfig(text, false, dataMetadata)
        }

        finishDataImport()
      } catch (err) {
        setErrors(err)
      }
    }
    // Set encoding for CSV files - needed to render special characters properly
    const encoding = mimeType === 'text/csv' ? 'utf-8' : ''
    filereader.readAsText(fileData, encoding)
  }

  useEffect(() => {
    let newConfig = { ...(tempConfig || config) }

    if (undefined === config.formattedData && config.dataDescription) {
      const formattedData = transform.developerStandardize(config.data, config.dataDescription)

      if (formattedData) newConfig.formattedData = formattedData
    }

    dispatch({ type: 'EDITOR_SAVE', payload: newConfig })
  }, []) // eslint-disable-line

  // todo: code repetition in Widget.jsx?
  const updateDescriptionProp = (datasetKey, key, value) => {
    if (config.type === 'dashboard') {
      let dataDescription = { ...config.datasets[datasetKey].dataDescription, [key]: value }
      let formattedData = transform.developerStandardize(config.datasets[datasetKey].data, dataDescription)

      let newDatasets = { ...config.datasets }
      newDatasets[datasetKey] = { ...newDatasets[datasetKey], dataDescription, formattedData }

      setConfig({ ...config, datasets: newDatasets })
    } else {
      let dataDescription = { ...config.dataDescription, [key]: value }
      let formattedData = transform.developerStandardize(config.data, dataDescription)

      setConfig({ ...config, formattedData, dataDescription })
    }
  }

  const { getRootProps, getInputProps, isDragActive } = useDropzone({ onDrop })
  const {
    getRootProps: getRootProps2,
    getInputProps: getInputProps2,
    isDragActive: isDragActive2
  } = useDropzone({ onDrop })
  const {
    getRootProps: getReplacementRootProps,
    getInputProps: getReplacementInputProps,
    isDragActive: isReplacementDragActive
  } = useDropzone({
    onDrop: ([uploadedFile]) => {
      setReplacementFile(uploadedFile)
      setErrors([])
    }
  })

  const requiresDatasetName = config.type === 'dashboard'
  const urlLoadDisabled = !externalURL || (requiresDatasetName && !newDatasetName?.trim())

  const saveFileDatasetLabel = () => {
    if (!editingDataset || !newDatasetName?.trim()) return
    setConfig({
      ...config,
      datasets: {
        ...config.datasets,
        [editingDataset]: {
          ...config.datasets[editingDataset],
          label: newDatasetName.trim()
        }
      }
    })
    setEditingDataset(undefined)
  }

  const saveFileDatasetChanges = () => {
    if (replacementFile) {
      loadData(replacementFile, replacementFile.name, editingDataset)
      return
    }
    saveFileDatasetLabel()
  }

  const renderFileDatasetLabelEditor = () => (
    <>
      <label htmlFor='dataset-name' className='col-12 mt-2'>
        <span>Dataset Name</span>
        <input
          id='dataset-name'
          placeholder='Enter Dataset Name'
          type='text'
          aria-label='Enter Dataset Name'
          value={newDatasetName || ''}
          className='form-control'
          onChange={e => setNewDatasetName(e.target.value)}
        />
      </label>
      <div className='heading-3 mt-3'>Update Dataset</div>
      <p>Current file: {config.datasets[editingDataset].dataFileName}</p>
      <div className='data-source-options'>
        <div
          className={
            isReplacementDragActive
              ? 'drag-active cdcdataviz-file-selector loaded-file'
              : 'cdcdataviz-file-selector loaded-file'
          }
          {...getReplacementRootProps()}
        >
          <input {...getReplacementInputProps({ 'aria-label': 'Replace dataset file' })} />
          {isReplacementDragActive ? (
            <p>Drop file here</p>
          ) : (
            <p>
              <FileUploadIcon /> <span>{replacementFile ? replacementFile.name : 'Replace file'}</span>
            </p>
          )}
        </div>
        <div className='link link-replace'>
          <p>
            <span
              role='button'
              tabIndex={0}
              onClick={startReplacingFileWithUrl}
              onKeyDown={event => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault()
                  startReplacingFileWithUrl()
                }
              }}
            >
              or replace with URL
            </span>
          </p>
        </div>
      </div>
      <p className='footnote'>
        Supported file types: {Object.keys(supportedDataTypes).join(', ')}. Maximum file size {maxFileSize} MB.
      </p>
      <div className='d-flex justify-content-end gap-2 mt-2 mb-3'>
        <Button variant='secondary' className='btn px-4' type='button' onClick={() => setEditingDataset(undefined)}>
          Cancel
        </Button>
        <Button
          className='btn btn-primary px-4'
          type='button'
          disabled={!newDatasetName?.trim()}
          onClick={saveFileDatasetChanges}
        >
          {replacementFile ? 'Save & Load' : 'Save'}
        </Button>
      </div>
    </>
  )

  const renderErrors = () =>
    errors &&
    (Array.isArray(errors)
      ? errors.map((message, index) => (
          <div className='error-box slim mt-2' key={`error-${message}`}>
            <span>{message}</span>{' '}
            <CloseIcon
              className='inline-icon dismiss-error'
              onClick={() => setErrors(errors.filter((val, i) => i !== index))}
            />
          </div>
        ))
      : errors.message)

  const loadDataFromUrl = (onCancel?: () => void) => {
    return (
      <>
        {requiresDatasetName && (
          <label htmlFor='dataset-name' className='col-12 mt-2'>
            <span>Dataset Name</span>
            <input
              id='dataset-name'
              placeholder='Enter Dataset Name'
              type='text'
              aria-label='Enter Dataset Name'
              value={newDatasetName}
              className='form-control'
              onChange={e => setNewDatasetName(e.target.value)}
            />
          </label>
        )}
        <label htmlFor='external-datas' className='col-12 mt-2'>
          <span>URL </span>
          <textarea
            id='external-datas'
            className='form-control'
            placeholder='e.g., https://data.cdc.gov/resources/file.json'
            aria-label='Load data from external URL'
            aria-describedby='load-data'
            rows={2}
            value={externalURL}
            onChange={e => setExternalURL(e.target.value)}
          />
        </label>
        <label htmlFor='keep-url' className='mt-1 d-flex keep-url'>
          <input type='checkbox' id='keep-url' checked={keepURL} onChange={() => setKeepURL(!keepURL)} /> Always load
          from URL (normally will only pull once)
        </label>
        <div className='d-flex justify-content-end gap-2 mt-2 mb-3'>
          {onCancel && (
            <Button variant='secondary' className='btn px-4' type='button' onClick={onCancel}>
              Cancel
            </Button>
          )}
          <Button
            className='btn btn-primary px-4'
            type='submit'
            id='load-data'
            disabled={urlLoadDisabled}
            onClick={() => loadData(null, externalURL, editingDataset)}
          >
            Save & Load
          </Button>
        </div>
      </>
    )
  }

  const resetEditor = (nextConfig = {} as Visualization, message = 'Are you sure you want to do this?') => {
    const confirmDataReset = window.confirm(message)

    if (confirmDataReset === true) {
      dispatch({
        type: 'EDITOR_SAVE',
        payload: markFileToUrlConversion({ ...nextConfig, tracking: config.tracking, newViz: true }, config, nextConfig)
      })
      setAddingDataset(true)
    }
  }

  const startReplacingFileWithUrl = () => {
    setExternalURL('')
    setKeepURL(true)
    setErrors([])
    setReplacementFile(undefined)
    setReplacingFileWithUrl(true)
  }

  const resetButton = () => {
    return (
      //todo convert to modal
      <>
        <Button
          className='btn danger'
          onClick={() =>
            resetEditor(
              { type: config.type, visualizationType: config.visualizationType } as Visualization,
              'Resetting will remove your data and settings. Do you want to continue?'
            )
          }
        >
          Clear
          <CloseIcon />
        </Button>
        {/* DEV-851 link to replace file should pop file dialog */}
        {config.dataFileSourceType === 'file' && (
          <>
            <div className='link link-replace' {...getRootProps2()}>
              <input {...getInputProps2()} />
              <p>
                <span>or replace file</span>
              </p>
            </div>
            <div className='link link-replace'>
              <p>
                <span
                  role='button'
                  tabIndex={0}
                  onClick={startReplacingFileWithUrl}
                  onKeyDown={event => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault()
                      startReplacingFileWithUrl()
                    }
                  }}
                >
                  or replace with URL
                </span>
              </p>
            </div>
          </>
        )}
      </>
    )
  }

  const setGlobalDatasetProp = (datasetKey, prop, value) => {
    let newDatasets = { ...config.datasets }

    if (value === true) {
      Object.keys(newDatasets).forEach(key => {
        const match = key === datasetKey
        newDatasets[key][prop] = match
      })
    } else {
      newDatasets[datasetKey][prop] = value
    }

    setConfig({ ...config, datasets: newDatasets })
  }

  const removeDataset = datasetKey => {
    const datasetKeys = Object.keys(config.datasets).filter(key => key !== datasetKey)
    setEditingDataset(undefined)
    if (!datasetKeys.length) setAddingDataset(true)
    dispatch({ type: 'DELETE_DASHBOARD_DATASET', payload: { datasetKey } })
  }

  const downloadCSV = (data: Array<Record<string, unknown>>, filename: string) => {
    // Normalize filename: strip query/hash, remove path, replace extension with .csv
    let baseName = filename || ''

    const queryIndex = baseName.indexOf('?')
    const hashIndex = baseName.indexOf('#')
    const cutoffIndex = queryIndex === -1 ? hashIndex : hashIndex === -1 ? queryIndex : Math.min(queryIndex, hashIndex)
    if (cutoffIndex !== -1) {
      baseName = baseName.substring(0, cutoffIndex)
    }

    const lastSlash = Math.max(baseName.lastIndexOf('/'), baseName.lastIndexOf('\\'))
    if (lastSlash !== -1) {
      baseName = baseName.substring(lastSlash + 1)
    }

    const lastDot = baseName.lastIndexOf('.')
    if (lastDot > 0) {
      baseName = baseName.substring(0, lastDot)
    }

    if (!baseName) {
      baseName = 'data'
    }

    const name = `${baseName}.csv`
    const blob = new Blob(['\uFEFF' + csvFormat(data)], { type: 'text/csv;charset=utf-8;' })
    // @ts-ignore
    if (typeof window.navigator.msSaveBlob === 'function') {
      // @ts-ignore
      navigator.msSaveBlob(blob, name)
    } else {
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = name
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      URL.revokeObjectURL(url)
    }
  }

  const updateDataFromVegaConfig = pastedConfig => {
    const vegaConfig = parseVegaConfig(JSON.parse(pastedConfig))
    const newData = extractCoveData(vegaConfig)
    let newConfig = {
      ...config,
      data: newData
    }
    loadedVegaConfigData(newConfig)
    setConfig(newConfig)
  }

  const updateDataFromVegaData = (vegaData, fileSource, fileSourceType) => {
    const newData = extractCoveData(updateVegaData(config.vegaConfig, vegaData))
    let newConfig = {
      ...config,
      dataFileName: fileSource,
      dataFileSourceType: fileSourceType,
      dataUrl: fileSourceType === 'url' ? fileSource : null,
      data: newData
    }
    loadedVegaConfigData(newConfig)
    setConfig(markFileToUrlConversion(newConfig, config, newConfig))
  }

  let configureData,
    readyToConfigure: boolean | Object[] = false

  if (config.type === 'dashboard') {
    readyToConfigure = Object.keys(config.datasets).length > 0
  } else {
    configureData = config

    readyToConfigure =
      !!config.formattedData || (config.data && config.dataDescription && transform.autoStandardize(config.data))
  }

  if (
    (['Sankey', 'Network'].includes(config.visualizationType) && config.data) ||
    (config.visualizationType === 'Dendrogram' && Array.isArray(config.data) && config.data.length > 0)
  ) {
    readyToConfigure = true
  }

  // Box plots skip the data description steps.
  // If we have data and the visualizations is a box plot proceed...
  if ((config.visualizationType === 'Box Plot' && config.data) || config.visualizationType === 'Scatter Plot') {
    readyToConfigure = true
  }

  const urlFilters = (
    <>
      {config.filters &&
        config.filters.map((filter, i) =>
          filter.type !== 'url' ? (
            <></>
          ) : (
            <fieldset key={filter.key} className='edit-block url-filters-block'>
              <button
                onClick={e => {
                  let newFilters = [...config.filters]
                  newFilters.splice(i, 1)
                  setConfig({ ...config, filters: newFilters, runtimeDataUrl: undefined })
                }}
              >
                Remove
              </button>
              <label>
                <span className='edit-label column-heading'>
                  Label
                  <Tooltip style={{ textTransform: 'none' }}>
                    <Tooltip.Target>
                      <Icon display='question' />
                    </Tooltip.Target>
                    <Tooltip.Content>
                      <p style={{ padding: '0.5rem' }}>The label that will appear above the dropdown filter.</p>
                    </Tooltip.Content>
                  </Tooltip>
                </span>{' '}
                <input
                  type='text'
                  defaultValue={filter.label}
                  onChange={e => {
                    let newFilters = [...config.filters]
                    newFilters[i].label = e.target.value
                    setConfig({ ...config, filters: newFilters })
                  }}
                />
              </label>
              <label>
                <span className='edit-label column-heading'>
                  Query string parameter
                  <Tooltip style={{ textTransform: 'none' }}>
                    <Tooltip.Target>
                      <Icon display='question' />
                    </Tooltip.Target>
                    <Tooltip.Content>
                      <p style={{ padding: '0.5rem' }}>
                        Name of the query string parameter that will be appended to the URL above with the values
                        provided below.
                      </p>
                    </Tooltip.Content>
                  </Tooltip>
                </span>{' '}
                <input
                  type='text'
                  defaultValue={filter.queryParameter}
                  onChange={e => {
                    let newFilters = [...config.filters]
                    newFilters[i].queryParameter = e.target.value
                    setConfig({ ...config, filters: newFilters })
                  }}
                />
              </label>
              <label>
                <span className='edit-label column-heading'>Values</span>{' '}
              </label>
              <ul className='value-list'>
                {filter.orderedValues &&
                  filter.orderedValues.map((value, valueIndex) => (
                    <li>
                      {value}
                      <input
                        type='text'
                        placeholder='Enter value display name here'
                        value={filter.labels ? filter.labels[value] : undefined}
                        className='url-value-label'
                        onChange={e => {
                          let newFilters = [...config.filters]

                          newFilters[i].labels = newFilters[i].labels || {}
                          newFilters[i].labels[value] = e.target.value

                          setConfig({ ...config, filters: newFilters })
                        }}
                      />
                      <button
                        onClick={() => {
                          let newFilters = [...config.filters]

                          if (newFilters[i].labels) {
                            delete newFilters[i].labels[newFilters[i].orderedValues[valueIndex]]
                          }

                          newFilters[i].orderedValues.splice(valueIndex, 1)
                          setConfig({ ...config, filters: newFilters })
                        }}
                      >
                        X
                      </button>
                    </li>
                  ))}
              </ul>
              <form
                onSubmit={e => {
                  e.preventDefault()
                  if (
                    !config.filters[i].orderedValues ||
                    config.filters[i].orderedValues.indexOf(e.target[0].value) === -1
                  ) {
                    let newFilters = [...config.filters]
                    newFilters[i].orderedValues = newFilters[i].orderedValues || []
                    newFilters[i].orderedValues.push(e.target[0].value)
                    newFilters[i].values = newFilters[i].orderedValues
                    if (!newFilters[i].active) newFilters[i].active = e.target[0].value
                    e.target[0].value = ''
                    setConfig({ ...config, filters: newFilters })
                  }
                }}
              >
                <input type='text' placeholder='Enter new value name here' />{' '}
                <button type='submit' style={{ marginTop: '1em' }}>
                  Add New Value
                </button>
              </form>
            </fieldset>
          )
        )}
      <Button
        className='btn full-width btn-primary'
        onClick={() => {
          const urlFilter = createVizFilter({ type: 'url' })
          setConfig({
            ...config,
            filters: config.filters
              ? [...config.filters, { ...urlFilter, key: urlFilter.id }]
              : [{ ...urlFilter, key: urlFilter.id }]
          })
        }}
      >
        Add New URL Filter
      </Button>
    </>
  )

  const showDataDesigner = !['Box Plot', 'Scatter Plot', 'Sankey', 'Network', 'Dendrogram'].includes(
    config?.visualizationType
  )
  const comparisonData = config.data?.length ? standaloneRawData.current || config.data : config.data
  const showDataComparison =
    config.type !== 'dashboard' &&
    !config.vegaType &&
    showDataDesigner &&
    config.visualizationType !== 'Forest Plot' &&
    Array.isArray(comparisonData) &&
    comparisonData.length > 0

  return (
    <>
      <ColumnRemapModal
        isShown={Boolean(pendingReplacement)}
        status={pendingReplacement?.status || 'mapping'}
        rawRequiredColumns={pendingReplacement?.rawRequiredColumns || []}
        rawAvailableColumns={pendingReplacement?.rawAvailableColumns || []}
        rawMapping={pendingReplacement?.rawMapping || {}}
        transformedRequiredColumns={pendingReplacement?.transformedRequiredColumns || []}
        transformedAvailableColumns={pendingReplacement?.transformedAvailableColumns || []}
        transformedMapping={pendingReplacement?.transformedMapping || {}}
        replacementCount={pendingReplacement?.replacementCount}
        canApply={Boolean(pendingReplacement?.readyToApply)}
        conflicts={pendingReplacement?.conflicts || []}
        onRawMappingChange={mapping => {
          if (!pendingReplacement) return
          setPendingReplacement(evaluateRemapMappings(pendingReplacement, mapping, {}))
        }}
        onTransformedMappingChange={mapping => {
          if (!pendingReplacement) return
          setPendingReplacement(evaluateRemapMappings(pendingReplacement, pendingReplacement.rawMapping, mapping))
        }}
        onApply={() => pendingReplacement?.readyToApply && commitReplacement(pendingReplacement)}
        onCancel={() => setPendingReplacement(undefined)}
      />
      <div className='left-col'>
        {config.type === 'dashboard' && Object.keys(config.datasets).length > 0 && (
          <>
            <div className='heading-3'>Data Sources</div>
            <table>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Size</th>
                  <th>Type</th>
                  <th colSpan={4}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {Object.keys(config.datasets).map(
                  datasetKey =>
                    config.datasets[datasetKey].dataFileName && (
                      <tr key={`tr-${datasetKey}`}>
                        <td>{getDatasetDisplayLabel(datasetKey, config.datasets)}</td>
                        <td className='p-1'>{displaySize(config.datasets[datasetKey].dataFileSize)}</td>
                        <td className='p-1'>{config.datasets[datasetKey].dataFileFormat}</td>
                        <td>
                          <Button
                            variant='link'
                            className='p-1'
                            onClick={() => setGlobalDatasetProp(datasetKey, 'preview', true)}
                          >
                            Preview
                          </Button>
                        </td>
                        <td>
                          <button
                            className='btn btn-link p-1'
                            disabled={!config.datasets[datasetKey].data?.length}
                            onClick={() =>
                              downloadCSV(
                                config.datasets[datasetKey].data,
                                config.datasets[datasetKey].dataFileName || datasetKey
                              )
                            }
                          >
                            Download
                          </button>
                        </td>
                        <td>
                          <Button
                            variant='link'
                            className='p-1'
                            onClick={() => {
                              if (editingDataset === datasetKey) {
                                setEditingDataset(undefined)
                                setExternalURL('')
                                setKeepURL(false)
                              } else {
                                setEditingDataset(datasetKey)
                                if (config.datasets[datasetKey].dataFileSourceType === 'url') {
                                  setExternalURL(
                                    config.datasets[datasetKey].dataUrl || config.datasets[datasetKey].dataFileName
                                  )
                                  setKeepURL(!!config.datasets[datasetKey].dataUrl)
                                }
                              }
                            }}
                          >
                            Edit
                          </Button>
                        </td>
                        <td>
                          <Button variant='danger' onClick={() => removeDataset(datasetKey)}>
                            X
                          </Button>
                        </td>
                      </tr>
                    )
                )}
              </tbody>
            </table>
          </>
        )}

        {configureData?.data?.length > 0 && (
          <>
            {config.type !== 'dashboard' && !config.vegaType && (
              <>
                <div className='heading-3'>Data Source</div>
                <div className='file-loaded-area'>
                  {(config.dataFileSourceType === 'file' || !config.dataFileSourceType) && (
                    <>
                      <div className='data-source-options'>
                        <div
                          className={
                            isDragActive2
                              ? 'drag-active cdcdataviz-file-selector loaded-file'
                              : 'cdcdataviz-file-selector loaded-file'
                          }
                          {...getRootProps2()}
                        >
                          <input {...getInputProps2()} />
                          {isDragActive2 ? (
                            <p>Drop file here</p>
                          ) : (
                            <p>
                              <FileUploadIcon /> <span>{config.dataFileName ?? 'Replace data file'}</span>
                            </p>
                          )}
                        </div>
                        <div>{resetButton()}</div>
                        {config.data?.length > 0 && (
                          <button
                            className='btn btn-link p-1'
                            onClick={() => downloadCSV(config.data, config.dataFileName || 'data')}
                          >
                            Download CSV
                          </button>
                        )}
                      </div>
                      {replacingFileWithUrl && (
                        <div className='replace-with-url'>
                          <div className='heading-3'>Replace with URL</div>
                          {loadDataFromUrl(() => {
                            setExternalURL(config.dataUrl || '')
                            setKeepURL(!!config.dataUrl)
                            setErrors([])
                            setReplacingFileWithUrl(false)
                          })}
                          {renderErrors()}
                        </div>
                      )}
                    </>
                  )}

                  {config.dataFileSourceType === 'url' && (
                    <>
                      <div className='url-source-options'>
                        <div>{loadDataFromUrl()}</div>
                        <div>{resetButton()}</div>
                        {config.data?.length > 0 && (
                          <button
                            className='btn btn-link p-1'
                            onClick={() => downloadCSV(config.data, config.dataFileName || 'data')}
                          >
                            Download CSV
                          </button>
                        )}
                      </div>
                      {renderErrors()}
                      {config.dataUrl && (config.type === 'chart' || config.type === 'map') && urlFilters}
                    </>
                  )}
                </div>
              </>
            )}

            {config.vegaType && (
              <>
                <div className='heading-3'>Update Dataset</div>
                <Tabs startingTab={0}>
                  <TabPane title='Update with Vega config' icon={<FileUploadIcon className='inline-icon' />}>
                    <div>
                      <label htmlFor='uploadConfig'>Paste full Vega configuration JSON:</label>

                      <textarea
                        id='pasteConfig'
                        className='w-100 mb-2'
                        onChange={e => setPastedConfig(e.target.value)}
                        placeholder='{ }'
                      />
                      <div className='mb-3 d-flex justify-content-end'>
                        <Button
                          variant='primary'
                          className='px-4'
                          type='submit'
                          id='load-data'
                          disabled={!pastedConfig}
                          onClick={() => updateDataFromVegaConfig(pastedConfig)}
                        >
                          Save & Load
                        </Button>
                      </div>
                    </div>
                  </TabPane>
                  <TabPane title='Update with JSON data' icon={<LinkIcon className='inline-icon' />}>
                    <div>
                      To change this chart to use a JSON file as its data source, the file should be formatted like this
                      sample:
                      <pre style={{ backgroundColor: '#f2f2f2', fontFamily: 'monospace' }}>
                        {getSampleVegaJson(config.vegaConfig)}
                      </pre>
                    </div>
                    <div>&nbsp;</div>
                    <div>Upload JSON file:</div>
                    <div className='data-source-options'>
                      <div
                        className={
                          isDragActive2
                            ? 'drag-active cdcdataviz-file-selector loaded-file'
                            : 'cdcdataviz-file-selector loaded-file'
                        }
                        {...getRootProps2()}
                      >
                        <input {...getInputProps2()} />
                        {isDragActive2 ? (
                          <p>Drop file here</p>
                        ) : (
                          <p>
                            <FileUploadIcon /> <span>{config.dataFileName ?? 'Replace data file'}</span>
                          </p>
                        )}
                      </div>
                      <div className='link link-replace' {...getRootProps2()}>
                        <input {...getInputProps2()} />
                        <p>
                          <span>Replace file</span>
                        </p>
                      </div>
                    </div>

                    <label htmlFor='external-datas' className='col-12 mt-2'>
                      <span>Or connect chart to URL:</span>
                      <textarea
                        id='external-datas'
                        className='form-control'
                        placeholder='e.g., https://data.cdc.gov/resources/file.json'
                        aria-label='Load data from external URL'
                        aria-describedby='load-data'
                        rows={2}
                        value={externalURL}
                        onChange={e => setExternalURL(e.target.value)}
                      />
                    </label>
                    <div className='d-flex justify-content-end mt-2 mb-3'>
                      <Button
                        variant='primary'
                        className='px-4'
                        type='submit'
                        id='load-data'
                        disabled={urlLoadDisabled}
                        onClick={() => loadData(null, externalURL, editingDataset)}
                      >
                        Save & Load
                      </Button>
                    </div>
                  </TabPane>
                </Tabs>
              </>
            )}

            {showDataDesigner && (
              <DataDesigner
                visualizationKey={null}
                configureData={configureData}
                updateDescriptionProp={(key, value) => updateDescriptionProp(configureData.dataFileName, key, value)}
                config={config}
                setConfig={setConfig}
              />
            )}
          </>
        )}

        {(editingDataset || addingDataset) && ( // dataFileSourceType needs to be checked here since earlier versions did not track this state
          <div className='load-data-area'>
            <div className='heading-3'>
              {editingDataset ? `Editing ${getDatasetDisplayLabel(editingDataset, config.datasets)}` : 'Add Dataset'}
            </div>
            {editingDataset ? (
              config.datasets[editingDataset].dataFileSourceType === 'url' ? (
                <TabPane title='Load from URL' icon={<LinkIcon className='inline-icon' />}>
                  {loadDataFromUrl()}
                </TabPane>
              ) : replacingFileWithUrl ? (
                <TabPane title='Load from URL' icon={<LinkIcon className='inline-icon' />}>
                  {loadDataFromUrl(() => {
                    setExternalURL('')
                    setKeepURL(false)
                    setErrors([])
                    setReplacingFileWithUrl(false)
                  })}
                </TabPane>
              ) : (
                renderFileDatasetLabelEditor()
              )
            ) : (
              <Tabs startingTab={0}>
                <TabPane title='Upload File' icon={<FileUploadIcon className='inline-icon' />}>
                  {sharepath && <p className='alert--info'>The share path set for this website is: {sharepath}</p>}
                  <div
                    className={isDragActive ? 'drag-active cdcdataviz-file-selector' : 'cdcdataviz-file-selector'}
                    {...getRootProps()}
                  >
                    <input {...getInputProps()} />
                    {isDragActive ? (
                      <p>Drop file here</p>
                    ) : (
                      <p>
                        Drag file to this area, or <span>select a file</span>.
                      </p>
                    )}
                  </div>
                  <p className='footnote'>
                    Supported file types: {Object.keys(supportedDataTypes).join(', ')}. Maximum file size {maxFileSize}
                    MB.
                  </p>
                </TabPane>
                <TabPane title='Load from URL' icon={<LinkIcon className='inline-icon' />}>
                  {loadDataFromUrl()}
                </TabPane>
              </Tabs>
            )}
            {renderErrors()}

            {/* prettier-ignore */}
            <SampleDataContext.Provider value={{ loadData, editingDataset, config }}>
              <SampleData.Buttons />
            </SampleDataContext.Provider>
          </div>
        )}

        {config.type === 'dashboard' && !addingDataset && (
          <div className='mt-2'>
            <Button variant='primary' onClick={() => setAddingDataset(true)}>
              + Add More Files
            </Button>
          </div>
        )}

        {readyToConfigure && (
          <div className='mt-2'>
            <Button variant='primary' onClick={() => dispatch({ type: 'EDITOR_SET_GLOBALACTIVE', payload: 2 })}>
              Configure your visualization
            </Button>
          </div>
        )}

        <a
          href='https://www.cdc.gov/cove/data-toolkit/index.html'
          target='_blank'
          rel='noopener noreferrer'
          className='guidance-link'
        >
          <div>
            <h3>Get Help</h3>
            <p>Documentation and examples on formatting data and configuring visualizations.</p>
          </div>
        </a>
      </div>
      <div className='right-col'>
        <DataPreviewPanel data={comparisonData} formattedData={config.formattedData} eligible={showDataComparison}>
          <PreviewDataTable />
        </DataPreviewPanel>
      </div>
    </>
  )
}

export default DataImport
