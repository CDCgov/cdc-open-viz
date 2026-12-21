import getColumnRoleConfigurationIssue, { hasIncompleteColumnRoles } from '../getColumnRoleConfigurationIssue'

const description = { horizontal: false, series: true, singleRow: false, seriesKey: 'Measure', xKey: 'Year' }
const formattedData = [{ Year: 2023, Cases: 10 }]

describe('getColumnRoleConfigurationIssue', () => {
  it('allows configuring with incomplete roles and no formatted data', () => {
    const partial = { ...description, xKey: '' }
    expect(hasIncompleteColumnRoles(partial)).toBe(true)
    expect(getColumnRoleConfigurationIssue(partial)).toBeUndefined()
  })

  it.each([{ valueKey: 'Count' }, { valueKeys: ['Count'] }, { valueKeysTallSupport: ['Count'] }])(
    'allows each supported value field once formatted rows exist',
    values => {
      expect(hasIncompleteColumnRoles({ ...description, ...values })).toBe(false)
      expect(getColumnRoleConfigurationIssue({ ...description, ...values }, formattedData)).toBeUndefined()
      expect(getColumnRoleConfigurationIssue({ ...description, ...values }, [])).toContain('no formatted rows')
    }
  )

  it('uses the active value list when an older field coexists with it', () => {
    expect(hasIncompleteColumnRoles({ ...description, valueKey: 'Count', valueKeysTallSupport: [] })).toBe(true)
  })

  it('leaves layouts that do not use the column-role table to their existing readiness checks', () => {
    expect(getColumnRoleConfigurationIssue(undefined)).toBeUndefined()
    expect(getColumnRoleConfigurationIssue({ ...description, singleRow: true })).toBeUndefined()
    expect(getColumnRoleConfigurationIssue({ ...description, horizontal: true })).toBeUndefined()
  })
})
