import { useId } from 'react'
import { formatDataPreviewValue } from '../../helpers/formatDataPreviewValue'
import './data-preview-table.css'

const SAMPLE_SIZE = 5

const DataComparisonSample = ({ data, label, live = false }: { data: unknown[]; label: string; live?: boolean }) => {
  const headingId = useId()
  const rows = data
    .slice(0, SAMPLE_SIZE)
    .map(row => (row && typeof row === 'object' ? (row as Record<string, unknown>) : { Value: row }))
  const columns = [...new Set(rows.flatMap(row => Object.keys(row)))]

  return (
    <section className='data-comparison__panel' aria-live={live ? 'polite' : undefined}>
      <div className='data-comparison__heading'>
        <h3 id={headingId}>{label}</h3>
        <span>
          Showing {rows.length} of {data.length} {data.length === 1 ? 'record' : 'records'}
        </span>
      </div>
      {columns.length > 0 ? (
        <div
          className='table-responsive data-preview-table__scroll data-comparison__table'
          role='region'
          aria-label={`${label} sample`}
          tabIndex={0}
        >
          <table
            className='table table-striped data-table table-sm data-preview-table data-preview-table--sample'
            aria-labelledby={headingId}
          >
            <thead>
              <tr>
                {columns.map(column => (
                  <th key={column} scope='col'>
                    {column || '(blank header)'}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => (
                <tr key={index}>
                  {columns.map(column => {
                    const value = Object.prototype.hasOwnProperty.call(row, column) ? row[column] : undefined
                    const display = formatDataPreviewValue(value)
                    return (
                      <td key={column} title={display}>
                        {display}
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className='data-comparison__incomplete'>
          {rows.length ? 'No columns found in this sample.' : 'No rows to display.'}
        </p>
      )}
    </section>
  )
}

export default DataComparisonSample
