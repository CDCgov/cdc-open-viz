import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, userEvent, waitFor, within } from 'storybook/test'
import { openAccordion, waitForEditor } from '@cdc/core/helpers/testing'
import CdcMap from '../CdcMap'
import { createNewMapConfig } from '../helpers/createNewMapConfig'
import { addDropdownFilter, countyColumns, mockCountyTopology, selectWithLabel } from './countyStoryFixtures'

// Source regression: docs/qa/regression-scripts/build-a-multi-state-map.md

const meta: Meta<typeof CdcMap> = {
  title: 'Regression Tests/Map/City Markers',
  component: CdcMap,
  parameters: { layout: 'fullscreen' },
  beforeEach: () => mockCountyTopology()
}

export default meta
type Story = StoryObj<typeof CdcMap>

export const MultiStateCityMarkers: Story = {
  name: 'MAP-007 — Multi State City Markers',
  args: {
    isEditor: true,
    config: createNewMapConfig({
      general: {
        type: 'data',
        geoType: 'single-state',
        countyCensusYear: '2019',
        hideUnselectedStates: true,
        statesPicked: [
          { fipsCode: '06', stateName: 'California' },
          { fipsCode: '13', stateName: 'Georgia' }
        ]
      },
      columns: {
        ...countyColumns,
        geo: { ...countyColumns.geo, name: 'City', label: 'City' }
      },
      visual: { cityStyle: 'circle', geoCodeCircleSize: 5 },
      data: [
        { City: 'Yosemite', State: 'California', Latitude: 37.748, Longitude: -119.588, Value: 8 },
        { City: 'Atlanta', State: 'Georgia', Latitude: 33.749, Longitude: -84.388, Value: 12 }
      ]
    })
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await waitForEditor(canvas)
    await canvas.findByRole('img', { name: 'California, Georgia county map' })
    await openAccordion(canvas, 'Columns')
    await userEvent.selectOptions(selectWithLabel(canvas, 'Latitude Column'), 'Latitude')
    await userEvent.selectOptions(selectWithLabel(canvas, 'Longitude Column'), 'Longitude')

    const city = (name: string) =>
      Array.from(canvasElement.querySelectorAll<SVGGElement>('g[data-city-id]')).find(
        group => group.dataset.cityId?.toLowerCase() === name.toLowerCase()
      )
    await waitFor(() => expect(city('Yosemite')).toBeVisible())
    const yosemite = city('Yosemite')!
    const markerDiameter = () => city('Yosemite')?.querySelector<SVGPathElement>('.visx-glyph-circle')?.getBBox().width
    expect(markerDiameter()).toBeCloseTo(2 * Math.sqrt((5 * 30) / Math.PI), 2)
    const countyPaths = Array.from(canvasElement.querySelectorAll<SVGPathElement>('g.county[data-geo-id^="06"] path'))
    const markerCenter = new DOMPoint().matrixTransform(yosemite.getScreenCTM()!)
    expect(
      countyPaths.some(path => path.isPointInFill(markerCenter.matrixTransform(path.getScreenCTM()!.inverse())))
    ).toBe(true)

    await openAccordion(canvas, 'Visual')
    const circleSize = canvas.getByLabelText('Geocode Circle Size')
    await userEvent.clear(circleSize)
    await userEvent.type(circleSize, '8')
    await waitFor(() => expect(markerDiameter()).toBeCloseTo(2 * Math.sqrt((8 * 30) / Math.PI), 2))

    await userEvent.click(canvas.getByRole('button', { name: 'Add city style' }))
    await userEvent.click(canvas.getByRole('button', { name: 'City Style 1' }))
    await userEvent.selectOptions(selectWithLabel(canvas, 'Column with configuration value'), 'City')
    await userEvent.type(canvas.getByLabelText('Value to Trigger'), 'Atlanta')
    await userEvent.selectOptions(selectWithLabel(canvas, 'Shape'), 'Star')
    const styleEntry = canvas.getByLabelText('Value to Trigger').closest('.series-item')!
    await userEvent.type(within(styleEntry as HTMLElement).getByLabelText('Label', { exact: true }), 'Atlanta marker')
    await waitFor(() => expect(city('Atlanta')?.querySelector('.visx-glyph-star')).toBeVisible())
    expect(city('Yosemite')?.querySelector('.visx-glyph-circle')).toBeVisible()
    expect(canvas.getByRole('region', { name: 'Legend' })).toHaveTextContent('Atlanta marker')

    await addDropdownFilter(canvas, 'State')
    await openAccordion(canvas, 'Type')
    await userEvent.selectOptions(selectWithLabel(canvas, 'Filter Controlling State Picked'), 'State')
    const state = canvas.getByRole('combobox', { name: 'Filter by State' })

    await userEvent.selectOptions(state, 'California')
    await waitFor(() => {
      expect(city('Yosemite')).toBeVisible()
      expect(canvasElement.querySelector('g.county[data-geo-id="06043"]')).toBeVisible()
      expect(canvasElement.querySelector('g.county[data-geo-id^="13"]')).not.toBeInTheDocument()
    })
    await userEvent.selectOptions(state, 'Georgia')
    await waitFor(() => {
      expect(city('Yosemite')).toBeUndefined()
      expect(canvasElement.querySelector('g.county[data-geo-id="13067"]')).toBeVisible()
      expect(canvasElement.querySelector('g.county[data-geo-id^="06"]')).not.toBeInTheDocument()
    })
    await userEvent.selectOptions(state, 'California')
    await waitFor(() => expect(city('Yosemite')).toBeVisible())
  }
}
