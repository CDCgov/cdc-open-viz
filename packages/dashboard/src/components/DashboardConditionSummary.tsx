import React, { useContext } from 'react'
import Button from '@cdc/core/components/elements/Button'
import { useGlobalContext } from '@cdc/core/components/GlobalContext'
import { DashboardContext } from '../DashboardContext'
import { iconHash } from '../helpers/iconHash'
import { getDashboardConditionSummaryParts } from '../helpers/dashboardConditionUi'
import { DashboardCondition } from '../types/ConfigRow'
import { DashboardConditionModal } from './DashboardConditionModal'

import './dashboard-condition-summary.css'

type DashboardConditionSummaryProps = {
  dashboardCondition: DashboardCondition
  rowIndex: number
  columnIndex?: number
  entryIndex?: number
  className?: string
}

export const DashboardConditionSummary: React.FC<DashboardConditionSummaryProps> = ({
  dashboardCondition,
  rowIndex,
  columnIndex,
  entryIndex,
  className = ''
}) => {
  const { overlay } = useGlobalContext()
  const { config } = useContext(DashboardContext)
  const { prefix, subject, suffix, valuePreview, remainingValues } = getDashboardConditionSummaryParts(
    dashboardCondition,
    config.datasets
  )
  const summary = `${prefix}${subject ?? ''}${suffix ?? ''}${valuePreview ?? ''}${remainingValues ?? ''}`

  return (
    <Button
      aria-label={`Configure Dashboard Condition: ${summary}`}
      className={['dashboard-condition-summary', className].filter(Boolean).join(' ')}
      title={summary}
      onClick={() => {
        overlay?.actions.openOverlay(
          <DashboardConditionModal rowIndex={rowIndex} columnIndex={columnIndex} entryIndex={entryIndex} />
        )
      }}
    >
      <span className='dashboard-condition-summary__icon' aria-hidden='true'>
        {iconHash['condition']}
      </span>
      <span className='dashboard-condition-summary__text'>
        {prefix}
        {subject && <strong>{subject}</strong>}
        {suffix}
        {valuePreview && <strong>{valuePreview}</strong>}
        {remainingValues}
      </span>
    </Button>
  )
}
