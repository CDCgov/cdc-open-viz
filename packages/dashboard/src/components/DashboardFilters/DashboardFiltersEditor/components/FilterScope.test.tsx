import { useState } from 'react'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import FilterScope from './FilterScope'
import { getSharedFilterTargetOptions } from '../../../../helpers/dashboardFilterTargets'
import { getFilteredData } from '../../../../helpers/getFilteredData'
import { getVizConfig } from '../../../../helpers/getVizConfig'
import { DashboardConfig } from '../../../../types/DashboardConfig'
import { SharedFilter } from '../../../../types/SharedFilter'

const makeConfig = () =>
  ({
    dashboard: { sharedFilters: [] },
    datasets: { states: { data: [{ geography: 'Alabama' }, { geography: 'Alaska' }] } },
    rows: [
      {
        columns: [
          { width: 6, widget: 'cases' },
          { width: 6, widget: 'vaccination' }
        ]
      },
      { dataKey: 'states', columns: [{ width: 12, widget: 'shared' }] },
      {
        dashboardCondition: { id: 'condition-national', datasetKey: 'states', operator: 'hasData' },
        columns: [{ width: 12, widget: 'national' }]
      },
      {
        columns: [
          {
            width: 12,
            conditionalWidgets: [
              {
                widget: 'fallback',
                dashboardCondition: { id: 'condition-empty', datasetKey: 'states', operator: 'hasNoData' }
              },
              { widget: 'filter-control' }
            ]
          }
        ]
      }
    ],
    visualizations: {
      cases: { type: 'data-bite', title: 'Cases', dataKey: 'states' },
      vaccination: { type: 'data-bite', title: 'Vaccination', dataKey: 'states' },
      shared: { type: 'data-bite', title: 'Shared totals', dataKey: 'states' },
      national: { type: 'map', general: { title: 'National map' }, dataKey: 'states' },
      fallback: { type: 'markup-include', contentEditor: { title: 'No data' }, dataKey: 'states' },
      'filter-control': { type: 'dashboardFilters' }
    }
  } as unknown as DashboardConfig)

const makeFilter = (usedBy?: SharedFilter['usedBy']) =>
  ({
    key: 'Select location',
    type: 'datafilter',
    columnName: 'geography',
    active: 'Alabama',
    showDropdown: true,
    usedBy
  } as SharedFilter)

function setup(usedBy?: SharedFilter['usedBy'], config = makeConfig()) {
  const onChange = vi.fn()
  function Harness() {
    const [filter, setFilter] = useState(makeFilter(usedBy))
    return (
      <FilterScope
        config={config}
        filter={filter}
        onChange={next => {
          onChange(next)
          setFilter({ ...filter, usedBy: next })
        }}
      />
    )
  }
  const result = render(<Harness />)
  fireEvent.click(screen.getByText('Filter scope'))
  return { ...result, onChange, config }
}

