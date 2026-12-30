import { useId, useMemo } from 'react'

import type { DataDescription } from '../../types/DataDescription'

import './data-description.css'
import './data-preview-table.css'

const numberFormat = new Intl.NumberFormat(undefined, { maximumSignificantDigits: 8 })
const scientificFormat = new Intl.NumberFormat(undefined, { notation: 'scientific', maximumSignificantDigits: 8 })
const formatNumber = (value: number) =>
  (Math.abs(value) >= 1e9 || (value !== 0 && Math.abs(value) < 1e-4) ? scientificFormat : numberFormat).format(value)

const decimalPattern = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i

const isMissing = (value: unknown) =>
  value == null ||
  (typeof value === 'string' && value.trim() === '') ||
  (typeof value === 'number' && Number.isNaN(value))

const asRecord = (row: unknown) =>
  row && typeof row === 'object' && !Array.isArray(row) ? (row as Record<string, unknown>) : undefined

const getNumericValue = (value: unknown) => {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value !== 'string' || !decimalPattern.test(value.trim())) return undefined

  const numericValue = Number(value)
  return Number.isFinite(numericValue) ? numericValue : undefined
}

const getValueType = (value: unknown, numericValue: number | undefined) => {
  if (numericValue !== undefined) return 'Numeric'
  if (Array.isArray(value)) return 'Array'
  if (typeof value === 'string') return 'Text'
  if (typeof value === 'object') return 'Object'
  if (typeof value === 'boolean') return 'Boolean'
  if (typeof value === 'bigint') return 'Big integer'
  return 'Other'
}

type ColumnSummary = {
  count: number
  types: Set<string>
  distinct: Set<unknown>
  numericCount: number
  min: number
  max: number
  mean: number
}

const summarizeColumns = (data: unknown[]) => {
  const columns = new Map<string, ColumnSummary>()

  for (const row of data) {
    const record = asRecord(row)
    if (!record) continue

    for (const [name, value] of Object.entries(record)) {
      let column = columns.get(name)
      if (!column) {
        column = {
          count: 0,
          types: new Set(),
          distinct: new Set(),
          numericCount: 0,
          min: Infinity,
          max: -Infinity,
          mean: 0
        }
        columns.set(name, column)
      }
      if (isMissing(value)) continue

      const numericValue = getNumericValue(value)
      const type = getValueType(value, numericValue)
      column.count++
      column.types.add(type)
      if (type !== 'Array' && type !== 'Object') column.distinct.add(value)

      if (numericValue !== undefined) {
        const count = ++column.numericCount
        column.min = Math.min(column.min, numericValue)
        column.max = Math.max(column.max, numericValue)
        const difference = numericValue - column.mean
        // Scale before subtracting when values of opposite signs overflow the difference.
        column.mean += Number.isFinite(difference) ? difference / count : numericValue / count - column.mean / count
      }
    }
  }

  return [...columns.entries()]
}

const formatCell = (value: unknown) => {
  if (isMissing(value)) return '—'
  if (Array.isArray(value)) return '[Array]'
  if (typeof value === 'object') return '[Object]'
  return String(value)
}

