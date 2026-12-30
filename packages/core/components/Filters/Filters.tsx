import { useState, useEffect, useMemo, useRef, useId } from 'react'
import './filters.css'
import parse from 'html-react-parser'

// CDC
import Button from '../elements/Button'
import type { ButtonVariant } from '../elements/Button'
import MultiSelect from '../MultiSelect'
import ComboBox from '../ComboBox'
import { Visualization } from '../../types/Visualization'
import { MultiSelectFilter, VizFilter } from '../../types/VizFilter'
import { addValuesToFilters } from '../../helpers/addValuesToFilters'
import { DimensionsType } from '../../types/Dimensions'
import NestedDropdown from '../NestedDropdown'
import { getNestedOptions } from './helpers/getNestedOptions'
import { getWrappingStatuses } from './helpers/filterWrapping'
import { handleSorting } from './helpers/handleSorting'
import { getChangedFilters } from './helpers/getChangedFilters'
import { getUniqueValues } from '../../helpers/getUniqueValues'
import { getQueryParams, updateQueryString } from '../../helpers/queryStringUtils'
import { applyQueuedActive } from './helpers/applyQueuedActive'
import Tabs from './components/Tabs'
import Dropdown from './components/Dropdown'
import FilterNote from './components/FilterNote'
import { publishAnalyticsEvent } from '../../helpers/metrics/helpers'
import { getVizSubType, getVizTitle } from '@cdc/core/helpers/metrics/utils'
import { hasVisibleVizFilters, isVisibleVizFilter } from '../../helpers/filterVisibility'

export const VIZ_FILTER_STYLE = {
  combobox: 'combobox',
  dropdown: 'dropdown',
  multiSelect: 'multi-select',
  nestedDropdown: 'nested-dropdown',
  pill: 'pill',
  tab: 'tab',
  tabSimple: 'tab-simple',
  tabBar: 'tab bar'
} as const

export type VizFilterStyle = (typeof VIZ_FILTER_STYLE)[keyof typeof VIZ_FILTER_STYLE]

export const filterStyleOptions = Object.values(VIZ_FILTER_STYLE)

type FilterProps = {
  dimensions?: DimensionsType
  config: Visualization
  setFilters: Function
  setConfig?: Function
  interactionLabel?: string
  filteredData?: any[] | Record<string, any[]>
  excludedData?: any[] | Record<string, any[]>
}

