import { useGlobalContext } from '@cdc/core/components/GlobalContext'
import DataDesigner from '@cdc/core/components/managers/DataDesigner'
import DataPreviewTable from '@cdc/core/components/managers/DataPreviewTable'
import DataPreviewPanel, { type DataPreviewTab } from '@cdc/core/components/managers/DataPreviewPanel'
import { useContext, useId, useMemo, useState } from 'react'
import { DashboardContext, DashboardDispatchContext } from '../DashboardContext'
import Modal from '@cdc/core/components/ui/Modal'
import Button from '@cdc/core/components/elements/Button'
import Loader from '@cdc/core/components/Loader'
import { CheckBox, Select } from '@cdc/core/components/EditorPanel/Inputs'
import Tooltip from '@cdc/core/components/ui/Tooltip'
import fetchRemoteData from '@cdc/core/helpers/fetchRemoteData'
import DataTransform from '@cdc/core/helpers/DataTransform'
import { ConfigureData } from '@cdc/core/types/ConfigureData'
import { DEFAULT_DATA_LAYOUT } from '@cdc/core/types/DataDescription'
import Icon from '@cdc/core/components/ui/Icon'
import { getColumnWidgetKeys, rowHasWidgetStack } from '../helpers/dashboardColumnWidgets'
import { getDatasetDisplayLabel } from '@cdc/core/helpers/dashboardDatasetLabels'

import './data-designer-modal.css'

type DataDesignerModalProps = {
  rowIndex: number
  vizKey?: string
}

