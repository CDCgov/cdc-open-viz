import React, { useContext, useEffect, useState } from 'react'
import { useDrop } from 'react-dnd'
import Button from '@cdc/core/components/elements/Button'

import { DashboardContext, DashboardDispatchContext } from '../DashboardContext'
import { DashboardCopyPasteContext } from '../DashboardCopyPasteContext'
import type { CopiedDashboardWidget } from '../helpers/cloneDashboardWidget'
import Widget from './Widget/Widget'
import { getColumnWidgetEntries } from '../helpers/dashboardColumnWidgets'
import { dashboardConditionsSupportedForRow } from '../helpers/dashboardFilterTargets'
import type { ConfigRow } from '../types/ConfigRow'

type ColumnProps = {
  // column data passed from parent
  data: ConfigRow['columns'][number]
  // row index
  rowIdx: number
  // column index
  colIdx: number
  // toggle row
  toggleRow: boolean
}

const formatSummaryList = items => {
  const summaryItems = items.filter(Boolean)
  if (!summaryItems.length) return undefined

  return summaryItems.join(', ')
}

const getDashboardFiltersTitle = (config, sharedFilters = []) => {
  const filters = config.sharedFilterIndexes?.map(index => sharedFilters[Number(index)]).filter(Boolean) || []
  return formatSummaryList(
    filters.map(
      filter =>
        filter.key?.trim() ||
        filter.columnName ||
        filter.apiFilter?.textSelector ||
        filter.apiFilter?.valueSelector ||
        filter.queryParameter
    )
  )
}

const handleTitle = (config, sharedFilters = []) => {
  if (!config) return
  if (config.type === 'map') return config.general.title
  if (config.type === 'markup-include') return config.contentEditor?.title
  if (config.type === 'dashboardFilters') return getDashboardFiltersTitle(config, sharedFilters)
  if (config.type === 'table') return config.table?.label
  return config.title
}

const isCrossDashboardPaste = (copiedWidget: CopiedDashboardWidget, activeDashboard?: number) =>
  copiedWidget.sourceDashboardIndex !== undefined &&
  activeDashboard !== undefined &&
  copiedWidget.sourceDashboardIndex !== activeDashboard

type ColumnSlotProps = Omit<ColumnProps, 'data'> & {
  className: string
  entryIndex?: number
  widgetKey?: string
  canReorder?: boolean
}

const ColumnSlot: React.FC<ColumnSlotProps> = ({
  rowIdx,
  colIdx,
  toggleRow,
  className,
  entryIndex,
  widgetKey,
  canReorder
}) => {
  const { config } = useContext(DashboardContext)
  const dispatch = useContext(DashboardDispatchContext)
  const { copiedWidget, clearCopiedWidget } = useContext(DashboardCopyPasteContext)

  const [{ isOver, canDrop }, drop] = useDrop(
    () => ({
      accept: 'vis-widget',
      drop: () => ({
        rowIdx,
        colIdx,
        ...(entryIndex === undefined ? {} : { entryIdx: entryIndex })
      }),
      canDrop: (item: { rowIdx?: number; colIdx?: number; uid?: string }) =>
        !widgetKey || (canReorder && item.rowIdx === rowIdx && item.colIdx === colIdx && item.uid !== widgetKey),
      collect: monitor => ({
        isOver: monitor.isOver(),
        canDrop: !!monitor.canDrop()
      })
    }),
    [config.activeDashboard, rowIdx, colIdx, entryIndex, widgetKey, canReorder]
  )

  const widget = widgetKey ? config?.visualizations[widgetKey] : null
  const classNames = [className]

  if (isOver && canDrop) {
    classNames.push('column--drop')
  }

  if (widget) {
    classNames.push('column--populated')
  } else if (copiedWidget) {
    classNames.push('column--paste-ready')
  }

  const pasteCopiedWidget = () => {
    if (!copiedWidget || widgetKey) return

    dispatch({
      type: 'CLONE_VISUALIZATION',
      payload: {
        copiedWidget,
        rowIdx,
        colIdx,
        ...(entryIndex === undefined ? {} : { entryIdx: entryIndex }),
        isCrossDashboardPaste: isCrossDashboardPaste(copiedWidget, config.activeDashboard)
      }
    })
    clearCopiedWidget()
  }

  return (
    <div
      className={classNames.join(' ')}
      ref={drop}
      onClick={pasteCopiedWidget}
      onKeyDown={event => {
        if (!copiedWidget || widgetKey) return
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          pasteCopiedWidget()
        }
      }}
      role={!widgetKey && copiedWidget ? 'button' : undefined}
      tabIndex={!widgetKey && copiedWidget ? 0 : undefined}
    >
      {widget ? (
        <Widget
          title={handleTitle(widget, config.dashboard?.sharedFilters)}
          widgetConfig={{ ...widget, rowIdx, colIdx, entryIdx: entryIndex, uid: widgetKey }}
          type={widget.visualizationType || (widget.type === 'map' ? widget.general?.geoType : widget.type)}
          toggleRow={toggleRow}
          widgetInRow
        />
      ) : (
        <p className='builder-column__text'>
          {copiedWidget ? (
            'Click here to paste copied component or drag and drop a new visualization'
          ) : (
            <>
              Drag and drop <br /> visualization
            </>
          )}
        </p>
      )}
    </div>
  )
}

const Column: React.FC<ColumnProps> = ({ data, rowIdx, colIdx, toggleRow }) => {
  const { config } = useContext(DashboardContext)
  const entries = getColumnWidgetEntries(data)
  const [openSlotAt, setOpenSlotAt] = useState<number>()
  const row = config.rows[rowIdx]
  const supportsStacks = dashboardConditionsSupportedForRow(row)
  const canAddToStack = supportsStacks && row.columns.filter(column => column.width).length > 1
  const widthClass = `column-size--${data.width}`
  const slotProps = { rowIdx, colIdx, toggleRow }

  useEffect(() => {
    if (openSlotAt !== undefined && (openSlotAt !== entries.length || !canAddToStack)) setOpenSlotAt(undefined)
  }, [entries.length, openSlotAt, canAddToStack])

  if (!entries.length || !supportsStacks) {
    return <ColumnSlot {...slotProps} className={`builder-column ${widthClass}`} widgetKey={entries[0]?.widget} />
  }

  return (
    <div className={`builder-column builder-column--stack ${widthClass}`}>
      {entries.map((entry, entryIndex) => (
        <ColumnSlot
          {...slotProps}
          key={entry.widget}
          className='builder-column--stack__slot'
          entryIndex={entryIndex}
          widgetKey={entry.widget}
          canReorder
        />
      ))}
      {canAddToStack &&
        (openSlotAt === entries.length ? (
          <ColumnSlot {...slotProps} className='builder-column--stack__slot' entryIndex={entries.length} />
        ) : (
          <Button type='button' variant='light' size='sm' onClick={() => setOpenSlotAt(entries.length)}>
            Add to this column
          </Button>
        ))}
    </div>
  )
}

export default Column
