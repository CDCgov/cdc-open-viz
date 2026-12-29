import { useEffect, useId, type ReactNode } from 'react'

import {
  DATA_TABLE_VERTICAL,
  DATA_TABLE_HORIZONTAL,
  DATA_TABLE_SINGLE_ROW,
  DATA_TABLE_MULTI_ROW
} from '../../templates/dataDesignerTables'
import './data-designer.css'
import { ConfigureData } from '../../types/ConfigureData'
import DataColumnRoles from './DataColumnRoles'
import Alert from '../Alert'
import getColumnRoleConfigurationIssue, {
  hasIncompleteColumnRoles
} from '../../helpers/getColumnRoleConfigurationIssue'

type DataDesignerProps = {
  configureData?: ConfigureData
  updateDescriptionProp: (propName: string, value: any) => void // used to update data description fields
  visualizationKey: string
  config?: any // can be one of many different types of chart configs that aren't fully established yet
  setConfig?: (newConfig: any) => void
  headerAction?: ReactNode
  defaultsSelected?: boolean
  onDismissDefaults?: () => void
}

type DataChoiceProps = {
  title: string
  description: ReactNode
  example?: ReactNode
  selected: boolean
  onClick: () => void
}

const DataChoice = ({ title, description, example, selected, onClick }: DataChoiceProps) => {
  const descriptionId = useId()

  return (
    <button
      type='button'
      className={`cove-data-designer__button${selected ? ' active' : ''}`}
      aria-label={title}
      aria-describedby={descriptionId}
      aria-pressed={selected}
      onClick={onClick}
    >
      <span className='cove-data-designer__choice-check' aria-hidden='true' />
      <strong>{title}</strong>
      <span className='cove-data-designer__choice-description' id={descriptionId}>
        {description}
      </span>
      {example}
    </button>
  )
}