describe('FilterScope', () => {
  it.each([undefined, []])('shows global scope without writing when opened (%s)', usedBy => {
    const { onChange, config } = setup(usedBy)
    const targets = screen.getAllByRole('checkbox')
    expect(targets).toHaveLength(getSharedFilterTargetOptions(config, makeFilter()).options.length)
    targets.forEach(target => expect(target).toBeChecked())
    fireEvent.click(screen.getByText('Filter scope'))
    fireEvent.click(screen.getByText('Filter scope'))
    expect(onChange).not.toHaveBeenCalled()
  })

  it('materializes global scope on exclusion and restores global scope on rechecking all', () => {
    const { onChange } = setup()
    fireEvent.click(screen.getByRole('checkbox', { name: 'Vaccination' }))
    expect(onChange).toHaveBeenLastCalledWith(['cases', 'national', 'fallback', 1, 2])
    expect(screen.getByText('5 selected targets')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('checkbox', { name: 'Vaccination' }))
    expect(onChange).toHaveBeenLastCalledWith([])
    expect(screen.getByText('Applies to everything')).toBeInTheDocument()
  })

  it('keeps explicit scopes unchanged on opening, even if every current target is selected', () => {
    const config = makeConfig()
    const all = getSharedFilterTargetOptions(config, makeFilter()).options
    const { onChange } = setup(all, config)
    expect(screen.getByText('6 selected targets')).toBeInTheDocument()
    expect(onChange).not.toHaveBeenCalled()
  })

  it('keeps row conditions and component selections independent and affects runtime data accordingly', () => {
    const { onChange, config } = setup([2, 'national'])
    fireEvent.click(screen.getByRole('checkbox', { name: 'National map' }))
    expect(onChange).toHaveBeenLastCalledWith([2])
    expect(screen.getByRole('checkbox', { name: 'Row 3' })).toBeChecked()
    const filter = makeFilter(onChange.mock.calls[0][0])
    config.dashboard.sharedFilters = [filter]
    const data = { states: config.datasets.states.data }
    const filtered = getFilteredData({ config, data } as any)
    expect(filtered['condition-national']).toEqual([{ geography: 'Alabama' }])
    expect(getVizConfig('national', 2, config, data, filtered).data).toEqual(data.states)
  })

  it.each([
    ['cases', 'Cases'],
    [2, 'Row 3']
  ])('disables the last target %s with a local explanation until another target is selected', (target, name) => {
    const { onChange } = setup([target])
    const checkbox = screen.getByRole('checkbox', { name: String(name) })
    expect(checkbox).toBeDisabled()
    expect(checkbox).toHaveAccessibleDescription('Keep at least one target selected.')
    expect(within(checkbox.closest('label')!).getByText('Keep at least one target selected.')).toBeInTheDocument()
    fireEvent.click(checkbox)
    expect(onChange).not.toHaveBeenCalled()
    expect(checkbox).toBeChecked()
    fireEvent.click(screen.getByRole('checkbox', { name: 'Vaccination' }))
    expect(checkbox).toBeEnabled()
    expect(screen.queryByText('Keep at least one target selected.')).not.toBeInTheDocument()
    fireEvent.click(checkbox)
    expect(onChange).toHaveBeenLastCalledWith(['vaccination'])
    expect(screen.getByRole('checkbox', { name: 'Vaccination' })).toBeDisabled()
  })

  it('shows shared-data components as context, and all conditional alternatives without condition-ID targets', () => {
    setup()
    expect(within(screen.getByRole('region', { name: 'Row 2' })).getAllByRole('checkbox')).toHaveLength(1)
    expect(screen.getByText('Shared totals')).toBeInTheDocument()
    expect(screen.queryByRole('checkbox', { name: 'Shared totals' })).not.toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: 'No data' })).toBeInTheDocument()
    expect(screen.queryByRole('checkbox', { name: 'filter-control' })).not.toBeInTheDocument()
    expect(screen.queryByRole('checkbox', { name: /condition-national|condition-empty/ })).not.toBeInTheDocument()
  })

  it.each([
    [false, 'Apply filter to component visibility conditions and row data'],
    [true, 'Apply filter to row and component visibility conditions and row data']
  ])('describes component conditions on shared row data (row condition: %s)', (includeRowCondition, description) => {
    const config = makeConfig()
    config.rows[3].dataKey = 'states'
    if (includeRowCondition) config.rows[3].dashboardCondition = config.rows[2].dashboardCondition
    setup(undefined, config)
    const row = within(screen.getByRole('region', { name: 'Row 4' }))
    expect(row.getByText(description)).toBeInTheDocument()
    expect(row.queryByRole('checkbox', { name: 'No data' })).not.toBeInTheDocument()
  })

  it('hides unavailable targets without writing on open, then drops them on an edit while retaining string row indexes', () => {
    const { onChange } = setup(['2', 'removed-viz', 'cases'])
    expect(screen.getByRole('checkbox', { name: 'Row 3' })).toBeChecked()
    expect(screen.queryByText('Other saved targets')).not.toBeInTheDocument()
    expect(screen.queryByRole('checkbox', { name: 'removed-viz' })).not.toBeInTheDocument()
    expect(screen.getByText('2 selected targets')).toBeInTheDocument()
    expect(onChange).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('checkbox', { name: 'Vaccination' }))
    expect(onChange).toHaveBeenLastCalledWith(['2', 'cases', 'vaccination'])
  })

  it('protects the last visible selection even when hidden selections exist', () => {
    setup(['cases', 'removed-viz'])
    expect(screen.getByRole('checkbox', { name: 'Cases' })).toBeDisabled()
    expect(screen.getByText('1 selected targets')).toBeInTheDocument()
  })

  it('allows selecting a visible target when all saved selections are unavailable', () => {
    const { onChange } = setup(['removed-viz'])
    expect(screen.getByText('0 selected targets')).toBeInTheDocument()
    expect(screen.getAllByRole('checkbox').every(input => !(input as HTMLInputElement).checked)).toBe(true)
    fireEvent.click(screen.getByRole('checkbox', { name: 'Cases' }))
    expect(onChange).toHaveBeenLastCalledWith(['cases'])
  })

  it('drops unavailable selections and restores global scope when the final available target is checked', () => {
    const config = makeConfig()
    const targets = getSharedFilterTargetOptions(config, makeFilter()).options.filter(target => target !== 'cases')
    const { onChange } = setup([...targets, 'removed-viz'], config)
    fireEvent.click(screen.getByRole('checkbox', { name: 'Cases' }))
    expect(onChange).toHaveBeenLastCalledWith([])
  })

  it('offers no extra component targets for setBy or usesSharedFilter and retains a legacy row target', () => {
    const config = makeConfig()
    Object.assign(config.visualizations.cases, { usesSharedFilter: true })
    const filter = { ...makeFilter([0, 'vaccination']), setBy: 'vaccination' }
    render(<FilterScope config={config} filter={filter} onChange={vi.fn()} />)
    fireEvent.click(screen.getByText('Filter scope'))
    expect(screen.queryByRole('checkbox', { name: 'Cases' })).not.toBeInTheDocument()
    expect(screen.queryByRole('checkbox', { name: 'Vaccination' })).not.toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: 'Row 1' })).toBeChecked()
    expect(screen.queryByRole('checkbox', { name: 'vaccination' })).not.toBeInTheDocument()
  })

  it('shows an empty layout without inventing targets or changing config', () => {
    const config = makeConfig()
    config.rows = []
    const { onChange } = setup(undefined, config)
    expect(screen.queryAllByRole('checkbox')).toHaveLength(0)
    expect(screen.getByText('No selectable rows or components are available.')).toBeInTheDocument()
    expect(onChange).not.toHaveBeenCalled()
  })
})
