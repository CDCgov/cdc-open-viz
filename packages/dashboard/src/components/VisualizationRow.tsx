import DataTableStandAlone from '@cdc/core/components/DataTable/DataTableStandAlone'
import React, { Suspense, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import Toggle from './Toggle'
import cloneDeep from 'lodash/cloneDeep'
import { ConfigRow } from '../types/ConfigRow'
import { CdcChart, CdcMap, CdcDataBite, CdcWaffleChart, CdcMarkupInclude } from './DashboardChildRenderers'
import DashboardSharedFilters, { APIFilterDropdowns } from './DashboardFilters'
import { DashboardContext } from '../DashboardContext'
import { ViewPort } from '@cdc/core/types/ViewPort'
import { hasAuthoredWidgetEntries } from '../helpers/dashboardColumnWidgets'
import { getConditionEligibleColumns, getVisibleRowColumns } from '../helpers/dashboardRowVisibility'
import { getVizConfig } from '../helpers/getVizConfig'
import { TableConfig } from '@cdc/core/components/DataTable/types/TableConfig'
import CollapsibleVisualizationRow from './CollapsibleVisualizationRow'
import { type DashboardFilters } from '@cdc/core/types/DashboardFilters'
import ExpandCollapseButtons from './ExpandCollapseButtons'
import { ChartConfig } from '@cdc/chart/src/types/ChartConfig'
import { publishAnalyticsEvent } from '@cdc/core/helpers/metrics/helpers'
import { getVizTitle, getVizSubType } from '@cdc/core/helpers/metrics/utils'
import { getDatasetDisplayLabel } from '@cdc/core/helpers/dashboardDatasetLabels'

type VisualizationWrapperProps = {
  allExpanded: boolean
  children: React.ReactNode
  currentViewport: ViewPort
  groupName: string
  className: string
  collapsible?: boolean
}

const VisualizationWrapper: React.FC<VisualizationWrapperProps> = ({
  allExpanded,
  currentViewport,
  groupName,
  collapsible,
  className,
  children
}) => {
  return (
    <div className={className}>
      {collapsible ? (
        <CollapsibleVisualizationRow allExpanded={allExpanded} groupName={groupName} currentViewport={currentViewport}>
          {children}
        </CollapsibleVisualizationRow>
      ) : (
        <>
          {groupName !== '' ? <h3>{groupName}</h3> : <></>}
          {children}
        </>
      )}
    </div>
  )
}

type VizRowProps = {
  allExpanded: boolean
  filteredDataOverride?: Object[]
  groupName: string
  row: ConfigRow
  rowIndex: number
  inNoDataState: boolean
  setSharedFilter: Function
  clearSharedFilter: (key: string) => void
  hasActiveSharedFilter: (key: string) => boolean
  updateChildConfig: Function
  apiFilterDropdowns: APIFilterDropdowns
  currentViewport: ViewPort
  setAllExpanded?: (expanded: boolean) => void
  interactionLabel: string
  tableMediaControl?: React.ReactNode
}

const VisualizationRow: React.FC<VizRowProps> = ({
  allExpanded,
  filteredDataOverride,
  groupName,
  row,
  rowIndex: index,
  inNoDataState,
  setSharedFilter,
  clearSharedFilter,
  hasActiveSharedFilter,
  updateChildConfig,
  apiFilterDropdowns,
  currentViewport,
  setAllExpanded,
  interactionLabel = '',
  tableMediaControl
}) => {
  const { config, filteredData: dashboardFilteredData, data: rawData } = useContext(DashboardContext)
  const [toggledRow, setToggled] = useState<number>(0)
  const rowRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (row.toggle) setToggled(0)
  }, [config.activeDashboard, index])

  useEffect(() => {
    // Trigger window resize event when tab changes to force chart re-render
    if (row.toggle && toggledRow !== undefined) {
      // Use setTimeout to ensure the d-none class has been removed first
      setTimeout(() => {
        window.dispatchEvent(new Event('resize'))
      }, 50)
    }
  }, [toggledRow, row.toggle])

  const setupMinHeightEqualizer = (rowElement: HTMLElement, selectors: string[]) => {
    let items: HTMLElement[] = []
    const selector = selectors.join(', ')
    const resizeObserver = new ResizeObserver(() => equalizeHeights())

    const equalizeHeights = () => {
      items.forEach(item => {
        item.style.minHeight = ''
      })

      if (items.length <= 1) return

      let maxHeight = 0
      items.forEach(item => {
        const height = item.offsetHeight
        if (height > maxHeight) maxHeight = height
      })

      if (maxHeight > 0) {
        items.forEach(item => {
          item.style.minHeight = `${maxHeight}px`
        })
      }
    }

    const refreshItems = () => {
      const nextItems = Array.from(rowElement.querySelectorAll(selector)) as HTMLElement[]
      const nextSet = new Set(nextItems)

      items.forEach(item => {
        if (!nextSet.has(item)) {
          resizeObserver.unobserve(item)
          item.style.minHeight = ''
        }
      })

      nextItems.forEach(item => {
        if (!items.includes(item)) {
          resizeObserver.observe(item)
        }
      })

      items = nextItems
      equalizeHeights()
    }

    const mutationObserver = new MutationObserver(() => {
      refreshItems()
    })

    mutationObserver.observe(rowElement, { childList: true, subtree: true })
    refreshItems()

    return () => {
      mutationObserver.disconnect()
      resizeObserver.disconnect()
      items.forEach(item => {
        item.style.minHeight = ''
      })
    }
  }

  const visibleColumns = useMemo(
    () => getVisibleRowColumns(row, config, dashboardFilteredData, inNoDataState),
    [row, config, dashboardFilteredData, inNoDataState]
  )
  const visibleWidgets = visibleColumns.flat()
  const hasVisibleWidgets = visibleWidgets.length > 0

  const tp5CountInRow = visibleWidgets.reduce((count, widgetKey) => {
    const viz = config.visualizations[widgetKey]
    if (!viz) return count

    const isTp5DataBite = viz.type === 'data-bite' && (viz as any).biteStyle === 'tp5'
    const isTp5WaffleOrGauge =
      viz.type === 'waffle-chart' && (viz.visualizationType === 'TP5 Waffle' || viz.visualizationType === 'TP5 Gauge')
    const isTp5MarkupInclude = viz.type === 'markup-include' && (viz as any).contentEditor?.style === 'tp5'

    return isTp5DataBite || isTp5WaffleOrGauge || isTp5MarkupInclude ? count + 1 : count
  }, 0)
  const needsTP5AutoEqualization = tp5CountInRow > 1
  const shouldEqualizeRow = !!row.equalHeight || needsTP5AutoEqualization

  // Layer TP5 equalization for row-level title consistency and same-type internals.
  useLayoutEffect(() => {
    if (!shouldEqualizeRow) return

    const rowElement = rowRef.current
    if (!rowElement) return

    const cleanups = [
      // Cross-type TP5 title alignment in the row.
      setupMinHeightEqualizer(rowElement, [
        '.bite__style--tp5 .cdc-callout__heading',
        '.waffle__style--tp5 .cdc-callout__heading',
        '.gauge__style--tp5 .cdc-callout__heading',
        '.markup-include__style--tp5 .cdc-callout__heading'
      ]),
      // Same-type gauge internals alignment so gauge meters line up despite content variance.
      setupMinHeightEqualizer(rowElement, ['.gauge__style--tp5 .cove-gauge-chart__content'])
    ]

    return () => {
      cleanups.forEach(cleanup => cleanup())
    }
  }, [
    shouldEqualizeRow,
    hasVisibleWidgets,
    row.columns,
    config.activeDashboard,
    filteredDataOverride,
    dashboardFilteredData[index]
  ])

  const isFilterRow = visibleWidgets.some(widgetKey => config.visualizations[widgetKey]?.type === 'dashboardFilters')
  const needsEqualHeight = shouldEqualizeRow && !isFilterRow
  const _data = dashboardFilteredData[index] || row.formattedData || []
  const isMultiVizGroupRow = !!row.originalMultiVizColumn && !!filteredDataOverride

  if (!hasVisibleWidgets) return null

  const conditionEligibleColumns = getConditionEligibleColumns(row, dashboardFilteredData)

  const dataGroups =
    row.multiVizColumn &&
    _data.reduce((acc, dataRow) => {
      const groupKey = dataRow[row.multiVizColumn]
      if (!acc[groupKey]) acc[groupKey] = []
      acc[groupKey].push(dataRow)
      return acc
    }, {})

  if (dataGroups) {
    return (
      <React.Fragment key={`row__${index}`}>
        {/* Expand/Collapse All */}
        {!inNoDataState && row.expandCollapseAllButtons === true && (
          <ExpandCollapseButtons setAllExpanded={setAllExpanded} />
        )}
        {Object.keys(dataGroups).map(groupName => {
          const dataValue = dataGroups[groupName]
          const _row = cloneDeep(row) // clone the row to avoid mutating the original row
          const originalMultiVizColumn = _row.multiVizColumn // store original value before clearing
          _row.multiVizColumn = undefined // reset the multiVizColumn to avoid passing it to the child components
          _row.originalMultiVizColumn = originalMultiVizColumn // store for footnote filtering
          return (
            <VisualizationRow
              key={`row__${index}__${groupName}`}
              allExpanded={allExpanded}
              filteredDataOverride={dataValue}
              groupName={groupName}
              row={_row}
              rowIndex={index}
              setSharedFilter={setSharedFilter}
              updateChildConfig={updateChildConfig}
              apiFilterDropdowns={apiFilterDropdowns}
              currentViewport={currentViewport}
              inNoDataState={inNoDataState}
              interactionLabel={interactionLabel}
            />
          )
        })}
      </React.Fragment>
    )
  }

  return (
    <div
      ref={rowRef}
      className={`row${needsEqualHeight ? ' equal-height' : ''}${row.toggle ? ' toggle' : ''}`}
      key={`row__${index}`}
      data-row-index={index}
    >
      {row.toggle && !inNoDataState && (
        <Toggle row={row} visualizations={config.visualizations} active={toggledRow} setToggled={setToggled} />
      )}
      {row.columns.map((col, colIndex) => {
        if (!col.width) return null

        const widgets = visibleColumns[colIndex]
        const columnClass = `col-12 col-md-${col.width}`
        if (!widgets.length) {
          if (isMultiVizGroupRow || row.toggle) return null

          const hiddenByDashboardCondition = hasAuthoredWidgetEntries(col) && !conditionEligibleColumns[colIndex].length
          return (
            <div
              key={colIndex}
              className={`${columnClass}${hiddenByDashboardCondition ? ' dashboard-condition-hidden' : ''}`}
              data-dashboard-condition-hidden={hiddenByDashboardCondition || undefined}
            />
          )
        }

        return (
          <VisualizationWrapper
            key={colIndex}
            className={`${columnClass}${widgets.length > 1 ? ' dashboard-column--stack' : ''}${
              row.toggle && colIndex !== toggledRow ? ' d-none' : ''
            }`}
            allExpanded={allExpanded}
            currentViewport={currentViewport}
            groupName={groupName}
            collapsible={row.expandCollapseAllButtons}
          >
            {widgets.map(resolvedWidget => {
              const visualizationConfig = getVizConfig(
                resolvedWidget,
                index,
                config,
                rawData,
                dashboardFilteredData,
                filteredDataOverride,
                row.multiVizColumn || row.originalMultiVizColumn
              )

              const { type, table, dataKey } = visualizationConfig

              const setsSharedFilter =
                config.dashboard.sharedFilters &&
                config.dashboard.sharedFilters.filter(sharedFilter => sharedFilter.setBy === resolvedWidget).length > 0
              const setSharedFilterValue = setsSharedFilter
                ? config.dashboard.sharedFilters.filter(sharedFilter => sharedFilter.setBy === resolvedWidget)[0].active
                : undefined
              const tableLink = (
                <a
                  href={`#data-table-${dataKey}`}
                  className='margin-left-href'
                  onClick={() => {
                    publishAnalyticsEvent({
                      vizType: visualizationConfig.type,
                      vizSubType: getVizSubType(visualizationConfig),
                      eventType: `link_to_data_table_click`,
                      eventAction: 'click',
                      eventLabel: `${interactionLabel}`,
                      vizTitle: getVizTitle(visualizationConfig),
                      specifics: `table: #data-table-${dataKey}`
                    })
                  }}
                >
                  {getDatasetDisplayLabel(dataKey, config.datasets)} (Go to Table)
                </a>
              )

              const link =
                config.table && config.table.show && config.datasets && table && table.showDataTableLink
                  ? tableLink
                  : undefined
              return (
                <Suspense key={resolvedWidget} fallback={null}>
                  {type === 'chart' && (
                    <CdcChart
                      key={resolvedWidget}
                      config={visualizationConfig as ChartConfig}
                      dashboardConfig={config}
                      datasets={config.datasets}
                      setConfig={newConfig => {
                        updateChildConfig(resolvedWidget, newConfig)
                      }}
                      setSharedFilter={setsSharedFilter ? setSharedFilter : undefined}
                      isDashboard={true}
                      link={link}
                      interactionLabel={interactionLabel}
                    />
                  )}
                  {type === 'map' && (
                    <CdcMap
                      key={resolvedWidget}
                      config={visualizationConfig}
                      setConfig={newConfig => {
                        updateChildConfig(resolvedWidget, newConfig)
                      }}
                      showLoader={false}
                      setSharedFilter={setsSharedFilter ? setSharedFilter : undefined}
                      clearSharedFilter={setsSharedFilter ? clearSharedFilter : undefined}
                      hasActiveSharedFilter={setsSharedFilter ? hasActiveSharedFilter(resolvedWidget) : false}
                      setSharedFilterValue={setSharedFilterValue}
                      isDashboard={true}
                      link={link}
                      datasets={config.datasets}
                      interactionLabel={interactionLabel}
                    />
                  )}
                  {type === 'data-bite' && (
                    <CdcDataBite
                      key={resolvedWidget}
                      config={visualizationConfig}
                      rawData={rawData?.[visualizationConfig.dataKey] || []}
                      setConfig={newConfig => {
                        updateChildConfig(resolvedWidget, newConfig)
                      }}
                      isDashboard={true}
                      isEditor={config.editing === true}
                      interactionLabel={interactionLabel}
                    />
                  )}
                  {type === 'waffle-chart' && (
                    <CdcWaffleChart
                      key={resolvedWidget}
                      config={visualizationConfig}
                      rawData={rawData?.[visualizationConfig.dataKey] || []}
                      setConfig={newConfig => {
                        updateChildConfig(resolvedWidget, newConfig)
                      }}
                      isDashboard={true}
                      interactionLabel={interactionLabel}
                    />
                  )}
                  {type === 'markup-include' && (
                    <CdcMarkupInclude
                      key={resolvedWidget}
                      config={visualizationConfig}
                      datasets={config.datasets}
                      isDashboard={true}
                      setConfig={newConfig => {
                        updateChildConfig(resolvedWidget, newConfig)
                      }}
                      interactionLabel={interactionLabel}
                    />
                  )}
                  {type === 'dashboardFilters' && (
                    <DashboardSharedFilters
                      setConfig={newConfig => {
                        updateChildConfig(resolvedWidget, newConfig)
                      }}
                      key={resolvedWidget}
                      visualizationConfig={visualizationConfig as DashboardFilters}
                      apiFilterDropdowns={apiFilterDropdowns}
                      currentViewport={currentViewport}
                      interactionLabel={interactionLabel}
                    />
                  )}
                  {type === 'table' && (
                    <DataTableStandAlone
                      key={resolvedWidget}
                      updateConfig={newConfig => {
                        updateChildConfig(resolvedWidget, newConfig)
                      }}
                      visualizationKey={resolvedWidget}
                      config={visualizationConfig as TableConfig}
                      datasets={config.datasets}
                      viewport={currentViewport}
                      interactionLabel={interactionLabel}
                      mediaControl={tableMediaControl}
                    />
                  )}
                </Suspense>
              )
            })}
          </VisualizationWrapper>
        )
      })}
    </div>
  )
}

export default VisualizationRow
