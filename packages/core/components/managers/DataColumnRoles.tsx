import type { DataDescription } from '../../types/DataDescription'

const seriesRole = { key: 'seriesKey', label: 'Series' } as const
const roles = [
  seriesRole,
  { key: 'xKey', label: 'Category' },
  { key: 'valueKeysTallSupport', label: 'Data Value' },
  { key: 'ignoredKeys', label: 'Ignore' }
] as const

const formatExample = (value: unknown) => {
  if (value == null || value === '') return '—'
  if (Array.isArray(value)) return '[Array]'
  if (typeof value === 'object') return '[Object]'
  return String(value)
}

type DataColumnRolesProps = {
  firstRow: Record<string, unknown>
  description: Partial<DataDescription>
  seriesOnly?: boolean
  updateDescriptionProp: (property: string, value: string | string[]) => void
}

const DataColumnRoles = ({
  firstRow,
  description,
  seriesOnly = false,
  updateDescriptionProp
}: DataColumnRolesProps) => {
  const { seriesKey, xKey, valueKeysTallSupport, ignoredKeys } = description
  const availableRoles = seriesOnly ? [seriesRole] : roles
  const assignedColumns = seriesOnly
    ? [seriesKey]
    : [seriesKey, xKey, ...(valueKeysTallSupport ?? []), ...(ignoredKeys ?? [])]
  const columns = [...new Set([...Object.keys(firstRow), ...assignedColumns])].filter((column): column is string =>
    Boolean(column)
  )

  return (
    <div className='cove-data-designer__column-roles'>
      <table>
        <caption>
          {seriesOnly
            ? 'Which property in the dataset represents which series the row is describing?'
            : 'What does each column represent?'}
        </caption>
        <thead>
          <tr>
            <th scope='col'>Column</th>
            <th scope='col'>Example Value</th>
            <th scope='col'>Use this column for</th>
          </tr>
        </thead>
        <tbody>
          {columns.map(column => {
            const choices = availableRoles.map(role => {
              const value = description[role.key]
              const selected = Array.isArray(value) ? value.includes(column) : value === column
              return { ...role, value, selected }
            })
            const assigned = choices.filter(choice => choice.selected).map(choice => choice.label)
            const example = Object.prototype.hasOwnProperty.call(firstRow, column) ? firstRow[column] : undefined

            return (
              <tr key={column}>
                <th scope='row'>{column}</th>
                <td>{formatExample(example)}</td>
                <td>
                  <select
                    aria-label={`Use ${column} for`}
                    value=''
                    onChange={event => {
                      const choice = choices.find(({ key }) => key === event.target.value)
                      if (!choice) return

                      const { key, selected, value } = choice
                      if (key === 'valueKeysTallSupport' || key === 'ignoredKeys') {
                        const values = Array.isArray(value) ? value : []
                        updateDescriptionProp(
                          key,
                          selected ? values.filter(item => item !== column) : [...values, column]
                        )
                      } else {
                        updateDescriptionProp(key, selected ? '' : column)
                      }
                    }}
                  >
                    <option value=''>{assigned.join(' + ') || 'Choose an option'}</option>
                    {choices.map(({ key, label, selected }) => (
                      <option key={key} value={key}>
                        {selected ? `Remove ${label}` : assigned.length ? `Add ${label}` : label}
                      </option>
                    ))}
                  </select>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

export default DataColumnRoles
