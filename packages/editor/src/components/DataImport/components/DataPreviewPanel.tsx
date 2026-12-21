import { KeyboardEvent, ReactNode, useEffect, useId, useRef, useState } from 'react'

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

const stringifySample = (sample: Object[]) => {
  const ancestors: object[] = []

  try {
    return JSON.stringify(
      sample,
      function (_key, value) {
        if (typeof value === 'bigint') return `${value.toString()}n`
        if (value && typeof value === 'object') {
          while (ancestors.length && ancestors[ancestors.length - 1] !== this) ancestors.pop()
          if (ancestors.includes(value)) return '[Circular]'
          ancestors.push(value)
        }
        return value
      },
      2
    )
  } catch {
    return 'Unable to serialize this data sample.'
  }
}

const JsonSample = ({ data, label, live = false }: { data: Object[]; label: string; live?: boolean }) => {
  const sample = data.slice(0, SAMPLE_SIZE)

  return (
    <section className='data-comparison__panel' aria-live={live ? 'polite' : undefined}>
      <div className='data-comparison__heading'>
        <h3>{label}</h3>
        <span>
          Showing {sample.length} of {data.length} {data.length === 1 ? 'record' : 'records'}
        </span>
      </div>
      <pre aria-label={`${label} JSON`}>
        <code>{stringifySample(sample)}</code>
      </pre>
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
            <JsonSample data={data} label='Original data' />
            {Array.isArray(formattedData) ? (
              <JsonSample data={formattedData} label='Formatted data' live />
            ) : (
              <section className='data-comparison__panel' aria-live='polite'>
                <div className='data-comparison__heading'>
                  <h3>Formatted data</h3>
                </div>
                <p className='data-comparison__incomplete'>
                  Complete the required Describe Data selections to preview the formatted data.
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
