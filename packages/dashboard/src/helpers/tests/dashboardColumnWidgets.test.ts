import { describe, expect, it } from 'vitest'
import { getColumnWidgetEntries, setColumnWidgetEntries } from '../dashboardColumnWidgets'
import { getConditionEligibleColumns } from '../dashboardRowVisibility'
import type { ConfigRow } from '../../types/ConfigRow'

describe('dashboard column widgets', () => {
  const condition = { id: 'condition-1', operator: 'hasData', datasetKey: 'source' } as const

  it('reads and writes one unconditional item as an array', () => {
    const column = { width: 6, widgets: [{ widget: 'viz-1' }] }
    expect(getColumnWidgetEntries(column)).toEqual([{ widget: 'viz-1' }])
    expect(setColumnWidgetEntries(column, [{ widget: 'viz-1' }])).toEqual(column)
  })

  it('omits unfilled slots', () => {
    const column = { width: 6, widgets: [{ widget: 'viz-1' }, { widget: '' }] }
    expect(setColumnWidgetEntries(column, getColumnWidgetEntries(column))).toEqual({
      width: 6,
      widgets: [{ widget: 'viz-1' }]
    })
  })

  const row: ConfigRow = {
    expandCollapseAllButtons: false,
    columns: [
      {
        width: 6,
        widgets: [
          { widget: 'viz-1', dashboardCondition: condition },
          { widget: 'viz-2', dashboardCondition: { ...condition, id: 'condition-2' } },
          { widget: 'viz-3' }
        ]
      }
    ]
  }

  it('keeps every matching entry in author order with an unconditional sibling', () => {
    expect(getConditionEligibleColumns(row, { 'condition-1': [{}], 'condition-2': [{}] })).toEqual([
      ['viz-1', 'viz-2', 'viz-3']
    ])
    expect(getConditionEligibleColumns(row, { 'condition-1': [], 'condition-2': [{}] })).toEqual([['viz-2', 'viz-3']])
    expect(getConditionEligibleColumns(row, {})).toEqual([['viz-3']])
  })

  it('hides the entire stack when its row condition fails', () => {
    const conditionalRow = { ...row, dashboardCondition: { ...condition, id: 'row-condition' } }
    expect(getConditionEligibleColumns(conditionalRow, { 'condition-1': [{}], 'row-condition': [] })).toEqual([[]])
  })
})
