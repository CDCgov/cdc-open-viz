import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, userEvent, waitFor, within } from 'storybook/test'
import { openAccordion, waitForEditor } from '@cdc/core/helpers/testing'
import CdcMap from '../CdcMap'
import { createNewMapConfig } from '../helpers/createNewMapConfig'
import { addDropdownFilter, countyColumns, mockCountyTopology, selectWithLabel } from './countyStoryFixtures'
import alaska2020 from './_mock/alaska-county-topology-2020.json'

// Source regression: docs/qa/regression-scripts/build-a-single-state-map.md

const meta: Meta<typeof CdcMap> = {
  title: 'Regression Tests/Map/County Geography',
  component: CdcMap,
  parameters: { layout: 'fullscreen' },
  beforeEach: () => mockCountyTopology(alaska2020)
}

export default meta
type Story = StoryObj<typeof CdcMap>

export const AlaskaCensusYearFilter: Story = {
  name: 'MAP-006 — Alaska Census Year Filter',
  args: {
    isEditor: true,
    config: createNewMapConfig({
      general: {
        type: 'data',
        geoType: 'single-state',
        countyCensusYear: '2019',
        statesPicked: [{ fipsCode: '02', stateName: 'Alaska' }]
      },
      columns: countyColumns,
      data: [
        { FIPS: '02261', Year: '2019', Value: 12 },
        { FIPS: '02063', Year: '2020', Value: 8 },
        { FIPS: '02066', Year: '2020', Value: 4 }
      ]
    })
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await waitForEditor(canvas)
    const map = await canvas.findByRole('img', { name: 'Alaska county map' })
    const countyPath = (id: string) =>
      canvas.getByRole('img', { name: 'Alaska county map' }).querySelector(`g.county[data-geo-id="${id}"] path`)
    expect(map).toBeVisible()
    expect(countyPath('02261')).toBeInTheDocument()
    expect(countyPath('02063')).not.toBeInTheDocument()
    expect(countyPath('02066')).not.toBeInTheDocument()
    const originalBoundary = countyPath('02261')!.getAttribute('d')

    const yearEditor = await addDropdownFilter(canvas, 'Year')
    await userEvent.selectOptions(selectWithLabel(yearEditor, 'Filter Default Value (Year)'), '2019')
    await openAccordion(canvas, 'Type')
    const censusYearFilter = selectWithLabel(canvas, 'Filter Controlling County Census Year')
    await userEvent.selectOptions(censusYearFilter, 'Year')
    const runtimeYear = canvas.getByRole('combobox', { name: 'Filter by Year' })
    await userEvent.selectOptions(runtimeYear, '2020')
    await waitFor(() => {
      expect(countyPath('02261')).not.toBeInTheDocument()
      expect(countyPath('02063')).toBeInTheDocument()
      expect(countyPath('02066')).toBeInTheDocument()
      expect(countyPath('02063')!.getAttribute('d')).not.toBe(countyPath('02066')!.getAttribute('d'))
    })

    await userEvent.selectOptions(runtimeYear, '2019')
    await waitFor(() => {
      expect(countyPath('02261')).toHaveAttribute('d', originalBoundary)
      expect(countyPath('02063')).not.toBeInTheDocument()
      expect(countyPath('02066')).not.toBeInTheDocument()
    })
  }
}
