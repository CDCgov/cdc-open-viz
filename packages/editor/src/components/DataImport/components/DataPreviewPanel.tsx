import { useEffect, useState, type ReactNode } from 'react'

import SharedDataPreviewPanel, { type DataPreviewTab } from '@cdc/core/components/managers/DataPreviewPanel'
import type { DataDescription } from '@cdc/core/types/DataDescription'

type DataPreviewPanelProps = {
  children: ReactNode
  data?: object[]
  formattedData?: object[]
  dataDescription?: Partial<DataDescription>
  previewRequest?: number
  eligible?: boolean
}

const DataPreviewPanel = ({
  children,
  data,
  formattedData,
  dataDescription,
  previewRequest,
  eligible = false
}: DataPreviewPanelProps) => {
  const [activeTab, setActiveTab] = useState<DataPreviewTab>('preview')

  useEffect(() => {
    setActiveTab('preview')
  }, [data, eligible, previewRequest])

  if (!eligible || !Array.isArray(data) || data.length === 0) return <>{children}</>

  return (
    <SharedDataPreviewPanel
      activeTab={activeTab}
      onTabChange={setActiveTab}
      data={data}
      formattedData={formattedData}
      dataDescription={dataDescription}
      incompleteRolesHint='You can continue to Configure with the original columns.'
    >
      {children}
    </SharedDataPreviewPanel>
  )
}

export default DataPreviewPanel