const DescribeDataSelections = ({ dataDescription }: { dataDescription?: Partial<DataDescription> }) => {
  const headingId = useId()
  const { horizontal, series, singleRow, seriesKey, xKey, valueKeysTallSupport, ignoredKeys } = dataDescription ?? {}
  const notSelected = 'Not selected'
  const verticalMultipleSeries = horizontal === false && series === true
  const multipleRows = verticalMultipleSeries && singleRow === false
  const selections = [
    ['Data orientation', horizontal === true ? 'Horizontal' : horizontal === false ? 'Vertical' : notSelected],
    ['Series', series === true ? 'Multiple Series' : series === false ? 'One Series' : notSelected]
  ]

  if (verticalMultipleSeries) {
    selections.push([
      'Series layout',
      singleRow === true
        ? 'Series are in separate columns'
        : singleRow === false
        ? 'Series are in separate rows'
        : notSelected
    ])
  }
  if ((horizontal === true && series === true) || multipleRows) {
    selections.push(['Series column', seriesKey || notSelected])
  }
  if (multipleRows) {
    selections.push(
      ['Category, date, or geography column', xKey || notSelected],
      ['Numeric value columns', valueKeysTallSupport?.join(', ') || notSelected],
      ['Ignored columns', ignoredKeys?.join(', ') || 'None']
    )
  }

  return (
    <section className='data-description__selections' aria-labelledby={headingId}>
      <h3 id={headingId}>Describe Data selections</h3>
      <dl aria-live='polite'>
        {selections.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

type DataDescriptionPanelProps = {
  data: unknown[]
  sampleSize: number
  dataDescription?: Partial<DataDescription>
}

const DataDescriptionPanel = ({ data, sampleSize, dataDescription }: DataDescriptionPanelProps) => {
  const columns = useMemo(() => summarizeColumns(data), [data])
  const sample = data.slice(0, sampleSize)

  return (
    <div className='data-description'>
      <DescribeDataSelections dataDescription={dataDescription} />
      <p className='data-description__shape'>
        <strong>Original data</strong> · {data.length.toLocaleString()} {data.length === 1 ? 'row' : 'rows'} ×{' '}
        {columns.length.toLocaleString()} {columns.length === 1 ? 'column' : 'columns'}
      </p>

      {columns.length === 0 ? (
        <p>No tabular columns found in the imported data.</p>
      ) : (
        <>
          <div
            className='table-responsive data-preview-table__scroll data-description__table data-description__column-summary'
            role='region'
            aria-label='Column summary'
            tabIndex={0}
          >
            <table className='table table-striped data-table table-sm data-preview-table data-preview-table--summary'>
              <caption>Column summary</caption>
              <thead>
                <tr>
                  <th scope='col'>Column</th>
                  <th scope='col'>Inferred type</th>
                  <th scope='col'>Non-missing</th>
                  <th scope='col'>Missing</th>
                  <th scope='col'>Distinct</th>
                  <th scope='col'>Min</th>
                  <th scope='col'>Mean</th>
                  <th scope='col'>Max</th>
                </tr>
              </thead>
              <tbody>
                {columns.map(([name, { count, types, distinct, min, mean, max }]) => {
                  const type = types.size > 1 ? 'Mixed' : [...types][0] ?? 'Empty'
                  const numeric = type === 'Numeric'
                  return (
                    <tr key={name}>
                      <th scope='row'>{name || '(blank header)'}</th>
                      <td>{type}</td>
                      <td>{count.toLocaleString()}</td>
                      <td>{(data.length - count).toLocaleString()}</td>
                      <td>{types.has('Array') || types.has('Object') ? '—' : distinct.size.toLocaleString()}</td>
                      <td>{numeric ? formatNumber(min) : '—'}</td>
                      <td>{numeric ? formatNumber(mean) : '—'}</td>
                      <td>{numeric ? formatNumber(max) : '—'}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <p className='data-description__note'>
            Missing includes blank cells, nulls, absent fields, and NaN values. Numeric summaries include numeric text.
            Distinct counts use the original values and are available for columns without arrays or objects.
          </p>

          <div
            className='table-responsive data-preview-table__scroll data-description__table'
            role='region'
            aria-label='First rows'
            tabIndex={0}
          >
            <table className='table table-striped data-table table-sm data-preview-table data-preview-table--sample'>
              <caption>
                First {sample.length} {sample.length === 1 ? 'row' : 'rows'}
              </caption>
              <thead>
                <tr>
                  <th scope='col'>Row</th>
                  {columns.map(([name]) => (
                    <th scope='col' key={name}>
                      {name || '(blank header)'}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {sample.map((row, index) => {
                  const record = asRecord(row)
                  return (
                    <tr key={index}>
                      <th scope='row'>{index + 1}</th>
                      {columns.map(([name]) => {
                        const value =
                          record && Object.prototype.hasOwnProperty.call(record, name) ? record[name] : undefined
                        const display = formatCell(value)
                        return (
                          <td key={name} title={display}>
                            {display}
                          </td>
                        )
                      })}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  )
}

export default DataDescriptionPanel
