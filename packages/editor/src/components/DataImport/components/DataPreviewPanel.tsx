import { KeyboardEvent, ReactNode, useEffect, useId, useRef, useState } from 'react'

import { isCoveDeveloperMode } from '@cdc/core/helpers/queryStringUtils'

const SAMPLE_SIZE = 5

type DataPreviewPanelProps = {
  children: ReactNode
  data?: Object[]
  formattedData?: Object[]
  eligible?: boolean
}

type PreviewTab = 'preview' | 'comparison'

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

const DataPreviewPanel = ({ children, data, formattedData, eligible = false }: DataPreviewPanelProps) => {
  const [activeTab, setActiveTab] = useState<PreviewTab>('preview')
  const id = useId()
  const previewTabRef = useRef<HTMLButtonElement>(null)
  const comparisonTabRef = useRef<HTMLButtonElement>(null)

  const showComparison =
    typeof window !== 'undefined' && eligible && isCoveDeveloperMode() && Array.isArray(data) && data.length > 0

  useEffect(() => {
    setActiveTab('preview')
  }, [data, eligible])

  if (!showComparison) return <>{children}</>

  const tabIds = {
    preview: `${id}-preview-tab`,
    comparison: `${id}-comparison-tab`
  }
  const panelIds = {
    preview: `${id}-preview-panel`,
    comparison: `${id}-comparison-panel`
  }

  const activateTab = (tab: PreviewTab) => {
    setActiveTab(tab)
    const ref = tab === 'preview' ? previewTabRef : comparisonTabRef
    ref.current?.focus()
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
    event.preventDefault()

    if (event.key === 'Home') activateTab('preview')
    else if (event.key === 'End') activateTab('comparison')
    else activateTab(activeTab === 'preview' ? 'comparison' : 'preview')
  }

  return (
    <div className='data-preview-panel'>
      <div className='data-preview-panel__tabs' role='tablist' aria-label='Data preview display'>
        <button
          ref={previewTabRef}
          type='button'
          role='tab'
          id={tabIds.preview}
          aria-controls={panelIds.preview}
          aria-selected={activeTab === 'preview'}
          tabIndex={activeTab === 'preview' ? 0 : -1}
          onClick={() => setActiveTab('preview')}
          onKeyDown={handleKeyDown}
        >
          Data Preview
        </button>
        <button
          ref={comparisonTabRef}
          type='button'
          role='tab'
          id={tabIds.comparison}
          aria-controls={panelIds.comparison}
          aria-selected={activeTab === 'comparison'}
          tabIndex={activeTab === 'comparison' ? 0 : -1}
          onClick={() => setActiveTab('comparison')}
          onKeyDown={handleKeyDown}
        >
          Data Comparison
        </button>
      </div>

      <div id={panelIds.preview} role='tabpanel' aria-labelledby={tabIds.preview} hidden={activeTab !== 'preview'}>
        {children}
      </div>

      <div
        id={panelIds.comparison}
        role='tabpanel'
        aria-labelledby={tabIds.comparison}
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
    </div>
  )
}

export default DataPreviewPanel
