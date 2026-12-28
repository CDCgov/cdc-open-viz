import { getDatasetDisplayLabel } from '@cdc/core/helpers/dashboardDatasetLabels'
import { Datasets } from '@cdc/core/types/DataSet'
import { DashboardCondition } from '../types/ConfigRow'
import { dashboardConditionUsesColumnValues } from './dashboardConditions'

export type DashboardConditionTypeOption = DashboardCondition['operator'] | ''
type DashboardConditionOperator = NonNullable<DashboardCondition['operator']>

export const DASHBOARD_CONDITION_TYPE_LABELS: Record<DashboardConditionOperator, string> = {
  hasData: "Show when there's data",
  hasNoData: "Show when there's no data",
  columnHasAnyValue: 'Show when column has any of these values',
  columnHasNoneOfValues: 'Show when column has none of these values',
  filtersIncomplete: 'Show when filters are incomplete'
}

export const DASHBOARD_CONDITION_TYPE_OPTIONS: { value: DashboardConditionTypeOption; label: string }[] = [
  { value: '', label: 'Always show' },
  { value: 'hasData', label: DASHBOARD_CONDITION_TYPE_LABELS.hasData },
  { value: 'hasNoData', label: DASHBOARD_CONDITION_TYPE_LABELS.hasNoData },
  { value: 'columnHasAnyValue', label: DASHBOARD_CONDITION_TYPE_LABELS.columnHasAnyValue },
  { value: 'columnHasNoneOfValues', label: DASHBOARD_CONDITION_TYPE_LABELS.columnHasNoneOfValues },
  { value: 'filtersIncomplete', label: DASHBOARD_CONDITION_TYPE_LABELS.filtersIncomplete }
]

type DashboardConditionSummaryParts = {
  prefix: string
  subject?: string
  suffix?: string
  valuePreview?: string
  remainingValues?: string
}

const CONDITION_SUMMARY_VALUE_LIMIT = 3

export const getDashboardConditionSummaryParts = (
  dashboardCondition?: DashboardCondition,
  datasets?: Datasets
): DashboardConditionSummaryParts => {
  const { operator, columnName, datasetKey, values } = dashboardCondition || {}

  if (columnName && dashboardConditionUsesColumnValues(operator)) {
    const comparison = operator === 'columnHasNoneOfValues' ? 'none' : 'any'
    const selectedValues = Array.isArray(values) ? values : []
    const valuePreview = selectedValues
      .slice(0, CONDITION_SUMMARY_VALUE_LIMIT)
      .map(value => (value === '' ? '""' : value))
      .join(', ')
    const remainingCount = selectedValues.length - CONDITION_SUMMARY_VALUE_LIMIT
    return {
      prefix: 'Show when ',
      subject: columnName,
      suffix: selectedValues.length ? ` has ${comparison} of: ` : ` has ${comparison} of the selected values`,
      valuePreview,
      remainingValues: remainingCount > 0 ? ` +${remainingCount} more` : ''
    }
  }

  if (datasetKey && (operator === 'hasData' || operator === 'hasNoData')) {
    return {
      prefix: 'Show when ',
      subject: getDatasetDisplayLabel(datasetKey, datasets),
      suffix: operator === 'hasData' ? ' has data' : ' has no data'
    }
  }

  return { prefix: (operator && DASHBOARD_CONDITION_TYPE_LABELS[operator]) || 'Dashboard condition configured' }
}
