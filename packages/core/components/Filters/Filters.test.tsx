import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import Filters from './Filters'

vi.mock('../../helpers/metrics/helpers', () => ({
  publishAnalyticsEvent: vi.fn()
}))

vi.mock('../ui/Icon', () => ({
  default: () => null
}))

const baseConfig = {
  type: 'chart',
  data: [
    { state: 'Alabama', status: 'Current' },
    { state: 'Alaska', status: 'Prior' }
  ],
  filters: [],
  filterBehavior: 'Filter Change',
  general: {},
  theme: 'theme-blue'
} as any

const createFilter = (filterStyle = 'dropdown', note?: string) =>
  ({
    columnName: filterStyle === 'tab-simple' ? 'status' : 'state',
    values: [],
    showDropdown: true,
    note,
    id: filterStyle === 'tab-simple' ? 2 : 1,
    parents: [],
    active: filterStyle === 'tab-simple' ? 'Current' : 'Alabama',
    filterStyle,
    label: filterStyle === 'tab-simple' ? 'Status' : 'State',
    order: 'asc',
    type: 'url'
  } as any)

const renderFilters = filters =>
  render(<Filters config={{ ...baseConfig, filters }} setFilters={vi.fn()} dimensions={[1200, 800]} />)

describe('Filters source order', () => {
  it('clears a child selection to the first eligible option even with stale saved values', () => {
    const parent = { ...createFilter(), columnName: 'region', label: 'Region', active: 'North' }
    const child = {
      ...createFilter(),
      id: 2,
      parents: [parent.id],
      order: 'data',
      active: '2',
      values: ['1', '2', '10']
    }
    const config = {
      ...baseConfig,
      filterBehavior: 'Apply Button',
      data: [
        { region: 'South', state: '1' },
        { region: 'North', state: '10' },
        { region: 'North', state: '2' },
        { region: 'North', state: '10' }
      ],
      filters: [parent, child]
    }
    const setFilters = vi.fn()
    const { rerender } = render(<Filters config={config} setFilters={setFilters} dimensions={[1200, 800]} />)
    const options = () =>
      Array.from(screen.getByLabelText<HTMLSelectElement>('Filter by State').options, option => option.value)
    expect(options()).toEqual(['10', '2'])

    rerender(
      <Filters
        config={{ ...config, filters: [parent, { ...child, active: '10' }] }}
        setFilters={setFilters}
        dimensions={[1200, 800]}
      />
    )
    fireEvent.click(screen.getByRole('button', { name: 'Clear Filters' }))
    expect(setFilters.mock.calls[0][0][1].active).toBe('10')

    rerender(<Filters config={{ ...config, data: [] }} setFilters={setFilters} dimensions={[1200, 800]} />)
    expect(options()).toEqual([])
  })
})

