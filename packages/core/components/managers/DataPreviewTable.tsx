import { useState, useMemo, useEffect, memo } from 'react'
import { useTable, useFlexLayout, useGlobalFilter, useSortBy, useResizeColumns, usePagination } from 'react-table'
import { useDebounce } from 'use-debounce'
import { MdNavigateBefore, MdNavigateNext } from 'react-icons/md'
import { prepareSearchQuery } from '../../helpers/cove/search'
import Button from '../elements/Button'
import { SortIcon } from '../DataTable/components/SortIcon'
import { formatDataPreviewValue } from '../../helpers/formatDataPreviewValue'

import '../DataTable/data-table.css'
import './data-preview-table.css'

const TableFilter = memo(({ globalFilter, setGlobalFilter = () => {}, disabled = false }: any) => {
  const [filterValue, setFilterValue] = useState(globalFilter ?? '')

  const [debouncedValue] = useDebounce(filterValue, 200)

  useEffect(() => {
    if ('string' === typeof debouncedValue && typeof setGlobalFilter === 'function') {
      const nextFilter = debouncedValue.trim() ? debouncedValue : undefined
      if (nextFilter !== globalFilter) {
        setGlobalFilter(nextFilter)
      }
    }
  }, [debouncedValue, globalFilter, setGlobalFilter])

  const onChange = e => {
    setFilterValue(e.target.value)
  }

  return (
    <input
      className='filter'
      value={filterValue}
      onChange={onChange}
      type='search'
      aria-label='Filter preview data'
      placeholder='Filter...'
      disabled={disabled}
    />
  )
})

const Header = memo(({ globalFilter, data, setGlobalFilter }: any) => (
  <header className='data-table-header data-preview-table__header'>
    <h2>Data Preview</h2>
    <TableFilter globalFilter={globalFilter || ''} setGlobalFilter={setGlobalFilter} disabled={null === data} />
  </header>
))

const Footer = memo(({ previousPage, nextPage, canPreviousPage, canNextPage, pageNumber, totalPages }: any) => (
  <nav className='data-preview-pagination' aria-label='Data preview pagination'>
    <Button
      variant='secondary'
      size='sm'
      onClick={previousPage}
      disabled={!canPreviousPage}
      title='Previous Page'
      flexCenter
    >
      <MdNavigateBefore />
    </Button>
    <span aria-live='polite' aria-atomic='true'>
      Page {pageNumber} of {totalPages}
    </span>
    <Button variant='secondary' size='sm' onClick={nextPage} disabled={!canNextPage} title='Next Page' flexCenter>
      <MdNavigateNext />
    </Button>
  </nav>
))

const PlaceholderTable = () => {
  return (
    <section className='no-data'>
      <section className='no-data-message'>
        <section>
          <h3>No Data</h3>
          <p>Import data to preview</p>
        </section>
      </section>
      <div className='table-container mt-2'>
        <table className='editor data-table data-preview-table' role='table'>
          <thead>
            <tr>
              <th scope='col' colSpan={1} role='columnheader'></th>
              <th scope='col' colSpan={1} role='columnheader'></th>
              <th scope='col' colSpan={1} role='columnheader'></th>
            </tr>
          </thead>
          <tbody>
            <>
              {[...Array(10)].map((_, i) => (
                <tr key={i}>
                  <td></td>
                  <td></td>
                  <td></td>
                </tr>
              ))}
            </>
          </tbody>
        </table>
      </div>
    </section>
  )
}

export const EmptyDataPreview = () => (
  <>
    <Header data={null} />
    <PlaceholderTable />
  </>
)

const DataPreviewTable = ({ data: tableData, label = 'Data Preview' }: { data: object[]; label?: string }) => {
  const tableColumns = useMemo(() => {
    const columns = new Set<string>()
    tableData.forEach(row => Object.keys(row ?? {}).forEach(column => columns.add(column)))

    return [...columns].map(columnName => {
      const columnConfig = {
        id: `column-${columnName}`,
        accessor: row => {
          const value = row?.[columnName]
          if (value == null || typeof value === 'string' || typeof value === 'number') return value
          return formatDataPreviewValue(value)
        },
        Header: columnName
      }

      return columnConfig
    })
  }, [tableData])

  const filterTypes = useMemo(
    () => ({
      coveSearch: (rows, columnIds, filterValue) => {
        const search = prepareSearchQuery(filterValue)
        if (!search.hasQuery) return rows

        return rows.filter(row => {
          const rowValues = columnIds.map(columnId => row.values[columnId])
          return search.matches(rowValues.join(' '))
        })
      }
    }),
    []
  )

  const {
    getTableProps,
    getTableBodyProps,
    headerGroups,
    state: { pageIndex, globalFilter, sortBy },
    prepareRow,
    setGlobalFilter,
    page,
    canPreviousPage,
    canNextPage,
    pageCount,
    nextPage,
    previousPage
  } = useTable(
    {
      columns: tableColumns,
      data: tableData,
      initialState: { pageSize: 25 },
      filterTypes,
      globalFilter: 'coveSearch'
    },
    useFlexLayout,
    useGlobalFilter,
    useSortBy,
    useResizeColumns,
    usePagination
  )

  const footerProps = {
    previousPage,
    nextPage,
    canPreviousPage,
    canNextPage,
    pageNumber: pageIndex + 1,
    totalPages: pageCount
  }

  return (
    <>
      <Header data={tableData} setGlobalFilter={setGlobalFilter} globalFilter={globalFilter} />
      <div
        className='table-responsive data-preview-table__scroll'
        role='region'
        aria-label='Preview table'
        tabIndex={0}
      >
        <table
          className='mt-2 table table-striped data-table table-sm data-preview-table'
          aria-label={label}
          {...getTableProps()}
        >
          <thead>
            {headerGroups.map(headerGroup => {
              const { key, ...headerGroupProps } = headerGroup.getHeaderGroupProps()
              return (
                <tr key={key} {...headerGroupProps}>
                  {headerGroup.headers.map(column => {
                    const { key: columnKey, ...headerProps } = column.getHeaderProps()
                    const { onClick } = column.getSortByToggleProps()
                    const ascending = column.isSorted ? !column.isSortedDesc : undefined
                    return (
                      <th
                        key={columnKey}
                        scope='col'
                        {...headerProps}
                        aria-sort={sortBy[0]?.id === column.id ? (ascending ? 'ascending' : 'descending') : undefined}
                        title={column.Header}
                      >
                        <button type='button' className='data-preview-table__sort-button' onClick={onClick}>
                          <span className='data-preview-table__column-label'>{column.Header || '(blank header)'}</span>
                          <SortIcon ascending={ascending} />
                        </button>
                        <div {...column.getResizerProps()} className='resizer' />
                      </th>
                    )
                  })}
                </tr>
              )
            })}
          </thead>
          <tbody {...getTableBodyProps()}>
            {page.map(row => {
              prepareRow(row)
              const { key, ...rowProps } = row.getRowProps()
              return (
                <tr key={key} {...rowProps}>
                  {row.cells.map(cell => {
                    const { key: cellKey, ...cellProps } = cell.getCellProps()
                    return (
                      <td key={cellKey} {...cellProps} title={cell.value}>
                        {cell.render('Cell')}
                      </td>
                    )
                  })}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {pageCount > 0 && <Footer {...footerProps} />}
      <p className='data-preview-table__status' aria-live='polite' aria-atomic='true'>
        {pageCount === 0 && 'No matching rows'}
      </p>
    </>
  )
}

export default DataPreviewTable
