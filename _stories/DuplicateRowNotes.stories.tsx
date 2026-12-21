import { composeStory } from '@storybook/react'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, waitFor, within } from 'storybook/test'
import { openAccordion, waitForEditor } from '@cdc/core/helpers/testing'

import chartMeta, { ResolveWithFilter } from '../packages/chart/src/_stories/Chart.DuplicateRows.stories'
import mapMeta, {
  GeographyValidationHiddenByDefault
} from '../packages/map/src/_stories/CdcMap.WorldGeographyValidation.stories'

const ChartExample = composeStory(ResolveWithFilter, chartMeta)
const MapExample = composeStory(GeographyValidationHiddenByDefault, mapMeta)

const meta: Meta = {
  title: 'Components/Templates/Duplicate Row Notes'
}

export default meta

export const Chart: StoryObj = {
  render: () => <ChartExample />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await waitForEditor(canvas)
    await openAccordion(canvas, 'Date/Category Axis')
    await waitFor(() => expect(canvas.getByRole('note', { name: 'Duplicate rows' })).toBeVisible())
  }
}

export const WorldMap: StoryObj = {
  parameters: { coveDeveloperMode: false },
  beforeEach: mapMeta.beforeEach,
  render: () => <MapExample />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await waitForEditor(canvas)
    await openAccordion(canvas, 'Columns')
    await waitFor(() => expect(canvas.getByRole('note', { name: 'Geography matching guidance' })).toBeVisible())
    await expect(canvas.queryByRole('region', { name: 'World map geography validation' })).not.toBeInTheDocument()
  }
}
