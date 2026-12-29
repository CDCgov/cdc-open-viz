import { useId, useRef, type KeyboardEvent, type ReactNode } from 'react'

import DataComparisonSample from './DataComparisonSample'
import DataDescriptionPanel from './DataDescriptionPanel'
import { getMissingColumnRoles } from '../../helpers/getColumnRoleConfigurationIssue'
import type { DataDescription } from '../../types/DataDescription'

import './data-preview-panel.css'

const SAMPLE_SIZE = 5

const tabs = [
  {
    id: 'preview',
    label: 'Data Preview',
    description: 'Browse and search the original data. Select a column heading to sort its values.'
  },
  {
    id: 'comparison',
    label: 'Data Comparison',
    description: 'Compare original rows with the formatted result of your current data settings.'
  },
  {
    id: 'description',
    label: 'Data Description',
    description: 'Review your layout selections, dataset dimensions, column types, and summary statistics.'
  }
] as const

export type DataPreviewTab = (typeof tabs)[number]['id']

type DataPreviewPanelProps = {
  activeTab: DataPreviewTab
  onTabChange: (tab: DataPreviewTab) => void
  children?: ReactNode
  data?: object[]
  formattedData?: object[]
  dataDescription?: Partial<DataDescription>
  emptyMessage?: string
  sampleLabels?: { original: string; formatted: string }
  formattingHint?: string
  incompleteRolesHint?: string
}

const DataPreviewPanel = ({
  activeTab,
  onTabChange,
  children,
  data,
  formattedData,
  dataDescription,
  emptyMessage = 'No source rows are available to preview.',
  sampleLabels = { original: 'Original data', formatted: 'Formatted data' },
  formattingHint = 'Choose the data layout to preview how the imported rows will be formatted.',
  incompleteRolesHint
}: DataPreviewPanelProps) => {
  const id = useId()
  const tabRefs = useRef<Partial<Record<DataPreviewTab, HTMLButtonElement | null>>>({})

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
    event.preventDefault()

    let nextIndex = index
    if (event.key === 'Home') nextIndex = 0
    else if (event.key === 'End') nextIndex = tabs.length - 1
    else if (event.key === 'ArrowLeft') nextIndex = (index - 1 + tabs.length) % tabs.length
    else nextIndex = (index + 1) % tabs.length

    const nextTab = tabs[nextIndex].id
    onTabChange(nextTab)
    tabRefs.current[nextTab]?.focus()
  }

  const renderDetails = (tab: Exclude<DataPreviewTab, 'preview'>) => {
    if (!data) return <p className='data-comparison__incomplete'>{emptyMessage}</p>

    if (tab === 'description') {
      return <DataDescriptionPanel data={data} sampleSize={SAMPLE_SIZE} dataDescription={dataDescription} />
    }

    const missingRoles = getMissingColumnRoles(dataDescription)

    return (
      <div className='data-comparison'>
        <DataComparisonSample data={data} label={sampleLabels.original} />
        {Array.isArray(formattedData) ? (
          <DataComparisonSample data={formattedData} label={sampleLabels.formatted} live />
        ) : (
          <section className='data-comparison__panel' aria-live='polite'>
            <div className='data-comparison__heading'>
              <h3>{sampleLabels.formatted}</h3>
            </div>
            <p className='data-comparison__incomplete'>
              {missingRoles.length > 0
                ? `Assign the remaining column roles to preview the formatted table (${missingRoles.join(', ')}).`
                : formattingHint}
              {missingRoles.length > 0 && incompleteRolesHint && ` ${incompleteRolesHint}`}
            </p>
          </section>
        )}
      </div>
    )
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
            onClick={() => onTabChange(tab.id)}
            onKeyDown={event => handleKeyDown(event, index)}
          >
            {tab.label}
          </button>
        ))}
      </div>
      <div className='data-preview-panel__content'>
        {tabs.map(({ id: tab, description }) => (
          <div
            key={tab}
            id={`${id}-${tab}-panel`}
            role='tabpanel'
            aria-labelledby={`${id}-${tab}-tab`}
            hidden={activeTab !== tab}
            tabIndex={0}
          >
            <p className='data-preview-panel__description'>{description}</p>
            {tab === 'preview'
              ? children ?? <p className='data-comparison__incomplete'>{emptyMessage}</p>
              : activeTab === tab && renderDetails(tab)}
          </div>
        ))}
      </div>
    </div>
  )
}

export default DataPreviewPanel
