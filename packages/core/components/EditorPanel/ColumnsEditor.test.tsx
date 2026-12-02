import React, { useState } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import ColumnsEditor from './ColumnsEditor'

vi.mock('../ui/Icon', () => ({ default: () => <span /> }))

const makeConfig = (tooltipPosition?: unknown) => ({
  type: 'chart',
  visualizationType: 'Bar',
  data: [{ total: 12 }],
  series: [],
  table: { showVertical: true },
  legend: {},
  columns: {
    total: {
      name: 'total',
      label: 'Total',
      tooltips: true,
      tooltipPosition,
      dataTable: true,
      commas: false,
      prefix: '',
      suffix: '',
      order: 2
    }
  }
})

describe('column tooltip placement', () => {
  it.each([undefined, 'bottom', 'top', null, '', 'unrecognized'])(
    'resolves %s and preserves placement when tooltip visibility is toggled',
    position => {
      const updates = vi.fn()
      const Harness = () => {
        const [config, setConfig] = useState(makeConfig(position))
        return (
          <ColumnsEditor
            config={config as any}
            deleteColumn={vi.fn()}
            updateField={(section, subsection, field, value) => {
              updates(section, subsection, field, value)
              setConfig(current =>
                JSON.parse(
                  JSON.stringify({
                    ...current,
                    columns: {
                      ...current.columns,
                      [subsection]: { ...current.columns[subsection], [field]: value }
                    }
                  })
                )
              )
            }}
          />
        )
      }
      render(<Harness />)
      expect(screen.getByLabelText('Tooltip placement')).toHaveValue(position === 'top' ? 'top' : 'bottom')
      fireEvent.change(screen.getByLabelText('Tooltip placement'), { target: { value: 'top' } })
      expect(updates).toHaveBeenLastCalledWith('columns', 'total', 'tooltipPosition', 'top')
      fireEvent.click(screen.getByLabelText('Show in tooltip'))
      expect(screen.queryByLabelText('Tooltip placement')).not.toBeInTheDocument()
      fireEvent.click(screen.getByLabelText('Show in tooltip'))
      expect(screen.getByLabelText('Tooltip placement')).toHaveValue('top')
      fireEvent.change(screen.getByLabelText('Tooltip placement'), { target: { value: 'bottom' } })
      expect(updates).toHaveBeenLastCalledWith('columns', 'total', 'tooltipPosition', 'bottom')
      expect(screen.getByLabelText('Order')).toHaveValue(2)
      expect(screen.getByLabelText('Show in Data Table')).toBeChecked()
    }
  )

  it('follows the existing tooltip toggle visibility for tables and Network charts', () => {
    const { rerender } = render(
      <ColumnsEditor config={{ ...makeConfig(), type: 'table' } as any} updateField={vi.fn()} deleteColumn={vi.fn()} />
    )
    expect(screen.queryByLabelText('Show in tooltip')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Tooltip placement')).not.toBeInTheDocument()
    rerender(
      <ColumnsEditor
        config={{ ...makeConfig(), visualizationType: 'Network' } as any}
        updateField={vi.fn()}
        deleteColumn={vi.fn()}
      />
    )
    expect(screen.queryByLabelText('Show in tooltip')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Tooltip placement')).not.toBeInTheDocument()
  })

  it('creates new columns with below placement', () => {
    const updateField = vi.fn()
    render(<ColumnsEditor config={makeConfig() as any} updateField={updateField} deleteColumn={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Add Configuration' }))
    expect(updateField).toHaveBeenCalledWith(
      'columns',
      null,
      expect.any(String),
      expect.objectContaining({ tooltipPosition: 'bottom', tooltips: false })
    )
  })
})
