import { useState } from 'react'
import { fireEvent, render, screen, within } from '@testing-library/react'

import { DataTransform } from '../../helpers/DataTransform'
import type { DataDescription } from '../../types/DataDescription'
import DataColumnRoles from './DataColumnRoles'
import DataDesigner from './DataDesigner'

const data = [
  { Year: '2023', Measure: 'Cases', Count: 10, Rate: 2 },
  { Year: '2023', Measure: 'Deaths', Count: 1, Rate: 0.2 }
]
const layout = { horizontal: false, series: true, singleRow: false, xKey: 'Year', seriesKey: 'Measure' }
const roleFor = (column: string) => screen.getByRole('combobox', { name: `Use ${column} for` })
const choose = (column: string, property: string) => fireEvent.change(roleFor(column), { target: { value: property } })

const renderRoles = (initial: Partial<DataDescription>, seriesOnly = false) => {
  const onUpdate = vi.fn()
  const Fixture = () => {
    const [description, setDescription] = useState(initial)
    return (
      <DataColumnRoles
        firstRow={data[0]}
        description={description}
        seriesOnly={seriesOnly}
        updateDescriptionProp={(key, value) => {
          onUpdate(key, value)
          setDescription(current => ({ ...current, [key]: value }))
        }}
      />
    )
  }
  render(<Fixture />)
  return onUpdate
}

describe('DataColumnRoles', () => {
  it('shows the saved Series assignment and updates only that role in the horizontal table', () => {
    const onUpdate = renderRoles(
      { ...layout, horizontal: true, valueKeysTallSupport: ['Count'], ignoredKeys: ['Rate'] },
      true
    )
    expect(roleFor('Measure')).toHaveDisplayValue('Series')
    expect(
      within(roleFor('Count'))
        .getAllByRole('option')
        .map(option => option.textContent)
    ).toEqual(['Choose an option', 'Series'])
    expect(onUpdate).not.toHaveBeenCalled()

    choose('Count', 'seriesKey')
    expect(onUpdate).toHaveBeenCalledExactlyOnceWith('seriesKey', 'Count')
    expect(roleFor('Measure')).toHaveDisplayValue('Choose an option')
    expect(roleFor('Count')).toHaveDisplayValue('Series')

    choose('Count', 'seriesKey')
    expect(onUpdate).toHaveBeenLastCalledWith('seriesKey', '')
  })

  it('adds and removes Ignore without clearing another role on the same column', () => {
    const initial = { ...layout, valueKeysTallSupport: ['Count', 'Rate'] }
    const onUpdate = renderRoles(initial)
    expect(roleFor('Measure')).toHaveDisplayValue('Series')
    expect(onUpdate).not.toHaveBeenCalled()

    choose('Measure', 'ignoredKeys')
    expect(onUpdate).toHaveBeenCalledExactlyOnceWith('ignoredKeys', ['Measure'])
    expect(roleFor('Measure')).toHaveDisplayValue('Series + Ignore')
    expect(roleFor('Year')).toHaveDisplayValue('Category')
    const transform = new DataTransform()
    expect(transform.developerStandardize(data, { ...initial, ignoredKeys: ['Measure'] })).toEqual(
      transform.developerStandardize(data, initial)
    )

    choose('Measure', 'ignoredKeys')
    expect(onUpdate).toHaveBeenLastCalledWith('ignoredKeys', [])
    expect(roleFor('Measure')).toHaveDisplayValue('Series')
  })

  it('appends Data Value selections in assignment order and removes only the selected role', () => {
    const onUpdate = renderRoles({ ...layout, valueKeysTallSupport: ['Rate'], ignoredKeys: ['Count'] })

    choose('Count', 'valueKeysTallSupport')
    expect(onUpdate).toHaveBeenLastCalledWith('valueKeysTallSupport', ['Rate', 'Count'])
    expect(roleFor('Count')).toHaveDisplayValue('Data Value + Ignore')

    choose('Count', 'valueKeysTallSupport')
    expect(onUpdate).toHaveBeenLastCalledWith('valueKeysTallSupport', ['Rate'])
    expect(roleFor('Count')).toHaveDisplayValue('Ignore')
  })

  it('moves the Series assignment without changing a saved Category on either column', () => {
    const onUpdate = renderRoles({ ...layout, xKey: 'Measure', valueKeysTallSupport: ['Count'] })
    expect(roleFor('Measure')).toHaveDisplayValue('Series + Category')

    choose('Count', 'seriesKey')
    expect(onUpdate).toHaveBeenCalledExactlyOnceWith('seriesKey', 'Count')
    expect(roleFor('Measure')).toHaveDisplayValue('Category')
    expect(roleFor('Count')).toHaveDisplayValue('Series + Data Value')
  })

  it.each([{ valueKey: 'Count' }, { valueKeys: ['Count'] }])(
    'opens the original controls for a legacy value format without rewriting it',
    legacyFields => {
      const onUpdate = vi.fn()
      render(
        <DataDesigner
          configureData={{ dataKey: 'source', data, dataDescription: { ...layout, ...legacyFields } }}
          visualizationKey='chart'
          updateDescriptionProp={onUpdate}
        />
      )

      expect(screen.queryByRole('table', { name: 'What does each column represent?' })).not.toBeInTheDocument()
      expect(onUpdate).not.toHaveBeenCalled()
      const ignore = within(screen.getByText(/Which properties in the dataset should be ignored/).parentElement!)
      fireEvent.change(ignore.getByRole('combobox'), { target: { value: 'Rate' } })
      expect(onUpdate).toHaveBeenCalledExactlyOnceWith('ignoredKeys', ['Rate'])
    }
  )
})
