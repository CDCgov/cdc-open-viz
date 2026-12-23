import type { DataDescription } from '../types/DataDescription'

const isMultiRowSeries = (description?: Partial<DataDescription>) =>
  description?.horizontal === false && description.series === true && description.singleRow === false

export const getMissingColumnRoles = (description?: Partial<DataDescription>) => {
  if (!description || !isMultiRowSeries(description)) return []

  const { seriesKey, xKey, valueKeysTallSupport, valueKeys, valueKey } = description
  const values = valueKeysTallSupport ?? valueKeys ?? [valueKey]
  const missingRoles: string[] = []
  if (!seriesKey) missingRoles.push('Series')
  if (!xKey) missingRoles.push('Category')
  if (!values.some(Boolean)) missingRoles.push('Data Value')
  return missingRoles
}

export const hasIncompleteColumnRoles = (description?: Partial<DataDescription>) =>
  getMissingColumnRoles(description).length > 0

/** Explains why a completed vertical, multi-row assignment cannot be used. */
const getColumnRoleConfigurationIssue = (description?: Partial<DataDescription>, formattedData?: unknown) => {
  if (!isMultiRowSeries(description) || hasIncompleteColumnRoles(description)) return

  if (!Array.isArray(formattedData) || !formattedData.length) {
    return 'These assignments produced no formatted rows. Check that the Series column contains values.'
  }
}

export default getColumnRoleConfigurationIssue