export const DataDesignerModal: React.FC<DataDesignerModalProps> = ({ vizKey, rowIndex }) => {
  const { config, data: loadedDatasets } = useContext(DashboardContext)
  const { overlay } = useGlobalContext()
  const id = useId()
  const transform = new DataTransform()
  const dispatch = useContext(DashboardDispatchContext)
  const row = config.rows[rowIndex]
  const [canContinue, setCanContinue] = useState(false)
  const [useRow, setUseRow] = useState(!vizKey)
  const hasStack = rowHasWidgetStack(row)
  const [multiViz, setMultiViz] = useState(!!row.multiVizColumn)
  const [errorMessage, setErrorMessage] = useState('')
  const [loadingAPIData, setLoadingAPIData] = useState(false)
  const [activeTab, setActiveTab] = useState<DataPreviewTab>('preview')
  const [showPreview, setShowPreview] = useState(false)
  const [defaultsSelected, setDefaultsSelected] = useState(false)

  const isUpdatingVisualization = useMemo(() => {
    return !!vizKey && !useRow
  }, [vizKey, useRow])

  const configureData = useMemo(() => {
    let baseConfig
    if (isUpdatingVisualization) {
      baseConfig = config.visualizations[vizKey]
    } else {
      baseConfig = config.rows[rowIndex]
    }

    // Directly attach data from datasets
    const data = baseConfig?.dataKey ? config.datasets[baseConfig.dataKey]?.data : undefined

    return {
      ...baseConfig,
      data
    }
  }, [config.visualizations, config.datasets, config.rows, rowIndex, isUpdatingVisualization])

  const fetchData = async datasetKey => {
    const { data, dataUrl } = config.datasets[datasetKey]
    if (!dataUrl) return data
    let newData = data
    const noCachedData = dataUrl && !data
    const dataSetChanged = datasetKey !== configureData.dataKey
    setErrorMessage('')
    if (dataSetChanged || noCachedData) {
      setLoadingAPIData(true)
      try {
        const result = await fetchRemoteData(dataUrl)
        newData = transform.autoStandardize(result.data)
      } catch (e) {
        setErrorMessage('There was an issue loading the data source. Please check the datasource URL and try again.')
      }

      setLoadingAPIData(false)
    }
    return newData
  }

  const updateConfigureData = (newConfigureData: Partial<ConfigureData>) => {
    if (isUpdatingVisualization) {
      dispatch({ type: 'UPDATE_VISUALIZATION', payload: { vizKey, configureData: newConfigureData } })
    } else {
      dispatch({ type: 'UPDATE_ROW', payload: { rowIndex, rowData: newConfigureData } })
    }
  }

  const removeDatasetsFromVisualizations = () => {
    const columnVisualizations = config.rows[rowIndex].columns.flatMap(column => getColumnWidgetKeys(column))
    columnVisualizations.forEach(currentVisualizationKey => {
      dispatch({ type: 'RESET_VISUALIZATION', payload: { vizKey: currentVisualizationKey } })
    })
  }

  const changeDataset = async ({ target: { value } }) => {
    setDefaultsSelected(false)
    if (!isUpdatingVisualization) removeDatasetsFromVisualizations()
    const newData = value ? await fetchData(value) : undefined
    const dataDescription = value ? { ...DEFAULT_DATA_LAYOUT } : undefined
    const newConfigureData = {
      dataDescription,
      formattedData: newData ? transform.developerStandardize(newData, dataDescription) : undefined,
      dataKey: value,
      data: newData
    } as ConfigureData
    updateConfigureData(newConfigureData)
    setDefaultsSelected(Boolean(newData?.length))
    setCanContinue(Boolean(newData?.length))
  }

  const updateDescriptionProp = async (key, value) => {
    setDefaultsSelected(false)
    const datasetKey = configureData.dataKey
    const newData = configureData.data || (await fetchData(datasetKey))

    const layout = transform.updateDataLayout(newData, configureData.dataDescription, { [key]: value })
    updateConfigureData({ data: newData, ...layout })
    setCanContinue(true)
  }

  const setMultiVizColumn = (column: string) => {
    if (column !== '' && !hasStack) {
      dispatch({ type: 'UPDATE_ROW', payload: { rowIndex, rowData: { multiVizColumn: column } } })
      setCanContinue(true)
    }
  }

  const updateMultiViz = (enabled: boolean) => {
    if (enabled && hasStack) return
    setMultiViz(enabled)
    if (!enabled && (row.multiVizColumn || row.expandCollapseAllButtons)) {
      dispatch({
        type: 'UPDATE_ROW',
        payload: { rowIndex, rowData: { multiVizColumn: undefined, expandCollapseAllButtons: false } }
      })
      setCanContinue(true)
    }
  }

  const setExpandCollapseAllButtons = (selection: boolean) => {
    dispatch({ type: 'UPDATE_ROW', payload: { rowIndex, rowData: { expandCollapseAllButtons: selection } } })
    setCanContinue(true)
  }

  const sourceData = configureData.data ?? loadedDatasets?.[configureData.dataKey]
  const previewSource = Array.isArray(sourceData) ? sourceData : undefined
  const formattedPreview =
    showPreview && activeTab === 'comparison' && configureData.dataKey
      ? configureData.formattedData ??
        (previewSource?.length && configureData.dataDescription
          ? transform.developerStandardize(previewSource, configureData.dataDescription)
          : undefined)
      : undefined
  const datasetStatus = loadingAPIData
    ? 'Loading dataset…'
    : !configureData.dataKey
    ? 'Select a dataset to show the data settings.'
    : useRow
    ? 'Data layout and row-wide settings are available below.'
    : 'Data layout settings for this widget are available below.'

  return (
    <div className='dashboard-data-designer-modal' role='dialog' aria-labelledby={`${id}-heading`}>
      <Modal>
        <Modal.Header>
          <h2 id={`${id}-heading`}>{useRow ? 'Configure row data' : 'Configure widget data'}</h2>
          <Button
            id={`${id}-preview-toggle`}
            variant='light'
            size='sm'
            type='button'
            flexCenter
            aria-expanded={showPreview}
            aria-controls={`${id}-preview-pane`}
            onClick={() => setShowPreview(visible => !visible)}
          >
            <span className='dashboard-data-designer-modal__sidebar-icon' aria-hidden='true' />
            {showPreview ? 'Hide preview' : 'Show preview'}
          </Button>
        </Modal.Header>
        <Modal.Content>
          <div className='dashboard-data-designer-modal__workspace' data-preview-open={showPreview}>
            {loadingAPIData && <Loader fullScreen />}
            <div className='dashboard-data-designer-modal__settings'>
              <div className='dataset-selector-container'>
                <Select
                  id={`${id}-dataset`}
                  fieldName='dataKey'
                  label='Select a dataset'
                  initial='Select a dataset'
                  options={Object.keys(config.datasets ?? {}).map(datasetKey => ({
                    value: datasetKey,
                    label: getDatasetDisplayLabel(datasetKey, config.datasets)
                  }))}
                  value={configureData.dataKey || ''}
                  onChange={changeDataset}
                />
                <p className='dashboard-data-designer-modal__dataset-status' role='status'>
                  {datasetStatus}
                </p>
                {vizKey && (
                  <>
                    <div className='dashboard-data-designer-modal__checkbox'>
                      <CheckBox
                        id={`${id}-apply-to-row`}
                        fieldName='applyToRow'
                        label='Apply to row'
                        aria-describedby={`${id}-apply-to-row-help`}
                        value={useRow}
                        updateField={(section, subsection, fieldName, value) => {
                          setUseRow(value)
                          setDefaultsSelected(false)
                        }}
                      />
                    </div>
                    <p id={`${id}-apply-to-row-help`} className='dashboard-data-designer-modal__field-help'>
                      Use the same data settings for every widget in this row.
                    </p>
                  </>
                )}
              </div>
              {errorMessage && <p className='text-danger'>{errorMessage}</p>}
              {configureData.dataKey && (
                <DataDesigner
                  defaultsSelected={defaultsSelected}
                  onDismissDefaults={() => setDefaultsSelected(false)}
                  {...{
                    configureData,
                    visualizationKey: vizKey,
                    updateDescriptionProp
                  }}
                />
              )}
              {useRow && !!configureData.dataKey && (
                <>
                  <div className='dashboard-data-designer-modal__checkbox'>
                    <CheckBox
                      id={`${id}-configure-multiple-visualizations`}
                      fieldName='configureMultipleVisualizations'
                      label='Configure Multiple Visualizations'
                      disabled={hasStack && !multiViz}
                      value={multiViz}
                      tooltip={
                        <Tooltip style={{ textTransform: 'none' }}>
                          <Tooltip.Target>
                            <Icon display='question' style={{ marginLeft: '0.5rem' }} />
                          </Tooltip.Target>
                          <Tooltip.Content>
                            <p>
                              {hasStack
                                ? 'Keep at most one visualization per column to configure multiple visualizations.'
                                : 'You can select a column where for each unique value in the column the configuration for the row will be repeated in to the data preview.'}
                            </p>
                          </Tooltip.Content>
                        </Tooltip>
                      }
                      updateField={(section, subsection, fieldName, value) => updateMultiViz(value)}
                    />
                  </div>
                  {multiViz && (
                    <>
                      <div className='dashboard-data-designer-modal__checkbox'>
                        <CheckBox
                          id={`${id}-expand-collapse-all`}
                          fieldName='expandCollapseAllButtons'
                          label='Add Expand/Collapse All buttons'
                          value={row.expandCollapseAllButtons ?? false}
                          updateField={(section, subsection, fieldName, value) => setExpandCollapseAllButtons(value)}
                        />
                      </div>
                      <Select
                        options={Object.keys(
                          row.data?.[0] ||
                            configureData.data?.[0] ||
                            config.datasets[configureData.dataKey]?.data?.[0] ||
                            {}
                        )}
                        value={row.multiVizColumn || ''}
                        label='Multi-Visualization Column'
                        initial='--Select--'
                        updateField={(section, subsection, fieldName, value) => setMultiVizColumn(value)}
                        required
                      />
                    </>
                  )}
                </>
              )}
            </div>
            <aside
              id={`${id}-preview-pane`}
              className='dashboard-data-designer-modal__preview'
              aria-label='Data preview panel'
              hidden={!showPreview}
              onKeyDown={event => {
                if (event.key !== 'Escape' || event.defaultPrevented) return
                event.stopPropagation()
                setShowPreview(false)
                document.getElementById(`${id}-preview-toggle`)?.focus()
              }}
            >
              <DataPreviewPanel
                activeTab={activeTab}
                onTabChange={setActiveTab}
                data={previewSource}
                formattedData={formattedPreview}
                dataDescription={configureData.dataDescription}
                sampleLabels={{ original: 'Original rows', formatted: 'Formatted rows' }}
                emptyMessage={
                  configureData.dataKey
                    ? 'No source rows are available to preview.'
                    : 'Select a dataset to preview its data.'
                }
                formattingHint='The formatted preview appears when the data configuration produces rows.'
              >
                {showPreview && previewSource?.length ? (
                  <DataPreviewTable key={configureData.dataKey} data={previewSource} label='Original rows' />
                ) : null}
              </DataPreviewPanel>
            </aside>
          </div>
        </Modal.Content>
        {canContinue && configureData.dataKey && !(useRow && multiViz && !row.multiVizColumn) && (
          <Modal.Footer>
            <Button variant='primary' onClick={() => overlay?.actions.toggleOverlay()}>
              Continue
            </Button>
          </Modal.Footer>
        )}
      </Modal>
    </div>
  )
}
