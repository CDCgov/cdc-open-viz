import Button from '@cdc/core/components/elements/Button'

import { displaySize } from '../helpers/displaySize'

export type DataSourceRow = {
  key: string
  name: string
  size?: number
  format?: string
  onPreview: () => void
  onDownload?: () => void
  onEdit: () => void
  onRemove: () => void
}

const DataSourceTable = ({ title, rows }: { title: string; rows: DataSourceRow[] }) => (
  <>
    <h2 className='data-source-heading'>{title}</h2>
    <div className='data-source-table-wrap' role='region' aria-label='Dataset list' tabIndex={0}>
      <table className='data-source-table' aria-label={title}>
        <thead>
          <tr>
            <th scope='col'>File</th>
            <th scope='col'>Size</th>
            <th scope='col'>Type</th>
            <th scope='col'>Actions</th>
            <th scope='col'>Edit</th>
            <th scope='col'>Delete</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ key, name, size, format, onPreview, onDownload, onEdit, onRemove }) => (
            <tr key={key}>
              <td>{name}</td>
              <td>{displaySize(size)}</td>
              <td>{format}</td>
              <td>
                <div className='data-source-table__actions'>
                  <Button variant='link' onClick={onPreview}>
                    Preview
                  </Button>
                  <Button variant='link' disabled={!onDownload} onClick={onDownload}>
                    Download
                  </Button>
                </div>
              </td>
              <td>
                <Button variant='link' onClick={onEdit}>
                  Edit
                </Button>
              </td>
              <td>
                <Button variant='link' onClick={onRemove}>
                  Remove
                </Button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  </>
)

export default DataSourceTable
