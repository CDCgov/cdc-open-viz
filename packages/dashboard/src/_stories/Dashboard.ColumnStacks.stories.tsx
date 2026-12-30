import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, userEvent, waitFor, within } from 'storybook/test'
import { assertVisualizationRendered, performAndAssert, waitForPresence } from '@cdc/core/helpers/testing'
import { CURRENT_COVE_CONFIG_VERSION } from '@cdc/core/helpers/coveUpdateWorker'
import CdcEditor from '@cdc/editor/src/CdcEditor'
import galleryConfig from '../../examples/dashboard-gallery.json'
import mapConfig from '../../examples/map.json'

const bite = galleryConfig.visualizations['data-bite1628875468150']
const map = mapConfig.visualizations['map1744661014711']
const config = {
  ...mapConfig,
  version: CURRENT_COVE_CONFIG_VERSION,
  dashboard: { ...mapConfig.dashboard, sharedFilters: [] },
  datasets: { ...galleryConfig.datasets, ...mapConfig.datasets },
  visualizations: {
    'bite-a': { ...bite, uid: 'bite-a', biteBody: 'Data Bite A' },
    'bite-b': { ...bite, uid: 'bite-b', biteBody: 'Data Bite B' },
    'map-a': { ...map, uid: 'map-a', general: { ...map.general, title: 'Map A' } },
    'map-b': { ...map, uid: 'map-b', general: { ...map.general, title: 'Map B' } }
  },
  rows: [
    {
      columns: [
        { width: 6, widgets: [{ widget: 'bite-a' }] },
        { width: 6, widgets: [{ widget: 'bite-b' }] }
      ]
    },
    {
      columns: [
        { width: 6, widgets: [{ widget: 'map-a' }] },
        { width: 6, widgets: [{ widget: 'map-b' }] }
      ]
    }
  ]
}

const meta: Meta<typeof CdcEditor> = {
  title: 'Regression Tests/Dashboard/Column Stacks',
  component: CdcEditor,
  args: { config },
  parameters: {
    viewport: {
      options: {
        wide: { name: 'Wide', styles: { width: '1280px', height: '900px' } },
        narrow: { name: 'Narrow', styles: { width: '600px', height: '900px' } }
      }
    }
  }
}

export default meta
type Story = StoryObj<typeof CdcEditor>

const checkStackLayout =
  (narrow: boolean): NonNullable<Story['play']> =>
  async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await waitForPresence('.builder-column .widget--in-row', canvasElement)
    const columns = Array.from(canvasElement.querySelectorAll<HTMLElement>('.builder-column:has(.widget--in-row)'))
    expect(columns).toHaveLength(4)

    const user = userEvent.setup()
    for (const index of [0, 1]) {
      const target = within(columns[index])
      const source = within(columns[index + 2])
      await user.click(target.getByRole('button', { name: 'Add to this column' }))
      await user.click(source.getByTitle('Copy Component'))
      await performAndAssert(
        'Paste a Map beneath its Data Bite',
        () => columns[index].querySelectorAll('.widget--in-row').length,
        () => user.click(target.getByRole('button', { name: /paste copied component/i })),
        (_before, after) => after === 2
      )
    }

    await user.click(canvas.getByText('Dashboard Preview'))
    const previewRow = await waitForPresence('[data-row-index="0"]', canvasElement)
    await assertVisualizationRendered(previewRow)
    const row = within(previewRow)
    const labels = await Promise.all(
      ['Data Bite A', 'Map A', 'Data Bite B', 'Map B'].map(label => row.findByText(label, { exact: true }))
    )
    const [biteA, mapA, biteB, mapB] = labels.map(
      label => label.closest<HTMLElement>('.cove-visualization.type-data-bite, .cove-visualization.type-map')!
    )
    expect(biteA.parentElement).toBe(mapA.parentElement)
    expect(biteB.parentElement).toBe(mapB.parentElement)

    const gap = 1.5 * parseFloat(getComputedStyle(canvasElement.ownerDocument.documentElement).fontSize)
    await waitFor(() => {
      const [a, aMap, b, bMap] = [biteA, mapA, biteB, mapB].map(viz => viz.getBoundingClientRect())
      const firstColumn = biteA.parentElement.getBoundingClientRect()
      const secondColumn = biteB.parentElement.getBoundingClientRect()
      expect(aMap.top - a.bottom).toBeCloseTo(gap)
      expect(bMap.top - b.bottom).toBeCloseTo(gap)
      if (narrow) {
        expect(secondColumn.top - firstColumn.bottom).toBeCloseTo(gap)
        expect(a.left).toBeCloseTo(b.left)
      } else {
        expect(a.top).toBeCloseTo(b.top)
        expect(secondColumn.left - firstColumn.right).toBeCloseTo(gap)
      }
    })
  }

export const SideBySide: Story = {
  globals: { viewport: { value: 'wide' } },
  play: checkStackLayout(false)
}

export const Wrapped: Story = {
  globals: { viewport: { value: 'narrow' } },
  play: checkStackLayout(true)
}