const DataDesigner = (props: DataDesignerProps) => {
  const { configureData, updateDescriptionProp, config, setConfig, headerAction, defaultsSelected, onDismissDefaults } =
    props
  const seriesQuestionId = useId()
  const firstDataRow = configureData?.data?.[0] || {}
  const description = configureData?.dataDescription
  const hasLegacyValueFields = description?.valueKey !== undefined || description?.valueKeys !== undefined
  const hasDataOrientation = config?.visualizationType !== 'Forest Plot'
  const hasMultipleSeries = config?.visualizationType !== 'Forest Plot'
  const hasRowSelection = config?.visualizationType !== 'Forest Plot'

  useEffect(() => {
    if (config?.visualizationType === 'Forest Plot') {
      // needed to properly set data up?
      setConfig({
        ...config,
        dataDescription: {
          series: true,
          horizontal: false,
          singleRow: true
        }
      })
    }
  }, [])

  return (
    <div className='cove-data-designer__container'>
      <div className='mb-2'>
        <div className='cove-data-designer__heading'>
          <h3 className='cove-heading--3 mb-1'>Data Configuration</h3>
          {headerAction && <div className='cove-data-designer__heading-action'>{headerAction}</div>}
        </div>
        {defaultsSelected && (
          <div className='cove-data-designer__defaults-notice'>
            <Alert
              type='info'
              colors={{ backgroundColor: 'var(--quaternary)', borderColor: 'var(--secondary)', color: 'var(--blue)' }}
              message={
                <span>
                  COVE assumes your data is <strong>Vertical</strong> with <strong>One Series</strong>. If your data is
                  arranged differently, update the settings below.
                </span>
              }
              onDismiss={onDismissDefaults}
            />
          </div>
        )}
        {hasDataOrientation && (
          <>
            <p className='mb-1'>How are the values arranged in your file?</p>
            <div className='cove-data-designer__choices mb-4'>
              <DataChoice
                title='Vertical - Values go down a column'
                description='Each row contains one category and its value.'
                example={DATA_TABLE_VERTICAL}
                selected={configureData.dataDescription?.horizontal === false}
                onClick={() => updateDescriptionProp('horizontal', false)}
              />
              <DataChoice
                title='Horizontal - Values go across a row'
                description='One row contains categories, and the next row contains values.'
                example={DATA_TABLE_HORIZONTAL}
                selected={configureData.dataDescription?.horizontal === true}
                onClick={() => updateDescriptionProp('horizontal', true)}
              />
            </div>
          </>
        )}
      </div>
      {configureData.dataDescription && (
        <>
          {hasMultipleSeries && (
            <div className='mb-4'>
              <p className='mb-1' id={seriesQuestionId}>
                Does your file contain a single series or multiple series?
              </p>
              <div className='cove-data-designer__choices' role='group' aria-labelledby={seriesQuestionId}>
                <DataChoice
                  title='One Series'
                  description={
                    <>
                      The dataset contains a single category.
                      <span className='cove-data-designer__choice-example'>For example, one rate for each race.</span>
                    </>
                  }
                  selected={configureData.dataDescription.series === false}
                  onClick={() => updateDescriptionProp('series', false)}
                />
                <DataChoice
                  title='Multiple Series'
                  description={
                    <>
                      The dataset contains multiple categories.
                      <span className='cove-data-designer__choice-example'>
                        For example, one rate for each race for each year.
                      </span>
                    </>
                  }
                  selected={configureData.dataDescription.series === true}
                  onClick={() => updateDescriptionProp('series', true)}
                />
              </div>
            </div>
          )}
          {configureData.dataDescription.horizontal === true && configureData.dataDescription.series === true && (
            <DataColumnRoles
              firstRow={firstDataRow}
              description={configureData.dataDescription}
              updateDescriptionProp={updateDescriptionProp}
              seriesOnly
            />
          )}
          {configureData.dataDescription.horizontal === false &&
            configureData.dataDescription.series === true &&
            hasRowSelection && (
              <>
                <div className='mb-2'>
                  <div className='mb-1'>
                    Are the series values in your data represented in a single row, or across multiple rows?
                  </div>
                  <div className='cove-data-designer__choices mb-4'>
                    <DataChoice
                      title='Series are in separate columns'
                      description='Each series has its own column of values.'
                      example={DATA_TABLE_SINGLE_ROW}
                      selected={configureData.dataDescription.singleRow === true}
                      onClick={() => updateDescriptionProp('singleRow', true)}
                    />
                    <DataChoice
                      title='Series are in separate rows'
                      description='One column identifies the series. Each row contains a category and its value.'
                      example={DATA_TABLE_MULTI_ROW}
                      selected={configureData.dataDescription.singleRow === false}
                      onClick={() => updateDescriptionProp('singleRow', false)}
                    />
                  </div>
                </div>
                {configureData.dataDescription.singleRow === false && !hasLegacyValueFields && (
                  <DataColumnRoles
                    firstRow={firstDataRow}
                    description={configureData.dataDescription}
                    updateDescriptionProp={updateDescriptionProp}
                  />
                )}
                {configureData.dataDescription.singleRow === false && hasLegacyValueFields && (
                  <>
                    <div className='mb-2'>
                      <div className='mb-1'>
                        Which property in the dataset represents which series the row is describing?
                      </div>
                      <select
                        onChange={e => {
                          updateDescriptionProp('seriesKey', e.target.value)
                        }}
                        defaultValue={configureData.dataDescription.seriesKey}
                      >
                        <option value=''>Choose an option</option>
                        {Object.keys(firstDataRow).map((value, index) => (
                          <option value={value} key={index}>
                            {value}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className='mb-2'>
                      <div className='mb-1'>
                        Which property in the dataset represents the values for the category/date axis or map geography?
                      </div>
                      <select
                        onChange={e => {
                          updateDescriptionProp('xKey', e.target.value)
                        }}
                        defaultValue={configureData.dataDescription.xKey}
                      >
                        <option value=''>Choose an option</option>
                        {Object.keys(firstDataRow).map((value, index) => (
                          <option value={value} key={index}>
                            {value}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className='mb-2'>
                      <div className='mb-1'>
                        Which properties in the dataset represent the numeric value? (all remaining properties will be
                        treated as filters)
                      </div>
                      {configureData.dataDescription.valueKeysTallSupport &&
                        configureData.dataDescription.valueKeysTallSupport.length > 0 && (
                          <ul className='value-list'>
                            {configureData.dataDescription.valueKeysTallSupport.map((valueKey, index) => (
                              <li key={`value-keys-list-${index}`}>
                                {valueKey}
                                <button
                                  onClick={() => {
                                    updateDescriptionProp(
                                      'valueKeysTallSupport',
                                      configureData.dataDescription.valueKeysTallSupport.filter((_, i) => i !== index)
                                    )
                                  }}
                                >
                                  X
                                </button>
                              </li>
                            ))}
                          </ul>
                        )}
                      <select
                        onChange={e => {
                          if (
                            e.target.value &&
                            (!configureData.dataDescription.valueKeysTallSupport ||
                              configureData.dataDescription.valueKeysTallSupport.indexOf(e.target.value) === -1)
                          ) {
                            updateDescriptionProp('valueKeysTallSupport', [
                              ...(configureData.dataDescription.valueKeysTallSupport || []),
                              e.target.value
                            ])
                          }
                        }}
                      >
                        <option value=''>Choose an option</option>
                        {Object.keys(firstDataRow)
                          .filter(
                            value =>
                              !configureData.dataDescription.valueKeysTallSupport ||
                              configureData.dataDescription.valueKeysTallSupport.indexOf(value) === -1
                          )
                          .map((value, index) => (
                            <option value={value} key={`value-keys-option-${index}`}>
                              {value}
                            </option>
                          ))}
                      </select>
                    </div>
                    <div className='mb-2'>
                      <div className='mb-1'>
                        (Optional) Which properties in the dataset should be ignored? (will not be used or treated as
                        filters)
                      </div>
                      {configureData.dataDescription.ignoredKeys &&
                        configureData.dataDescription.ignoredKeys.length > 0 && (
                          <ul className='value-list'>
                            {configureData.dataDescription.ignoredKeys.map((ignoredKey, index) => (
                              <li key={`value-keys-list-${index}`}>
                                {ignoredKey}
                                <button
                                  onClick={() => {
                                    updateDescriptionProp(
                                      'ignoredKeys',
                                      configureData.dataDescription.ignoredKeys.filter((_, i) => i !== index)
                                    )
                                  }}
                                >
                                  X
                                </button>
                              </li>
                            ))}
                          </ul>
                        )}
                      <select
                        onChange={e => {
                          if (e.target.value) {
                            updateDescriptionProp('ignoredKeys', [
                              ...(configureData.dataDescription.ignoredKeys || []),
                              e.target.value
                            ])
                          }
                          e.target.value = ''
                        }}
                      >
                        <option value=''>Choose an option</option>
                        {Object.keys(firstDataRow)
                          .filter(
                            value =>
                              !configureData.dataDescription.ignoredKeys ||
                              configureData.dataDescription.ignoredKeys.indexOf(value) === -1
                          )
                          .map((value, index) => (
                            <option value={value} key={`ignored-keys-option-${index}`}>
                              {value}
                            </option>
                          ))}
                      </select>
                    </div>
                  </>
                )}
              </>
            )}

          {config?.visualizationType === 'Forest Plot' && (
            <>
              <div className='mb-2'>
                <div className='mb-1'>Which column represents the Study ID?</div>
                <select
                  onChange={e => {
                    setConfig({
                      ...config,
                      xAxis: {
                        ...config.xAxis,
                        dataKey: e.target.value
                      }
                    })
                  }}
                  defaultValue={'Select'}
                >
                  <option value=''>Choose an option</option>
                  {Object.keys(firstDataRow).map((value, index) => (
                    <option value={value} key={index}>
                      {value}
                    </option>
                  ))}
                </select>
              </div>

              <div className='mb-2'>
                <div className='mb-1'>Which column represents your estimate field?</div>
                <select
                  onChange={e => {
                    setConfig({
                      ...config,
                      forestPlot: {
                        ...config.forestPlot,
                        estimateField: e.target.value
                      }
                    })
                  }}
                  defaultValue={'Select'}
                >
                  <option value=''>Choose an option</option>
                  {Object.keys(firstDataRow).map((value, index) => (
                    <option value={value} key={index}>
                      {value}
                    </option>
                  ))}
                </select>
              </div>

              <div className='mb-2'>
                <div className='mb-1'>Which column represents the low confidence interval?</div>
                <select
                  onChange={e => {
                    setConfig({
                      ...config,
                      forestPlot: {
                        ...config.forestPlot,
                        lower: e.target.value
                      }
                    })
                  }}
                  defaultValue={'Select'}
                >
                  <option value=''>Choose an option</option>
                  {Object.keys(firstDataRow).map((value, index) => (
                    <option value={value} key={index}>
                      {value}
                    </option>
                  ))}
                </select>
              </div>

              <div className='mb-2'>
                <div className='mb-1'>Which column represents the high confidence interval?</div>
                <select
                  onChange={e => {
                    setConfig({
                      ...config,
                      forestPlot: {
                        ...config.forestPlot,
                        upper: e.target.value
                      }
                    })
                  }}
                  defaultValue={'Select'}
                >
                  <option value=''>Choose an option</option>
                  {Object.keys(firstDataRow).map((value, index) => (
                    <option value={value} key={index}>
                      {value}
                    </option>
                  ))}
                </select>
              </div>
            </>
          )}
        </>
      )}
      {configureData.dataDescription &&
        configureData.formattedData &&
        !hasIncompleteColumnRoles(configureData.dataDescription) &&
        !getColumnRoleConfigurationIssue(configureData.dataDescription, configureData.formattedData) && (
          <div>Data configured successfully</div>
        )}
    </div>
  )
}

export default DataDesigner
