import { Select, TextField } from '../Inputs'
import Tooltip from '../../ui/Tooltip'
import Icon from '../../ui/Icon'
import { Visualization } from '../../../types/Visualization'
import { UpdateFieldFunc } from '../../../types/UpdateFieldFunc'
import cloneDeep from 'lodash/cloneDeep'
import flatten from 'lodash/flatten'
import uniq from 'lodash/uniq'
import { MultiSelectFilter, VizFilter, VizFilterStyle } from '../../../types/VizFilter'
import { handleSorting } from '../../Filters/helpers/handleSorting'
import { visualizationFilterOrderOptions } from '../../../helpers/filterOrderOptions'
import { filterStyleOptions } from '../../Filters'
import GroupedList from '../GroupedList'

import FilterOrder from './components/FilterOrder'
import { useMemo, useState } from 'react'
import MultiSelect from '../../MultiSelect'
import NestedDropdownEditor from './NestedDropdownEditor'
import { Draggable } from '@hello-pangea/dnd'
import {
  Accordion,
  AccordionItem,
  AccordionItemButton,
  AccordionItemHeading,
  AccordionItemPanel
} from 'react-accessible-accordion'
import Button from '../../elements/Button'
import { createVizFilter } from '../../../helpers/createVizFilter'

type VizFilterProps = {
  config: Visualization
  updateField: UpdateFieldFunc<string | VizFilter[] | VizFilter>
  rawData: Object[]
  hasFootnotes?: boolean
}

