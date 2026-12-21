import { KeyboardEvent, ReactNode, useEffect, useId, useRef, useState } from 'react'

import { getMissingColumnRoles } from '@cdc/core/helpers/getColumnRoleConfigurationIssue'
import { isCoveDeveloperMode } from '@cdc/core/helpers/queryStringUtils'
import type { DataDescription } from '@cdc/core/types/DataDescription'

import DataDescriptionPanel from './DataDescriptionPanel'

const SAMPLE_SIZE = 5

const tabs = [
  { id: 'preview', label: 'Data Preview' },
  { id: 'comparison', label: 'Data Comparison' },
  { id: 'description', label: 'Data Description' }
] as const

type DataPreviewPanelProps = {
  children: ReactNode
  data?: Object[]
  formattedData?: Object[]
  dataDescription?: Partial<DataDescription>
  previewRequest?: number
  eligible?: boolean
}

type PreviewTab = (typeof tabs)[number]['id']

const formatSampleValue = (value: unknown): string => {
  if (value === undefined) return '—'
  if (typeof value === 'bigint') return `${value}n`
  if (value === null || typeof value !== 'object') return String(value)

  const ancestors: object[] = []

  try {
    return (
      JSON.stringify(value, function (_key, entry) {
        if (typeof entry === 'bigint') return `${entry}n`
        if (entry && typeof entry === 'object') {
          while (ancestors.length && ancestors[ancestors.length - 1] !== this) ancestors.pop()
          if (ancestors.includes(entry)) return '[Circular]'
          ancestors.push(entry)
        }
        return entry
      }) ?? '—'
    )
  } catch {
    return 'Unable to display this value.'
  }
}

const ComparisonSample = ({ data, label, live = false }: { data: unknown[]; label: string; live?: boolean }) => {
  const headingId = useId()
  const rows = data
    .slice(0, SAMPLE_SIZE)
    .map(row => (row && typeof row === 'object' ? (row as Record<string, unknown>) : { Value: row }))
  const columns = [...new Set(rows.flatMap(row => Object.keys(row)))]

  return (
    <section className='data-comparison__panel' aria-live={live ? 'polite' : undefined}>
      <div className='data-comparison__heading'>
        <h3 id={headingId}>{label}</h3>
        <span>
          Showing {rows.length} of {data.length} {data.length === 1 ? 'record' : 'records'}
        </span>
      </div>
      {columns.length > 0 ? (
        <div
          className='table-responsive data-comparison__table'
          role='region'
          aria-label={`${label} sample`}
          tabIndex={0}
        >
          <table className='table table-striped data-table table-sm' aria-labelledby={headingId}>
            <thead>
              <tr>
                {columns.map(column => (
                  <th key={column} scope='col'>
                    {column || '(blank header)'}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => (
                <tr key={index}>
                  {columns.map(column => {
                    const value = Object.prototype.hasOwnProperty.call(row, column) ? row[column] : undefined
                    const display = formatSampleValue(value)
                    return (
                      <td key={column} title={display}>
                        {display}
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className='data-comparison__incomplete'>
          {rows.length ? 'No columns found in this sample.' : 'No rows to display.'}
        </p>
      )}
    </section>
  )
}

const DataPreviewPanel = ({
  children,
  data,
  formattedData,
  dataDescription,
  previewRequest,
  eligible = false
}: DataPreviewPanelProps) => {
  const [activeTab, setActiveTab] = useState<PreviewTab>('preview')
  const id = useId()
  const tabRefs = useRef<Partial<Record<PreviewTab, HTMLButtonElement | null>>>({})

  const showTabs =
    typeof window !== 'undefined' && eligible && isCoveDeveloperMode() && Array.isArray(data) && data.length > 0

  useEffect(() => {
    setActiveTab('preview')
  }, [data, eligible, previewRequest])

  if (!showTabs) return <>{children}</>

  const missingRoles = getMissingColumnRoles(dataDescription)

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
    event.preventDefault()

    let nextIndex = index
    if (event.key === 'Home') nextIndex = 0
    else if (event.key === 'End') nextIndex = tabs.length - 1
    else if (event.key === 'ArrowLeft') nextIndex = (index - 1 + tabs.length) % tabs.length
    else nextIndex = (index + 1) % tabs.length

    const nextTab = tabs[nextIndex].id
    setActiveTab(nextTab)
    tabRefs.current[nextTab]?.focus()
  }

  return (
    <div className='data-preview-panel'>
      <div className='data-preview-panel__tabs' role='tablist' aria-label='Data preview display'>
        {tabs.map((tab, index) => (
          <button
            key={tab.id}
            ref={button => {
              tabRefs.current[tab.id] = button
            }}
            type='button'
            role='tab'
            id={`${id}-${tab.id}-tab`}
            aria-controls={`${id}-${tab.id}-panel`}
            aria-selected={activeTab === tab.id}
            tabIndex={activeTab === tab.id ? 0 : -1}
            onClick={() => setActiveTab(tab.id)}
            onKeyDown={event => handleKeyDown(event, index)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div
        id={`${id}-preview-panel`}
        role='tabpanel'
        aria-labelledby={`${id}-preview-tab`}
        hidden={activeTab !== 'preview'}
      >
        {children}
      </div>

      <div
        id={`${id}-comparison-panel`}
        role='tabpanel'
        aria-labelledby={`${id}-comparison-tab`}
        hidden={activeTab !== 'comparison'}
      >
        {activeTab === 'comparison' && (
          <div className='data-comparison'>
            <ComparisonSample data={data} label='Original data' />
            {Array.isArray(formattedData) ? (
              <ComparisonSample data={formattedData} label='Formatted data' live />
            ) : (
              <section className='data-comparison__panel' aria-live='polite'>
                <div className='data-comparison__heading'>
                  <h3>Formatted data</h3>
                </div>
                <p className='data-comparison__incomplete'>
                  {missingRoles.length > 0
                    ? `Assign the remaining column roles to preview the formatted table (${missingRoles.join(
                        ', '
                      )}). You can continue to Configure with the original columns.`
                    : 'Choose the data layout to preview how the imported rows will be formatted.'}
                </p>
              </section>
            )}
          </div>
        )}
      </div>

      <div
        id={`${id}-description-panel`}
        role='tabpanel'
        aria-labelledby={`${id}-description-tab`}
        hidden={activeTab !== 'description'}
        tabIndex={0}
      >
        {activeTab === 'description' && (
          <DataDescriptionPanel data={data} sampleSize={SAMPLE_SIZE} dataDescription={dataDescription} />
        )}
      </div>
    </div>
  )
}

export default DataPreviewPanel
