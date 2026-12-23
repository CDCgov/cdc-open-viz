import { useGlobalContext } from '@cdc/core/components/GlobalContext'
import DataComparisonSample from '@cdc/core/components/managers/DataComparisonSample'
import DataDesigner from '@cdc/core/components/managers/DataDesigner'
import { useContext, useId, useMemo, useRef, useState } from 'react'
import { DashboardContext, DashboardDispatchContext } from '../DashboardContext'
import Modal from '@cdc/core/components/ui/Modal'
import Button from '@cdc/core/components/elements/Button'
import Loader from '@cdc/core/components/Loader'
import { CheckBox, Select } from '@cdc/core/components/EditorPanel/Inputs'
import Tooltip from '@cdc/core/components/ui/Tooltip'
import fetchRemoteData from '@cdc/core/helpers/fetchRemoteData'
import DataTransform from '@cdc/core/helpers/DataTransform'
import { ConfigureData } from '@cdc/core/types/ConfigureData'
import Icon from '@cdc/core/components/ui/Icon'
import { getColumnWidgetKeys } from '../helpers/dashboardColumnWidgets'
import { getDatasetDisplayLabel } from '@cdc/core/helpers/dashboardDatasetLabels'
import { getMissingColumnRoles } from '@cdc/core/helpers/getColumnRoleConfigurationIssue'

import './data-designer-modal.css'

const dataTabs = [
  { id: 'configure', label: 'Configure Data' },
  { id: 'original', label: 'Original Data' },
  { id: 'formatted', label: 'Formatted Data' }
] as const
type DataTab = (typeof dataTabs)[number]['id']

type DataDesignerModalProps = {
  rowIndex: number
  vizKey?: string
}

