import { useId } from 'react'
import {
  dashboardConditionsSupportedForRow,
  getSharedFilterTargetOptions,
  SharedFilterTarget
} from '../../../../helpers/dashboardFilterTargets'
import { getColumnWidgetEntries } from '../../../../helpers/dashboardColumnWidgets'
import { DashboardConfig } from '../../../../types/DashboardConfig'
import { SharedFilter } from '../../../../types/SharedFilter'
import './FilterScope.css'

type Props = {
  config: DashboardConfig
  filter: SharedFilter
  onChange: (usedBy: SharedFilterTarget[]) => void
}

type DisplayVisualization = {
  type?: string
  title?: string
  general?: { title?: string }
  contentEditor?: { title?: string }
}

const typeLabels: Record<string, string> = {
  'data-bite': 'Data Bite',
  'markup-include': 'Markup Include',
  dashboardFilters: 'Filter',
  map: 'Map',
  chart: 'Chart',
  table: 'Table',
  'waffle-chart': 'Waffle Chart'
}

export default function FilterScope({ config, filter, onChange }: Props) {
  const { options } = getSharedFilterTargetOptions(config, filter)
  const optionKeys = new Set(options.map(String))
  const global = !filter.usedBy?.length
  const selected = global ? options : (filter.usedBy || []).filter(target => optionKeys.has(String(target)))
  const selectedKeys = new Set(selected.map(String))
  const messageId = useId()

  const toggle = (target: SharedFilterTarget, checked: boolean) => {
    const next = checked ? [...selected, target] : selected.filter(value => String(value) !== String(target))
    if (!next.length) return
    const nextKeys = new Set(next.map(String))
    // Checking the final unchecked target restores global scope (usedBy: []).
    const allSelected = checked && options.length > 0 && options.every(value => nextKeys.has(String(value)))
    onChange(allSelected ? [] : next)
  }

  const checkbox = (target: SharedFilterTarget, label: string, description: string) => {
    const isLastSelected = selectedKeys.size === 1 && selectedKeys.has(String(target))
    return (
      <label className='filter-scope__target'>
        <input
          type='checkbox'
          checked={selectedKeys.has(String(target))}
          disabled={isLastSelected}
          onChange={event => toggle(target, event.target.checked)}
          aria-label={label}
          aria-describedby={isLastSelected ? messageId : undefined}
        />
        <span>
          <span className='filter-scope__name' title={label}>
            {label}
          </span>
          {description && <span className='filter-scope__description'>{description}</span>}
          {isLastSelected && (
            <span id={messageId} className='filter-scope__description'>
              Keep at least one target selected.
            </span>
          )}
        </span>
      </label>
    )
  }

  return (
    <details className='filter-scope'>
      <summary>
        <span>Filter scope</span>
        <span className='filter-scope__summary'>
          {global ? 'Applies to everything' : `${selectedKeys.size} selected targets`}
        </span>
      </summary>
      <div className='filter-scope__body'>
        <p className='filter-scope__intro'>
          Select where this filter applies. Checkboxes appear on rows or individual components, depending on where their
          data is configured. To change which level has checkboxes, configure the data source on the row or on its
          individual components in the dashboard editor.
        </p>
        {!options.length && <p>No selectable rows or components are available.</p>}
        {config.rows.map((row, rowIndex) => {
          const rowTarget = options.find(target => String(target) === String(rowIndex))
          const supportsConditions = dashboardConditionsSupportedForRow(row)
          const hasRowCondition = supportsConditions && !!row.dashboardCondition
          const hasComponentCondition =
            supportsConditions &&
            !!row.dataKey &&
            row.columns?.some(column => getColumnWidgetEntries(column).some(entry => !!entry.dashboardCondition))
          const rowDescription = row.dataKey
            ? hasRowCondition && hasComponentCondition
              ? 'Apply filter to row and component visibility conditions and row data'
              : hasComponentCondition
              ? 'Apply filter to component visibility conditions and row data'
              : hasRowCondition
              ? 'Apply filter to row visibility condition and row data'
              : ''
            : hasRowCondition
            ? 'Apply filter to row visibility condition'
            : ''
          return (
            <section className='filter-scope__row' key={row.uuid ?? rowIndex} aria-label={`Row ${rowIndex + 1}`}>
              <div className='filter-scope__row-heading'>
                {rowTarget !== undefined ? (
                  checkbox(rowTarget, `Row ${rowIndex + 1}`, rowDescription)
                ) : (
                  <span className='filter-scope__name'>Row {rowIndex + 1}</span>
                )}
              </div>
              <div className='filter-scope__columns'>
                {row.columns?.map((column, columnIndex) => (
                  <div
                    className='filter-scope__column'
                    key={column.uuid ?? columnIndex}
                    style={{ gridColumn: `span ${Math.max(1, Math.min(12, Math.round(Number(column.width) || 12)))}` }}
                  >
                    {getColumnWidgetEntries(column).map(({ widget, dashboardCondition }) => {
                      const viz: DisplayVisualization | undefined = config.visualizations[widget]
                      const title =
                        viz?.type === 'markup-include'
                          ? viz.contentEditor?.title || widget
                          : viz?.general?.title || viz?.title || widget
                      const type = typeLabels[viz?.type || ''] || viz?.type || 'Component'
                      const selectable = optionKeys.has(widget)
                      return (
                        <div className='filter-scope__card' key={widget}>
                          {selectable ? (
                            checkbox(
                              widget,
                              title,
                              `${type}${
                                dashboardCondition && dashboardConditionsSupportedForRow(row)
                                  ? ' · Apply filter to visibility condition'
                                  : ''
                              }`
                            )
                          ) : (
                            <div>
                              <span className='filter-scope__name' title={title}>
                                {title}
                              </span>
                              <span className='filter-scope__description'>{type}</span>
                            </div>
                          )}
                        </div>
                      )
                    })}
                    {!getColumnWidgetEntries(column).length && (
                      <span className='filter-scope__description'>Empty column</span>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )
        })}
      </div>
    </details>
  )
}
