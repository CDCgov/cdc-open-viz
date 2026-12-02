import { useState } from 'react'
import Button from '@cdc/core/components/elements/Button'
import Icon from '@cdc/core/components/ui/Icon'
import { displayGeoName } from '../../../../../helpers/displayGeoName'
import {
  getWorldGeographyLabel,
  type validateWorldGeography,
  worldCityOptions,
  worldGeographyOptions
} from '../../../../../helpers/worldGeography'

const issueMessages = {
  blank: 'Missing location',
  unknown: 'Unknown location',
  ambiguous: 'Multiple locations match',
  'no-boundary': 'No map boundary'
}
const ROWS_PER_PAGE = 50
const formatRows = (count: number) => `${count.toLocaleString()} ${count === 1 ? 'row' : 'rows'}`

type SupportedLocation = {
  label: string
  code?: string
  aliases?: string[]
  searchTerms: string[]
}

type SupportedLocationsProps = {
  title: string
  searchLabel: string
  options: readonly SupportedLocation[]
}

const SupportedLocations = ({ title, searchLabel, options }: SupportedLocationsProps) => {
  const [search, setSearch] = useState('')
  const [copyMessage, setCopyMessage] = useState('')
  const query = search.trim().toUpperCase()
  const locations = options.filter(({ searchTerms }) => searchTerms.some(term => term.includes(query)))

  const copyName = async (name: string) => {
    try {
      await navigator.clipboard.writeText(name)
      setCopyMessage(`${name} copied to clipboard.`)
    } catch {
      setCopyMessage(`Clipboard unavailable. Copy ${name} manually.`)
    }
  }

  return (
    <details className='world-geography-validation__details'>
      <summary>{title}</summary>
      <div className='world-geography-validation__search'>
        <label>
          {searchLabel}
          <input
            type='search'
            value={search}
            onChange={event => {
              setSearch(event.target.value)
              setCopyMessage('')
            }}
          />
        </label>
        <p className='world-geography-validation__hint' role='status'>
          {copyMessage ||
            (locations.length === 0
              ? 'No matches found.'
              : `${locations.length.toLocaleString()} ${locations.length === 1 ? 'location' : 'locations'}`)}
        </p>
        {locations.length > 0 && (
          <ul className='world-geography-validation__list' role='list' aria-label={title} tabIndex={0}>
            {locations.map(({ code, label, aliases }) => (
              <li
                key={code ?? label}
                className={`world-geography-validation__location${
                  code ? ' world-geography-validation__location--country' : ''
                }`}
              >
                {code && (
                  <Button
                    type='button'
                    size='sm'
                    variant='light'
                    flexCenter
                    className='world-geography-validation__copy'
                    aria-label={`Copy name: ${label}`}
                    title='Copy name'
                    onClick={() => copyName(label)}
                  >
                    <Icon display='copy' size={14} aria-hidden='true' />
                  </Button>
                )}
                <span>{label}</span>
                {code && <code>{code}</code>}
                {aliases && aliases.length > 0 && (
                  <span className='world-geography-validation__aliases'>Also accepts {aliases.join(' · ')}</span>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </details>
  )
}

type WorldGeographyValidationProps = {
  report: ReturnType<typeof validateWorldGeography> | null
}

const WorldGeographyValidation = ({ report }: WorldGeographyValidationProps) => {
  const [visibleMatchCount, setVisibleMatchCount] = useState(ROWS_PER_PAGE)
  const [visibleIssueCount, setVisibleIssueCount] = useState(ROWS_PER_PAGE)
  const unmatchedRows = report ? report.totalRows - report.matchedRows : 0
  const summaryState = unmatchedRows === 0 ? 'matched' : report?.matchedRows ? 'partial' : 'unmatched'

  return (
    <div className='world-geography-validation' role='region' aria-label='World map geography validation'>
      {report && (
        <>
          <div
            className='world-geography-validation__status'
            data-state={summaryState}
            role={summaryState === 'unmatched' ? 'alert' : 'status'}
            aria-label='Geography match summary'
          >
            {summaryState === 'unmatched'
              ? 'No rows match a map location.'
              : summaryState === 'partial'
              ? `${report.matchedRows.toLocaleString()} of ${formatRows(report.totalRows)} matched`
              : `${report.totalRows === 1 ? '' : 'All '}${formatRows(report.totalRows)} matched`}
          </div>
          {report.matchedRows > 0 && (
            <details className='world-geography-validation__details'>
              <summary>
                Matched locations{' '}
                <span className='world-geography-validation__count'>{formatRows(report.matchedRows)}</span>
              </summary>
              <ul
                className='world-geography-validation__list'
                role='list'
                aria-label='Matched map locations'
                tabIndex={0}
              >
                {report.matches.slice(0, visibleMatchCount).map(({ code, kind, rows, values }) => (
                  <li key={code} className='world-geography-validation__match'>
                    <div className='world-geography-validation__match-heading'>
                      <strong>{kind === 'city' ? displayGeoName(code) : getWorldGeographyLabel(code)}</strong>
                      {kind === 'city' ? (
                        <span className='world-geography-validation__match-kind'>City marker</span>
                      ) : (
                        <code title='Map code'>{code}</code>
                      )}
                      <span className='world-geography-validation__count'>{formatRows(rows)}</span>
                    </div>
                    <div className='world-geography-validation__source-values'>
                      <span className='world-geography-validation__description'>From your data</span>
                      <dl>
                        {values.map(({ value, rows }) => (
                          <div key={value} className='world-geography-validation__source-value'>
                            <dt>{value}</dt>
                            <dd className='world-geography-validation__count'>{formatRows(rows)}</dd>
                          </div>
                        ))}
                      </dl>
                    </div>
                  </li>
                ))}
              </ul>
              {report.matches.length > visibleMatchCount && (
                <Button
                  type='button'
                  size='sm'
                  variant='link'
                  onClick={() => setVisibleMatchCount(count => count + ROWS_PER_PAGE)}
                >
                  Show more matches
                </Button>
              )}
            </details>
          )}
          <details className='world-geography-validation__details'>
            <summary>
              Review issues <span className='world-geography-validation__count'>{formatRows(unmatchedRows)}</span>
            </summary>
            {unmatchedRows > 0 ? (
              <>
                <p className='world-geography-validation__hint'>Check the column or use a supported name or code.</p>
                <ul
                  className='world-geography-validation__list'
                  role='list'
                  aria-label='Geography issues by value'
                  tabIndex={0}
                >
                  {report.issues.slice(0, visibleIssueCount).map(({ value, rows, reason }) => (
                    <li key={value}>
                      <div>
                        <strong>{value || '(Blank)'}</strong>
                        <span className='world-geography-validation__description'>{issueMessages[reason]}</span>
                      </div>
                      <span className='world-geography-validation__count'>{formatRows(rows)}</span>
                    </li>
                  ))}
                </ul>
                {report.issues.length > visibleIssueCount && (
                  <Button
                    type='button'
                    size='sm'
                    variant='link'
                    onClick={() => setVisibleIssueCount(count => count + ROWS_PER_PAGE)}
                  >
                    Show more issues
                  </Button>
                )}
              </>
            ) : (
              <p className='world-geography-validation__hint'>No issues found.</p>
            )}
          </details>
        </>
      )}
      <SupportedLocations
        title='Supported countries'
        searchLabel='Search by name, alias, or code'
        options={worldGeographyOptions}
      />
      <SupportedLocations title='Supported cities' searchLabel='Search by city name' options={worldCityOptions} />
    </div>
  )
}

export default WorldGeographyValidation