const VizFilterEditor: React.FC<VizFilterProps> = ({ config, updateField, rawData, hasFootnotes }) => {
  const [isNestedDragHovered, setIsNestedDragHovered] = useState(false)
  const dataColumns = useMemo(() => {
    return uniq(flatten(rawData?.map(row => Object.keys(row))))
  }, [rawData])
  const editableFilters = useMemo(
    () => (config.filters || []).map((filter, index) => ({ filter, index })).filter(({ filter }) => filter.type !== 'url'),
    [config.filters]
  )

  // Helper function to get filter values from various sources
  const getFilterValues = (filter: VizFilter) => {
    if (filter.values && filter.values.length > 0) return filter.values
    if (filter.orderedValues && filter.orderedValues.length > 0) return filter.orderedValues
    if (filter.columnName && rawData && rawData.length > 0) {
      return uniq(rawData.map(row => row[filter.columnName]))
    }
    return []
  }

  const removeFilter = index => {
    let filters = cloneDeep(config.filters)

    filters.splice(index, 1)

    updateField(null, null, 'filters', filters)
  }

  const updateFilterProp = (prop, filterIndex, value) => {
    updateField('filters', filterIndex, prop, value)
  }

  const updateFilterDefaultValue = (index, value) => {
    const filters = cloneDeep(config.filters)
    const currentFilter = { ...filters[index], orderedValues: filters[index].values }
    currentFilter.defaultValue = value
    currentFilter.active = value
    filters[index] = currentFilter
    updateField(null, null, 'filters', filters)
  }

  const updateFilterStyle = (index, style: VizFilterStyle) => {
    const filters = cloneDeep(config.filters)
    const currentFilter = { ...filters[index], orderedValues: filters[index].values }
    currentFilter.filterStyle = style
    if (style === 'multi-select') {
      currentFilter.active = Array.isArray(currentFilter.active) ? currentFilter.active : [currentFilter.active]
    } else if (Array.isArray(currentFilter.active)) {
      currentFilter.active = currentFilter.active[0]
    }
    if (style === 'nested-dropdown') {
      currentFilter.showDropdown = true
      if (currentFilter.order === 'data') {
        currentFilter.order = 'asc'
        delete currentFilter.orderedValues
        delete currentFilter.orderColumn
      }
    }
    filters[index] = currentFilter
    updateField(null, null, 'filters', filters)
  }

  const handleNameChange = (filterIndex, columnName) => {
    const values = uniq(rawData.map(row => row[columnName]))
    const copiedFilter = { ...cloneDeep(config.filters[filterIndex]), columnName, values }
    handleSorting(copiedFilter) // sorts dropdown values in place
    copiedFilter.active = copiedFilter.values[0]
    const newFilters = config.filters.map((filter, index) => {
      if (index === filterIndex) return copiedFilter
      return filter
    })
    updateField(null, null, 'filters', newFilters)
  }

  const addNewFilter = () => {
    const filters = config.filters ? [...config.filters] : []
    const newVizFilter = createVizFilter({ showDropdown: true })
    filters.push(newVizFilter)
    updateField(null, null, 'filters', filters)
  }

  const handleFilterOrder = (idx1, idx2, filterIndex) => {
    const filter = config.filters[filterIndex]
    // Create a shallow copy of the filter values array & update position of the values
    const updatedValues = [...(filter.orderedValues || filter.values)]

    const [movedItem] = updatedValues.splice(idx1, 1)
    updatedValues.splice(idx2, 0, movedItem)

    const filtersCopy = cloneDeep(config.filters)
    const filterItem = { ...filtersCopy[filterIndex] }

    // Overwrite filterItem.values since thats what we map through in the editor panel
    filterItem.values = updatedValues
    filterItem.orderedValues = updatedValues
    filterItem.active = filterItem.defaultValue ? filterItem.defaultValue : updatedValues[0]

    filterItem.order = 'cust'

    // Update the filters
    filtersCopy[filterIndex] = filterItem
    updateField(null, null, 'filters', filtersCopy)
  }

  const getParentFilterOptions = (index: number): { label: string; value: number }[] => {
    return config.filters
      .filter((f, i) => i !== index)
      .map(({ label, columnName, id }) => ({ label: label || columnName, value: id }))
  }

  const handleFilterReorder = (idx1: number, idx2: number) => {
    if (idx1 === undefined || idx2 === undefined || idx1 === idx2) return
    const sourceIndex = editableFilters[idx1]?.index
    const destinationIndex = editableFilters[idx2]?.index
    if (sourceIndex === undefined || destinationIndex === undefined) return
    const filters = cloneDeep(config.filters)
    const [movedFilter] = filters.splice(sourceIndex, 1)
    filters.splice(destinationIndex, 0, movedFilter)
    updateField(null, null, 'filters', filters)
  }

  return (
    <>
      {config.filters && (
        <>
          <Select
            value={config.filterBehavior}
            fieldName='filterBehavior'
            label='Filter Behavior'
            updateField={updateField}
            options={['Apply Button', 'Filter Change']}
            tooltip={
              <Tooltip style={{ textTransform: 'none' }}>
                <Tooltip.Target>
                  <Icon display='question' style={{ marginLeft: '0.5rem' }} />
                </Tooltip.Target>
                <Tooltip.Content>
                  <p>
                    The Apply Button option changes the visualization when the user clicks "apply". The Filter Change
                    option immediately changes the visualization when the selection is changed.
                  </p>
                </Tooltip.Content>
              </Tooltip>
            }
          />
          <TextField
            type='textarea'
            className='filter-editor__compact-textarea'
            label='Filter intro text'
            value={config.filterIntro}
            updateField={updateField}
            fieldName='filterIntro'
          />
          <br />
          <GroupedList
            items={editableFilters}
            label='Filters'
            droppableId='filters_list'
            onDragEnd={({ source, destination }) => {
              if (!destination) return
              handleFilterReorder(source.index, destination.index)
            }}
            renderItem={({ filter, index: filterIndex }, index) => (
              <Draggable
                key={filter.id || `filter-${filterIndex}`}
                draggableId={`filter-${filter.id || filterIndex}`}
                index={index}
                isDragDisabled={isNestedDragHovered}
              >
                {(provided, snapshot) => (
                  <div
                    ref={provided.innerRef}
                    {...provided.draggableProps}
                    {...provided.dragHandleProps}
                    className={snapshot.isDragging ? 'currently-dragging' : ''}
                    style={provided.draggableProps.style}
                  >
                    <Accordion allowZeroExpanded preExpanded={['panel']}>
                      <AccordionItem uuid='panel' className='series-item series-item--chart'>
                        <AccordionItemHeading className='series-item__title'>
                          <AccordionItemButton className='accordion__button'>
                            <Icon display='move' size={15} style={{ cursor: 'default' }} />
                            {filter.label || filter.columnName || `Filter ${filterIndex + 1}`}
                          </AccordionItemButton>
                        </AccordionItemHeading>
                        <AccordionItemPanel>
                          <div className='series-item__panel-actions'>
                            <Button
                              type='button'
                              variant='danger'
                              size='sm'
                              className='grouped-list__remove'
                              onClick={event => {
                                event.preventDefault()
                                removeFilter(filterIndex)
                              }}
                            >
                              Remove
                            </Button>
                          </div>
                          <Select
                            value={filter.filterStyle}
                            fieldName='filterStyle'
                            label='Filter Style'
                            updateField={(_section, _subsection, _field, value) =>
                              updateFilterStyle(filterIndex, value)
                            }
                            options={filterStyleOptions}
                          />

                          {filter.filterStyle !== 'nested-dropdown' ? (
                            <>
                              <Select
                                value={filter.columnName}
                                fieldName='columnName'
                                label='Filter'
                                updateField={(_section, _subsection, _field, value) =>
                                  handleNameChange(filterIndex, value)
                                }
                                options={dataColumns}
                                initial='- Select Option -'
                              />
                              {filter.filterStyle === 'combobox' && (
                                <Select
                                  value={filter.descriptionSelector || ''}
                                  fieldName='descriptionSelector'
                                  label='Description Field'
                                  tooltip={
                                    <Tooltip style={{ textTransform: 'none' }}>
                                      <Tooltip.Target>
                                        <Icon display='question' style={{ marginLeft: '0.5rem' }} />
                                      </Tooltip.Target>
                                      <Tooltip.Content>
                                        <p>Optional plain-text description line shown below each option label.</p>
                                      </Tooltip.Content>
                                    </Tooltip>
                                  }
                                  updateField={(_section, _subsection, _field, value) =>
                                    updateFilterProp('descriptionSelector', filterIndex, value)
                                  }
                                  options={dataColumns}
                                  initial='- Select Option -'
                                />
                              )}
                              {filter.columnName && (
                                <Select
                                  value={filter.defaultValue}
                                  options={
                                    filter.resetLabel
                                      ? [filter.resetLabel, ...getFilterValues(filter)]
                                      : getFilterValues(filter)
                                  }
                                  updateField={(_section, _subSection, _key, value) => {
                                    updateFilterDefaultValue(filterIndex, value)
                                  }}
                                  label={`Filter Default Value${filter.columnName ? ` (${filter.columnName})` : ''
                                    }`}
                                  initial='Select'
                                />
                              )}

                              <label>
                                <span className='edit-label column-heading'>Label</span>
                                <input
                                  type='text'
                                  value={filter.label}
                                  onChange={e => {
                                    updateFilterProp('label', filterIndex, e.target.value)
                                  }}
                                />
                              </label>

                              <TextField
                                type='textarea'
                                className='filter-editor__compact-textarea'
                                label='Note'
                                value={filter.note || ''}
                                updateField={updateField}
                                section='filters'
                                subsection={filterIndex}
                                fieldName='note'
                              />

                              {filter.filterStyle === 'multi-select' && (
                                <TextField
                                  label='Select Limit'
                                  value={(filter as MultiSelectFilter).selectLimit}
                                  updateField={updateField}
                                  section='filters'
                                  subsection={filterIndex}
                                  fieldName='selectLimit'
                                  type='number'
                                  tooltip={
                                    <Tooltip style={{ textTransform: 'none' }}>
                                      <Tooltip.Target>
                                        <Icon display='question' style={{ marginLeft: '0.5rem' }} />
                                      </Tooltip.Target>
                                      <Tooltip.Content>
                                        <p>The maximum number of items that can be selected.</p>
                                      </Tooltip.Content>
                                    </Tooltip>
                                  }
                                />
                              )}

                              <Select
                                value={filter.order || 'asc'}
                                fieldName='order'
                                label='Filter Order'
                                updateField={(_section, _subSection, _field, value) => {
                                  if (filter.orderColumn && value !== 'column') {
                                    const filters = [...config.filters]
                                    filters[filterIndex] = { ...filter, order: value, orderColumn: undefined }
                                    updateField(null, null, 'filters', filters)
                                  } else {
                                    updateFilterProp('order', filterIndex, value)
                                  }
                                }}
                                options={visualizationFilterOrderOptions}
                              />
                              {filter.order === 'cust' && (
                                <FilterOrder
                                  orderedValues={filter.orderedValues || filter.values}
                                  handleFilterOrder={(index1, index2) =>
                                    handleFilterOrder(index1, index2, filterIndex)
                                  }
                                  onNestedDragAreaHover={setIsNestedDragHovered}
                                />
                              )}
                              {filter.order === 'column' && (
                                <Select
                                  value={filter.orderColumn}
                                  fieldName='orderColumn'
                                  label='Order Column'
                                  updateField={(_section, _subSection, _field, value) =>
                                    updateFilterProp('orderColumn', filterIndex, value)
                                  }
                                  options={dataColumns}
                                />
                              )}
                              <label>
                                <span className='edit-label column-heading'>
                                  Default Value Set By Query String Parameter
                                </span>
                                <input
                                  type='text'
                                  value={filter.setByQueryParameter}
                                  onChange={e => {
                                    updateFilterProp('setByQueryParameter', filterIndex, e.target.value)
                                  }}
                                />
                              </label>

                              <label>
                                <input
                                  type='checkbox'
                                  checked={filter.showDropdown === undefined ? true : filter.showDropdown}
                                  onChange={e => {
                                    updateFilterProp('showDropdown', filterIndex, e.target.checked)
                                  }}
                                />
                                <span className='edit-showDropdown column-heading'>Show Filter</span>
                              </label>
                            </>
                          ) : (
                            <NestedDropdownEditor
                              config={config}
                              dataColumns={dataColumns}
                              filterIndex={filterIndex}
                              rawData={rawData}
                              handleGroupingCustomOrder={(index1, index2) =>
                                handleFilterOrder(index1, index2, filterIndex)
                              }
                              handleNameChange={value => handleNameChange(filterIndex, value)}
                              updateField={updateField}
                              updateFilterStyle={updateFilterStyle}
                              onNestedDragAreaHover={setIsNestedDragHovered}
                            />
                          )}
                          {hasFootnotes && (
                            <label>
                              <input
                                type='checkbox'
                                checked={!!filter.filterFootnotes}
                                onChange={e => {
                                  updateFilterProp('filterFootnotes', filterIndex, e.target.checked)
                                }}
                              />
                              <span className='edit-showDropdown column-heading'>Filter Footnotes</span>
                            </label>
                          )}
                          <label>
                            <span className='edit-label column-heading'>
                              Filter Parents{' '}
                              <Tooltip style={{ textTransform: 'none' }}>
                                <Tooltip.Target>
                                  <Icon display='question' style={{ marginLeft: '0.5rem' }} />
                                </Tooltip.Target>
                                <Tooltip.Content>
                                  <p>
                                    A selected parent's value will be used to filter the available options of this
                                    child filter.
                                  </p>
                                </Tooltip.Content>
                              </Tooltip>
                            </span>
                            <MultiSelect
                              fieldName='parents'
                              updateField={(_section, _subsection, _fieldname, value) => {
                                updateFilterProp('parents', filterIndex, value)
                              }}
                              options={getParentFilterOptions(filterIndex)}
                              selected={config.filters[filterIndex].parents}
                            />
                          </label>
                        </AccordionItemPanel>
                      </AccordionItem>
                    </Accordion>
                  </div>
                )}
              </Draggable>
            )}
          />
          <Button type='button' variant='editor-primary' onClick={addNewFilter}>
            Add Filter
          </Button>
        </>
      )}
      {!config.filters && <p style={{ textAlign: 'center' }}>There are currently no filters.</p>}
      {!config.filters && (
        <Button type='button' variant='editor-primary' onClick={addNewFilter}>
          Add Filter
        </Button>
      )}
    </>
  )
}

export default VizFilterEditor
