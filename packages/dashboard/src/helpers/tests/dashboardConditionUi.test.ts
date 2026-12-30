import { describe, expect, it } from 'vitest'
import { DASHBOARD_CONDITION_TYPE_LABELS, getDashboardConditionSummaryParts } from '../dashboardConditionUi'

describe('dashboardConditionUi', () => {
  it.each(['hasData', 'hasNoData', 'filtersIncomplete'] as const)(
    'uses the %s dropdown label when there is no dataset to show',
    operator => {
      expect(getDashboardConditionSummaryParts({ operator })).toEqual({
        prefix: DASHBOARD_CONDITION_TYPE_LABELS[operator]
      })
    }
  )

  it('keeps the filtersIncomplete summary generic even if a dataset was saved', () => {
    expect(getDashboardConditionSummaryParts({ operator: 'filtersIncomplete', datasetKey: 'condition-data' })).toEqual({
      prefix: DASHBOARD_CONDITION_TYPE_LABELS.filtersIncomplete
    })
  })

  it.each([
    ['hasData', ' has data'],
    ['hasNoData', ' has no data']
  ] as const)('uses the dataset display label for %s', (operator, suffix) => {
    expect(
      getDashboardConditionSummaryParts(
        { operator, datasetKey: 'condition-data' },
        {
          'condition-data': { label: 'Condition data', dataUrl: '', runtimeDataUrl: '', dataFileSourceType: 'file' }
        }
      )
    ).toEqual({ prefix: 'Show when ', subject: 'Condition data', suffix })
  })

  it.each([
    ['columnHasAnyValue', 'any'],
    ['columnHasNoneOfValues', 'none']
  ] as const)('summarizes %s with the column and selected values', (operator, comparison) => {
    const condition = { operator, datasetKey: 'condition-data', columnName: 'state', values: ['Adams', 'Brown'] }

    expect(getDashboardConditionSummaryParts(condition)).toEqual({
      prefix: 'Show when ',
      subject: 'state',
      suffix: ` has ${comparison} of: `,
      valuePreview: 'Adams, Brown',
      remainingValues: ''
    })
  })

  it('falls back safely for incomplete or unknown condition details', () => {
    expect(getDashboardConditionSummaryParts({ operator: 'columnHasAnyValue' })).toEqual({
      prefix: 'Show when column has any of these values'
    })
    expect(getDashboardConditionSummaryParts({ operator: 'columnHasNoneOfValues', columnName: 'state' })).toEqual({
      prefix: 'Show when ',
      subject: 'state',
      suffix: ' has none of the selected values',
      valuePreview: '',
      remainingValues: ''
    })
    expect(getDashboardConditionSummaryParts({ operator: 'unknownOperator' } as any)).toEqual({
      prefix: 'Dashboard condition configured'
    })
    expect(getDashboardConditionSummaryParts()).toEqual({ prefix: 'Dashboard condition configured' })
  })
})
