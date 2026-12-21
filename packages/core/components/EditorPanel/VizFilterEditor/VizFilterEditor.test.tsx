import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import VizFilterEditor from './VizFilterEditor'

vi.mock('@hello-pangea/dnd', () => ({
  DragDropContext: ({ children }) => <div>{children}</div>,
  Droppable: ({ children }) =>
    children(
      {
        droppableProps: {},
        innerRef: vi.fn(),
        placeholder: null
      },
      { isDraggingOver: false }
    ),
  Draggable: ({ children }) =>
    children(
      {
        draggableProps: { style: {} },
        dragHandleProps: {},
        innerRef: vi.fn()
      },
      { isDragging: false }
    )
}))

vi.mock('../../ui/Icon', () => ({
  default: props => <span data-testid='mock-icon' {...props} />
}))

const config = {
  filters: [
    {
      id: 1,
      label: 'State',
      note: 'Existing note',
      columnName: 'state',
      values: ['Alabama', 'Alaska'],
      active: 'Alabama',
      showDropdown: true,
      filterStyle: 'dropdown',
      order: 'asc',
      parents: []
    }
  ],
  filterBehavior: 'Filter Change'
} as any

describe('VizFilterEditor filter notes', () => {
  it('updates filters[index].note from the Note textarea', async () => {
    const updateField = vi.fn()

    render(<VizFilterEditor config={config} updateField={updateField} rawData={[{ state: 'Alabama' }]} />)

    fireEvent.change(screen.getByLabelText('Note'), { target: { value: 'Helpful note' } })

    await waitFor(() => {
      expect(updateField).toHaveBeenCalledWith('filters', 0, 'note', 'Helpful note', null)
    })
  })
})

describe('VizFilterEditor source order', () => {
  const rawData = [{ state: 'Alaska' }, { state: 'Alabama' }]

  it('saves source order and clears a previous order column in the same update', () => {
    const updateField = vi.fn()
    const filter = { ...config.filters[0], order: 'column', orderColumn: 'rank' }
    const { rerender } = render(
      <VizFilterEditor config={{ ...config, filters: [filter] }} updateField={updateField} rawData={rawData} />
    )

    expect(screen.getByRole('option', { name: 'Source Data Order' })).toHaveValue('data')
    fireEvent.change(screen.getByLabelText('Filter Order'), { target: { value: 'data' } })

    expect(updateField).toHaveBeenCalledTimes(1)
    const savedFilters = updateField.mock.calls[0][3]
    expect(savedFilters).toEqual([{ ...filter, order: 'data', orderColumn: undefined }])
    rerender(
      <VizFilterEditor
        config={JSON.parse(JSON.stringify({ ...config, filters: savedFilters }))}
        updateField={updateField}
        rawData={rawData}
      />
    )
    expect(screen.getByLabelText('Filter Order')).toHaveValue('data')
  })

  it('uses ascending order when switching a source order filter to nested', () => {
    const updateField = vi.fn()
    const filter = { ...config.filters[0], order: 'data' }
    const { rerender } = render(
      <VizFilterEditor config={{ ...config, filters: [filter] }} updateField={updateField} rawData={rawData} />
    )

    fireEvent.change(screen.getByLabelText('Filter Style'), { target: { value: 'nested-dropdown' } })

    const nestedFilters = updateField.mock.calls[0][3]
    expect(nestedFilters[0]).toMatchObject({ filterStyle: 'nested-dropdown', order: 'asc' })
    rerender(
      <VizFilterEditor config={{ ...config, filters: nestedFilters }} updateField={updateField} rawData={rawData} />
    )
    expect(screen.queryByRole('option', { name: 'Source Data Order' })).not.toBeInTheDocument()
  })
})
