import { expect, userEvent, within } from 'storybook/test'
import { openAccordion } from '@cdc/core/helpers/testing'
import counties2019 from '../components/UsaMap/data/cb_2019_us_county_20m.json'

export const mockCountyTopology = (alaska2020?: object) => {
  const fetchOriginal = window.fetch
  window.fetch = (input, init) => {
    const url = String(input instanceof Request ? input.url : input)
    if (url.endsWith('/county-topography/cb_2019_us_county_20m.json')) {
      return Promise.resolve(Response.json(counties2019))
    }
    if (alaska2020 && url.endsWith('/county-topography/cb_2020_us_county_20m.json')) {
      return Promise.resolve(Response.json(alaska2020))
    }
    return fetchOriginal(input, init)
  }
  return () => {
    window.fetch = fetchOriginal
  }
}

export const selectWithLabel = (canvas: ReturnType<typeof within>, label: string) => {
  const select = canvas
    .getByText(label, { exact: true, selector: '.edit-label' })
    .closest('label')
    ?.querySelector('select')
  expect(select, `Expected a select for ${label}`).toBeInTheDocument()
  return select!
}

export const addDropdownFilter = async (canvas: ReturnType<typeof within>, column: string) => {
  await openAccordion(canvas, 'Filters')
  await userEvent.click(canvas.getByRole('button', { name: 'Add Filter' }))
  const filterColumn = selectWithLabel(canvas, 'Filter')
  await userEvent.selectOptions(filterColumn, column)
  const filterEditor = within(filterColumn.closest<HTMLElement>('.series-item')!)
  await userEvent.type(filterEditor.getByRole('textbox', { name: 'Label', exact: true }), column)
  return filterEditor
}

export const countyColumns = {
  geo: { name: 'FIPS', label: 'County', tooltip: true },
  primary: { name: 'Value', label: 'Value', tooltip: true }
}