describe('Filters filter notes', () => {
  it('renders parsed HTML notes under the label and before dropdown controls', () => {
    const { container } = renderFilters([createFilter('dropdown', 'Choose a <strong>state</strong>.')])

    const label = screen.getByText('State')
    const note = container.querySelector('.filters-section__note-text')
    const select = screen.getByLabelText('Filter by State')

    expect(note).toBeInTheDocument()
    expect(note).toHaveTextContent('Choose a state.')
    expect(note?.querySelector('strong')).toHaveTextContent('state')
    expect(note).toHaveClass('mb-1')
    expect(note).not.toHaveClass('mb-2')
    expect(label.compareDocumentPosition(note as Element) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(note?.compareDocumentPosition(select) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(select).toHaveClass('w-100')
    expect(select).toHaveClass('filters-section__select--with-note')
    expect(select).not.toHaveClass('filters-section__select--fit-content')
  })

  it('renders notes for tab-simple filters above the tab control', () => {
    const { container } = renderFilters([createFilter('tab-simple', 'Pick <em>status</em>.')])

    const note = container.querySelector('.filters-section__note-text')
    const tab = screen.getByRole('button', { name: 'Current' })

    expect(note).toHaveTextContent('Pick status.')
    expect(note?.querySelector('em')).toHaveTextContent('status')
    expect(note?.compareDocumentPosition(tab) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('does not render note markup for empty notes', () => {
    const { container } = renderFilters([createFilter('dropdown', '   ')])
    const select = screen.getByLabelText('Filter by State')

    expect(container.querySelector('.filters-section__note-text')).not.toBeInTheDocument()
    expect(select).toHaveClass('w-100')
    expect(select).not.toHaveClass('filters-section__select--with-note')
    expect(select).not.toHaveClass('filters-section__select--fit-content')
  })

  it('marks the wrapper as single-filter layout when only one filter is visible', () => {
    const hiddenFilter = { ...createFilter('dropdown'), id: 3, showDropdown: false }
    const { container } = renderFilters([createFilter('dropdown', 'Choose a state.'), hiddenFilter])

    const wrapper = container.querySelector('.filters-section__wrapper')

    expect(wrapper).toHaveClass('filters-section__wrapper--single')
    expect(wrapper).not.toHaveClass('filters-section__wrapper--multiple')
  })

  it('renders no filter section when every filter is hidden', () => {
    const { container } = renderFilters([{ ...createFilter('dropdown'), showDropdown: false }])

    expect(container.querySelector('.filters-section')).not.toBeInTheDocument()
    expect(container.querySelector('.filters-section__intro-text')).not.toBeInTheDocument()
  })

  it('marks the wrapper as multiple-filter layout when more than one filter is visible', () => {
    const statusFilter = {
      ...createFilter('dropdown', 'Choose a status.'),
      id: 3,
      columnName: 'status',
      label: 'Status',
      active: 'Current'
    }
    const { container } = renderFilters([createFilter('dropdown', 'Choose a state.'), statusFilter])

    const wrapper = container.querySelector('.filters-section__wrapper')

    expect(wrapper).toHaveClass('filters-section__wrapper--multiple')
    expect(wrapper).not.toHaveClass('filters-section__wrapper--single')
  })

  it('uses larger note spacing when the filter has no label', () => {
    const { container } = renderFilters([{ ...createFilter('dropdown', 'Choose a value.'), label: '' }])

    const note = container.querySelector('.filters-section__note-text')

    expect(note).toHaveClass('mb-2')
    expect(note).not.toHaveClass('mb-1')
  })
})

describe('Filters option data source', () => {
  it('uses excludedData to generate multi-select options when provided', () => {
    const sexFilter = {
      columnName: 'Sex',
      values: [],
      showDropdown: true,
      id: 4,
      parents: [],
      active: ['Female', 'Male'],
      filterStyle: 'multi-select',
      label: 'Sex',
      order: 'asc',
      type: 'url'
    } as any

    render(
      <Filters
        config={{
          ...baseConfig,
          data: [{ Sex: 'Male' }, { Sex: 'Female' }, { Sex: 'All' }],
          filters: [sexFilter]
        }}
        excludedData={[{ Sex: 'Male' }, { Sex: 'Female' }]}
        setFilters={vi.fn()}
        dimensions={[1200, 800]}
      />
    )

    fireEvent.click(screen.getByRole('button', { name: 'Expand' }))

    expect(screen.queryByText('All')).not.toBeInTheDocument()
  })
})

describe('Filters option data source', () => {
  it('uses excludedData to generate multi-select options when provided', () => {
    const sexFilter = {
      columnName: 'Sex',
      values: [],
      showDropdown: true,
      id: 4,
      parents: [],
      active: ['Female', 'Male'],
      filterStyle: 'multi-select',
      label: 'Sex',
      order: 'asc',
      type: 'url'
    } as any

    render(
      <Filters
        config={{
          ...baseConfig,
          data: [{ Sex: 'Male' }, { Sex: 'Female' }, { Sex: 'All' }],
          filters: [sexFilter]
        }}
        excludedData={[{ Sex: 'Male' }, { Sex: 'Female' }]}
        setFilters={vi.fn()}
        dimensions={[1200, 800]}
      />
    )

    fireEvent.click(screen.getByRole('button', { name: 'Expand' }))

    expect(screen.queryByText('All')).not.toBeInTheDocument()
  })

  it('removes selected multi-select values that are not present in excludedData', () => {
    const sexFilter = {
      columnName: 'Sex',
      values: [],
      showDropdown: true,
      id: 4,
      parents: [],
      active: ['All', 'Female', 'Male'],
      filterStyle: 'multi-select',
      label: 'Sex',
      order: 'asc',
      type: 'url'
    } as any

    render(
      <Filters
        config={{
          ...baseConfig,
          data: [{ Sex: 'All' }, { Sex: 'Male' }, { Sex: 'Female' }, { Sex: 'Both Sexes' }],
          filters: [sexFilter]
        }}
        excludedData={[{ Sex: 'Both Sexes' }]}
        setFilters={vi.fn()}
        dimensions={[1200, 800]}
      />
    )

    fireEvent.click(screen.getByRole('button', { name: 'Expand' }))

    expect(screen.queryByText('All')).not.toBeInTheDocument()
    expect(screen.queryByText('Male')).not.toBeInTheDocument()
    expect(screen.queryByText('Female')).not.toBeInTheDocument()
    expect(screen.getByText('Both Sexes')).toBeInTheDocument()
  })

  it('removes active chart exclusions from multi-select options', () => {
    const sexFilter = {
      columnName: 'Sex',
      values: [],
      showDropdown: true,
      id: 4,
      parents: [],
      active: [],
      filterStyle: 'multi-select',
      label: 'Sex',
      order: 'asc',
      type: 'url'
    } as any

    render(
      <Filters
        config={{
          ...baseConfig,
          data: [{ Sex: 'All' }, { Sex: 'Male' }, { Sex: 'Female' }, { Sex: 'Both Sexes' }],
          exclusions: { active: true, keys: ['All', 'Male', 'Female'] },
          filters: [sexFilter]
        }}
        setFilters={vi.fn()}
        dimensions={[1200, 800]}
      />
    )

    fireEvent.click(screen.getByRole('button', { name: 'Expand' }))

    expect(screen.queryByText('All')).not.toBeInTheDocument()
    expect(screen.queryByText('Male')).not.toBeInTheDocument()
    expect(screen.queryByText('Female')).not.toBeInTheDocument()
    expect(screen.getByText('Both Sexes')).toBeInTheDocument()
  })
})
