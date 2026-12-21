import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fireEvent, userEvent, waitFor, within } from 'storybook/test'
import { openAccordion, waitForEditor, waitForPresence } from '@cdc/core/helpers/testing'
import CdcMap from '../CdcMap'
import { createNewMapConfig } from '../helpers/createNewMapConfig'
import { geoAlbersUsaTerritories } from 'd3-composite-projections'
import { feature } from 'topojson-client'
import counties2019 from '../components/UsaMap/data/cb_2019_us_county_20m.json'
import { countyColumns, mockCountyTopology } from './countyStoryFixtures'

// Source regression: docs/qa/regression-scripts/us-county-numeric-drilldown.md

const meta: Meta<typeof CdcMap> = {
  title: 'Regression Tests/Map',
  component: CdcMap,
  parameters: { layout: 'fullscreen' },
  beforeEach: () => mockCountyTopology()
}

export default meta
type Story = StoryObj<typeof CdcMap>

export const CountyNumericDrilldown: Story = {
  name: 'MAP-004 — U.S. county numeric drilldown',
  args: {
    isEditor: true,
    config: createNewMapConfig({
      general: { type: 'data', geoType: 'us-county', allowMapZoom: true },
      columns: countyColumns,
      data: [
        { FIPS: '04013', Value: 13 },
        { FIPS: '13067', Value: 67 }
      ]
    })
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await waitForEditor(canvas)
    const map = (await canvas.findByRole('img', { name: /county map/i })) as HTMLCanvasElement
    const tooltip = canvasElement.querySelector<HTMLElement>('[id$="-canvas"].tooltip')!
    const stateGeometry = feature(
      counties2019 as any,
      counties2019.objects.states as any
    ) as unknown as GeoJSON.FeatureCollection
    const countyClientPoint = (coordinates: [number, number], stateId?: string) => {
      const projection = geoAlbersUsaTerritories()
        .scale(map.width * 1.25)
        .translate([map.width / 2, map.height / 2])
      if (stateId) {
        const state = stateGeometry.features.find(shape => shape.id === stateId)!
        projection.fitExtent(
          [
            [10, 10],
            [map.width, map.height - 10]
          ],
          state
        )
      }
      const [x, y] = projection(coordinates)!
      const bounds = map.getBoundingClientRect()
      return {
        clientX: bounds.left + (x * bounds.width) / map.width,
        clientY: bounds.top + (y * bounds.height) / map.height
      }
    }

    const maricopa: [number, number] = [-112.074, 33.448]
    const cobb: [number, number] = [-84.55, 33.95]
    const verifyHover = async (point: [number, number], name: string, value: number, stateId?: string) => {
      fireEvent.mouseOut(map)
      expect(tooltip).not.toBeVisible()
      fireEvent.mouseMove(map, countyClientPoint(point, stateId))
      await waitFor(() => {
        expect(tooltip).toBeVisible()
        expect(tooltip).toHaveTextContent(name)
        expect(tooltip).toHaveTextContent(`Value: ${value}`)
      })
    }
    const snapshot = () => map.toDataURL()
    await waitFor(() => {
      const pixels = map.getContext('2d')!.getImageData(0, 0, map.width, map.height).data
      expect(pixels.some((channel, index) => index % 4 === 3 && channel > 0)).toBe(true)
    })
    const overview = snapshot()
    expect(canvas.queryByRole('button', { name: 'Reset Zoom' })).not.toBeInTheDocument()
    await verifyHover(maricopa, 'Maricopa', 13)
    fireEvent.click(map, countyClientPoint(maricopa))
    await canvas.findByRole('button', { name: 'Reset Zoom' })
    await waitFor(() => expect(snapshot()).not.toBe(overview))
    await verifyHover(maricopa, 'Maricopa', 13, '04')

    await openAccordion(canvas, 'Interactivity')
    await userEvent.selectOptions(canvas.getByRole('combobox', { name: /Detail displays on/i }), 'click')
    fireEvent.click(map, countyClientPoint(maricopa, '04'))
    const modal = (await waitForPresence('.modal-content', canvasElement)) as HTMLElement
    expect(modal).toHaveTextContent(/Maricopa/)
    expect(modal).toHaveTextContent('Value: 13')
    await userEvent.click(modal.querySelector<HTMLButtonElement>('.modal-close')!)
    await userEvent.click(canvas.getByRole('button', { name: 'Reset Zoom' }))
    await waitFor(() => {
      expect(canvas.queryByRole('button', { name: 'Reset Zoom' })).not.toBeInTheDocument()
      expect(snapshot()).toBe(overview)
    })

    await userEvent.selectOptions(canvas.getByRole('combobox', { name: /Detail displays on/i }), 'hover')
    await verifyHover(cobb, 'Cobb', 67)
    fireEvent.click(map, countyClientPoint(cobb))
    const georgiaReset = await canvas.findByRole('button', { name: 'Reset Zoom' })
    await waitFor(() => expect(snapshot()).not.toBe(overview))
    await verifyHover(cobb, 'Cobb', 67, '13')
    await userEvent.click(georgiaReset)
    await waitFor(() => {
      expect(canvas.queryByRole('button', { name: 'Reset Zoom' })).not.toBeInTheDocument()
      expect(snapshot()).toBe(overview)
    })
  }
}