export const DataDesignerModal: React.FC<DataDesignerModalProps> = ({ vizKey, rowIndex }) => {
  const { config, data: loadedDatasets } = useContext(DashboardContext)
  const { overlay } = useGlobalContext()
  const id = useId()
  const modalRef = useRef<HTMLDivElement>(null)
  const transform = new DataTransform()
  const dispatch = useContext(DashboardDispatchContext)
  const row = config.rows[rowIndex]
  const [canContinue, setCanContinue] = useState(false)
  const [useRow, setUseRow] = useState(!vizKey)
  const [multiViz, setMultiViz] = useState(!!row.multiVizColumn)
  const [errorMessage, setErrorMessage] = useState('')
  const [loadingAPIData, setLoadingAPIData] = useState(false)
  const [activeTab, setActiveTab] = useState<DataTab>('configure')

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
    if (!isUpdatingVisualization) removeDatasetsFromVisualizations()
    const newData = value === '' ? {} : await fetchData(value)
    const newConfigureData = {
      dataDescription: {
        horizontal: false
      },
      formattedData: undefined,
      dataKey: value,
      data: newData
    } as ConfigureData
    updateConfigureData(newConfigureData)
  }

  const updateDescriptionProp = async (key, value) => {
    const datasetKey = configureData.dataKey
    const newData = configureData.data || (await fetchData(datasetKey))

    const dataDescription = { ...configureData.dataDescription, [key]: value }

    const newConfigureData = {
      data: newData,
      dataDescription,
      formattedData: transform.developerStandardize(newData, dataDescription)
    }

    updateConfigureData(newConfigureData)
    setCanContinue(true)
  }

  const setMultiVizColumn = (column: string) => {
    if (column !== '') {
      dispatch({ type: 'UPDATE_ROW', payload: { rowIndex, rowData: { multiVizColumn: column } } })
      setCanContinue(true)
    }
  }

  const updateMultiViz = (enabled: boolean) => {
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

  const selectTab = (tab: DataTab) => {
    setActiveTab(tab)
    modalRef.current?.querySelector('.cove-modal__content')?.scrollTo(0, 0)
  }

  const previewSource = configureData.data ?? loadedDatasets?.[configureData.dataKey]
  const formattedPreview =
    activeTab === 'formatted' && configureData.dataKey
      ? configureData.formattedData ??
        (previewSource?.length && configureData.dataDescription
          ? transform.developerStandardize(previewSource, configureData.dataDescription)
          : undefined)
      : undefined
  const missingRoles = getMissingColumnRoles(configureData.dataDescription)
  const datasetStatus = loadingAPIData
    ? 'Loading dataset…'
    : !configureData.dataKey
    ? 'Select a dataset to show the data settings.'
    : useRow
    ? 'Data layout and row-wide settings are available below.'
    : 'Data layout settings for this widget are available below.'

  return (
    <div ref={modalRef} className='dashboard-data-designer-modal' role='dialog' aria-labelledby={`${id}-heading`}>
      <Modal>
        <Modal.Header>
          <h2 id={`${id}-heading`}>{useRow ? 'Configure row data' : 'Configure widget data'}</h2>
          <div className='dashboard-data-designer-modal__tabs' role='tablist' aria-label='Dashboard data configuration'>
            {dataTabs.map(({ id: tab, label }, index) => (
              <button
                key={tab}
                type='button'
                role='tab'
                id={`${id}-${tab}-tab`}
                aria-controls={`${id}-${tab}-panel`}
                aria-selected={activeTab === tab}
                tabIndex={activeTab === tab ? 0 : -1}
                onClick={() => selectTab(tab)}
                onKeyDown={event => {
                  if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
                  event.preventDefault()
                  const lastTabIndex = dataTabs.length - 1
                  let nextIndex = index
                  if (event.key === 'Home') nextIndex = 0
                  else if (event.key === 'End') nextIndex = lastTabIndex
                  else if (event.key === 'ArrowLeft') nextIndex = index === 0 ? lastTabIndex : index - 1
                  else nextIndex = index === lastTabIndex ? 0 : index + 1
                  const nextTab = dataTabs[nextIndex].id
                  selectTab(nextTab)
                  document.getElementById(`${id}-${nextTab}-tab`)?.focus()
                }}
              >
                {label}
              </button>
            ))}
          </div>
        </Modal.Header>
        <Modal.Content>
          {loadingAPIData && <Loader fullScreen />}
          <div
            id={`${id}-configure-panel`}
            role='tabpanel'
            aria-labelledby={`${id}-configure-tab`}
            hidden={activeTab !== 'configure'}
          >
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
                        changeDataset({ target: { value: configureData.dataKey } })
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
                    value={multiViz}
                    tooltip={
                      <Tooltip style={{ textTransform: 'none' }}>
                        <Tooltip.Target>
                          <Icon display='question' style={{ marginLeft: '0.5rem' }} />
                        </Tooltip.Target>
                        <Tooltip.Content>
                          <p>
                            You can select a column where for each unique value in the column the configuration for the
                            row will be repeated in to the data preview.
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
          <div
            id={`${id}-original-panel`}
            role='tabpanel'
            aria-labelledby={`${id}-original-tab`}
            hidden={activeTab !== 'original'}
            tabIndex={0}
          >
            {activeTab === 'original' &&
              (Array.isArray(previewSource) ? (
                <DataComparisonSample data={previewSource} label='Original rows' />
              ) : (
                <p className='data-comparison__incomplete'>
                  {configureData.dataKey
                    ? 'No source rows are available to preview.'
                    : 'Select a dataset in Configure Data to preview its original rows.'}
                </p>
              ))}
          </div>
          <div
            id={`${id}-formatted-panel`}
            role='tabpanel'
            aria-labelledby={`${id}-formatted-tab`}
            hidden={activeTab !== 'formatted'}
            tabIndex={0}
          >
            {activeTab === 'formatted' &&
              (Array.isArray(formattedPreview) ? (
                <DataComparisonSample data={formattedPreview} label='Formatted rows' live />
              ) : (
                <p className='data-comparison__incomplete'>
                  {!configureData.dataKey
                    ? 'Select a dataset in Configure Data to preview its formatted rows.'
                    : missingRoles.length
                    ? `Assign the remaining column roles in Configure Data (${missingRoles.join(', ')}).`
                    : 'The formatted preview appears when the data configuration produces rows.'}
                </p>
              ))}
          </div>
        </Modal.Content>
        {canContinue && !(useRow && configureData.dataKey && multiViz && !row.multiVizColumn) && (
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