const Filters: React.FC<FilterProps> = ({
  config: visualizationConfig,
  dimensions,
  setFilters,
  interactionLabel = '',
  excludedData
}) => {
  const { filters, general, theme, filterBehavior } = visualizationConfig
  const filterValueData = excludedData ?? visualizationConfig.data
  const getApplyButtonVariant = (currentTheme?: string): ButtonVariant | undefined =>
    currentTheme === 'theme-blue' ? 'primary' : (currentTheme as ButtonVariant | undefined)
  const [showApplyButton, setShowApplyButton] = useState(false)
  // Handle Wrapping Filters
  const [wrappingFilters, setWrappingFilters] = useState<
    Record<string, { highestWrappedWidth: number; isDropdown: boolean }>
  >({})

  const wrappingFilterRefs = useRef({})

  useEffect(() => {
    const filterWrappingStatusesToUpdate = getWrappingStatuses(wrappingFilterRefs, wrappingFilters, filters)

    if (filterWrappingStatusesToUpdate.length) {
      const validStatuses = filterWrappingStatusesToUpdate.filter(Boolean) as [string, any][]
      setWrappingFilters({ ...wrappingFilters, ...Object.fromEntries(validStatuses) })
    }
  }, [filters, dimensions?.[0]])
  // end of Handle Wrapping Filters

  const initialActiveFilters = useMemo(() => {
    //if (!filteredData) return []
    return filters.map(filter => filter.active)
  }, [])

  const initialFiltersActive = useMemo(() => {
    const activeFilters = filters.map(filter => filter.active)
    return initialActiveFilters.every(filter => activeFilters.includes(filter))
  }, [filters])

  const changeFilterActive = (index, value) => {
    if (filterBehavior === 'Apply Button') setShowApplyButton(true)

    const newFilters = getChangedFilters([...filters], index, value, filterBehavior)
    setFilters(newFilters)

    publishAnalyticsEvent({
      vizType: visualizationConfig.type as any,
      vizSubType: getVizSubType(visualizationConfig),
      eventType: `${visualizationConfig.type}_filter_changed` as any,
      eventAction: 'change',
      eventLabel: interactionLabel,
      vizTitle: getVizTitle(visualizationConfig),
      specifics: `key: ${String(newFilters?.[index]?.columnName).toLowerCase()}, value: ${String(
        newFilters?.[index]?.active
      ).toLowerCase()}`
    })
  }

  const handleApplyButton = (newFilters: VizFilter[]) => {
    let needsQueryUpdate = false
    const queryParams = getQueryParams()
    newFilters.forEach(newFilter => {
      if (newFilter.queuedActive) {
        applyQueuedActive(newFilter)
        if (newFilter.setByQueryParameter && queryParams[newFilter.setByQueryParameter] !== newFilter.active) {
          queryParams[newFilter.setByQueryParameter] = newFilter.active
          needsQueryUpdate = true
        }
      }
    })
    if (needsQueryUpdate) {
      updateQueryString(queryParams)
    }

    setFilters(newFilters)

    publishAnalyticsEvent({
      vizType: visualizationConfig.type as any,
      eventType: `${visualizationConfig.type}_filter_applied` as any,
      eventAction: 'click',
      eventLabel: interactionLabel,
      vizTitle: getVizTitle(visualizationConfig),
      specifics: newFilters.map(f => f.active).join(',')
    })

    setShowApplyButton(false)
  }

  const handleFiltersReset = e => {
    let newFilters = [...filters]
    e.preventDefault()

    // reset to first item in values array.
    let needsQueryUpdate = false
    const queryParams = getQueryParams()
    newFilters.forEach((filter, i) => {
      if (filter.order !== 'data' && !filter.values?.length) {
        filter.values = getUniqueValues(
          Array.isArray(filterValueData) ? filterValueData : visualizationConfig.data,
          filter.columnName
        )
      }

      // Determine reset value based on filter configuration
      let resetValue

      // If filter has a resetLabel, reset to empty state (shows "- Select -")
      if (filter.resetLabel) {
        resetValue = filter.resetLabel
      }
      // If filter has a defaultValue, use that
      else if (filter.defaultValue) {
        resetValue = filter.defaultValue
      } else if (filter.order === 'data') {
        resetValue = vizFiltersWithValues[i]?.values[0]
      } else if (filter.values && filter.values.length > 0) {
        resetValue = handleSorting(filter).values[0]
      }

      // Handle multi-select filters
      if (filter.filterStyle === 'multi-select') {
        newFilters[i].active = resetValue ? [resetValue] : []
      } else {
        newFilters[i].active = resetValue
      }

      if (filter.setByQueryParameter && queryParams[filter.setByQueryParameter] !== newFilters[i].active) {
        queryParams[filter.setByQueryParameter] = newFilters[i].active
        needsQueryUpdate = true
      }
    })

    if (needsQueryUpdate) {
      updateQueryString(queryParams)
    }

    setFilters(newFilters)
    publishAnalyticsEvent({
      vizType: visualizationConfig.type as any,
      eventType: `${visualizationConfig.type}_filter_reset` as any,
      eventAction: 'click',
      eventLabel: interactionLabel,
      vizTitle: visualizationConfig?.title
    })
  }

  const mobileFilterStyle = useMemo(() => {
    if (!dimensions) return false
    const [width] = dimensions
    const isMobile = Number(width) < 768
    const isTabSimple = filters?.some(filter => filter.filterStyle === VIZ_FILTER_STYLE.tabSimple)

    return isMobile && filters?.length && !isTabSimple
  }, [dimensions?.[0]])

  const vizFiltersWithValues = useMemo(() => {
    // Here charts is using config.filters where maps is using a runtime value
    if (!filters) return []
    if (filters.fromHash) delete filters.fromHash // support for Maps config
    return addValuesToFilters(filters as VizFilter[], filterValueData)
  }, [filters, filterValueData])

  if (visualizationConfig?.filters?.length === 0) return <></>

  if (!hasVisibleVizFilters(filters)) return <></>

  const getClasses = () => {
    const { legend } = visualizationConfig || {}
    const legendClass = legend && !legend.hide && legend.position === 'top' ? 'mb-0' : null
    return ['filters-section', legendClass, 'w-100'].filter(Boolean)
  }

  const getNestedGroup = (singleFilter: VizFilter): string[] => {
    if (singleFilter.filterStyle !== 'nested-dropdown') return []
    return (singleFilter.queuedActive || [singleFilter.active, singleFilter.subGrouping?.active]) as [string, string]
  }

  const exclusions = (visualizationConfig as any).exclusions
  const getDescriptionsByValue = (columnName: string, descriptionSelector?: string): Record<string, string> => {
    if (!descriptionSelector) return {}
    const rows = Array.isArray(filterValueData) ? filterValueData : Object.values(filterValueData || {}).flat()
    return rows.reduce((acc, row) => {
      const value = row?.[columnName]
      const description = row?.[descriptionSelector]
      if (value === undefined || value === null || description === undefined || description === null) return acc
      const valueKey = String(value)
      if (!acc[valueKey] && String(description).trim()) {
        acc[valueKey] = String(description)
      }
      return acc
    }, {})
  }
  const excludedFilterValues = new Set((exclusions?.active ? exclusions.keys || [] : []).map(String))
  const isExcludedFilterValue = (value: string | number) => {
    return excludedFilterValues.has(String(value))
  }

  const visibleFilters = vizFiltersWithValues.filter(isVisibleVizFilter)
  const wrapperClasses = [
    'd-flex',
    'flex-wrap',
    'w-100',
    'filters-section__wrapper',
    'align-items-end',
    visibleFilters.length > 1 ? 'filters-section__wrapper--multiple' : 'filters-section__wrapper--single'
  ]

  return (
    <section className={getClasses().join(' ')}>
      {visualizationConfig.filterIntro && (
        <p className='filters-section__intro-text cove-prose mb-3'>{parse(visualizationConfig.filterIntro)}</p>
      )}
      <div className={wrapperClasses.join(' ')}>
        <>
          {vizFiltersWithValues.map((singleFilter: VizFilter, outerIndex) => {
            if (singleFilter.showDropdown === false) return
            const { label, filterStyle, columnName } = singleFilter as VizFilter
            const [nestedActiveGroup, nestedActiveSubGroup] = getNestedGroup(singleFilter)

            handleSorting(singleFilter)
            const multiSelectValues = singleFilter.values.filter(v => !isExcludedFilterValue(v))
            const descriptionLookup =
              singleFilter.optionDescriptions ||
              getDescriptionsByValue(singleFilter.columnName, singleFilter.descriptionSelector)

            const classList = [
              'single-filters',
              'form-group',
              mobileFilterStyle ? 'single-filters--dropdown' : `single-filters--${filterStyle}`
            ]
            const mobileExempt = ['nested-dropdown', 'multi-select', 'combobox', VIZ_FILTER_STYLE.tabSimple].includes(
              filterStyle
            )
            const { isDropdown } = wrappingFilters[columnName] || {}
            const showDefaultDropdown =
              ((filterStyle === 'dropdown' || mobileFilterStyle) && !mobileExempt) || isDropdown
            const hideLabelMargin = singleFilter.filterStyle === 'tab-simple' && !showDefaultDropdown
            return (
              <div
                className={classList.join(' ')}
                key={outerIndex}
                ref={el => (wrappingFilterRefs.current[columnName] = el)}
              >
                {label && (
                  <label
                    className={`font-weight-bold fw-bold mb-${hideLabelMargin ? '0' : '2'}`}
                    htmlFor={`filter-${outerIndex}`}
                  >
                    {label}
                  </label>
                )}
                <FilterNote note={singleFilter.note} hasLabel={Boolean(label?.trim())} />
                {showDefaultDropdown && (
                  <Dropdown
                    filter={singleFilter}
                    index={outerIndex}
                    label={label}
                    changeFilterActive={changeFilterActive}
                  />
                )}
                {['tab', 'tab bar', 'pill'].includes(filterStyle) && !mobileFilterStyle && (
                  <Tabs
                    filter={singleFilter}
                    index={outerIndex}
                    changeFilterActive={changeFilterActive}
                    theme={theme}
                  />
                )}
                {filterStyle === 'tab-simple' && !showDefaultDropdown && (
                  <Tabs
                    filter={singleFilter}
                    index={outerIndex}
                    changeFilterActive={changeFilterActive}
                    theme={theme}
                  />
                )}

                {filterStyle === 'multi-select' && (
                  <MultiSelect
                    options={multiSelectValues.map(v => ({ value: v, label: v }))}
                    fieldName={outerIndex}
                    updateField={(_section, _subSection, fieldName, value) => {
                      const defaultSelection =
                        singleFilter.defaultValue && !isExcludedFilterValue(singleFilter.defaultValue)
                          ? singleFilter.defaultValue
                          : multiSelectValues.length
                            ? [multiSelectValues[0]]
                            : []
                      const selection = value?.length ? value : defaultSelection
                      changeFilterActive(fieldName, selection)
                    }}
                    selected={singleFilter.active as string[]}
                    limit={(singleFilter as MultiSelectFilter).selectLimit || 5}
                    placeholder={singleFilter.resetLabel || '- Select -'}
                  />
                )}
                {filterStyle === 'nested-dropdown' && (
                  <NestedDropdown
                    activeGroup={nestedActiveGroup}
                    activeSubGroup={nestedActiveSubGroup}
                    displaySubgroupingOnly={singleFilter.displaySubgroupingOnly}
                    filterIndex={outerIndex}
                    options={getNestedOptions({
                      ...singleFilter,
                      descriptionsByValue: descriptionLookup
                    })}
                    listLabel={label}
                    handleSelectedItems={value => changeFilterActive(outerIndex, value)}
                    placeholder={singleFilter.resetLabel || '- Select -'}
                  />
                )}
                {filterStyle === 'combobox' && (
                  <ComboBox
                    options={singleFilter.values.map(v => ({
                      value: v,
                      label: v,
                      ...(descriptionLookup[String(v)] ? { description: descriptionLookup[String(v)] } : {})
                    }))}
                    fieldName={outerIndex}
                    updateField={(_section, _subSection, fieldName, value) => {
                      changeFilterActive(fieldName, value)
                    }}
                    selected={(singleFilter.queuedActive || singleFilter.active) as string}
                    label={label}
                  />
                )}
              </div>
            )
          })}
          {filterBehavior === 'Apply Button' ? (
            <div className='filters-section__buttons'>
              <Button
                variant={getApplyButtonVariant(general?.headerColor ? general.headerColor : theme)}
                onClick={e => {
                  handleApplyButton(filters)
                }}
                disabled={!showApplyButton}
                className='me-2'
              >
                Apply
              </Button>
              <Button variant='link' disabled={initialFiltersActive} onClick={handleFiltersReset}>
                Clear Filters
              </Button>
            </div>
          ) : (
            <></>
          )}
        </>
      </div>
    </section>
  )
}

export default Filters
