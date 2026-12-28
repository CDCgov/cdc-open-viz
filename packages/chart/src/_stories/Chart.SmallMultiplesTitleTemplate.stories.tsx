import { useCallback, useRef, useState } from 'react'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, userEvent, waitFor } from 'storybook/test'

import {
  assertVisualizationRendered,
  openAccordion,
  performAndAssert,
  waitForAbsence,
  waitForEditor,
  waitForPresence
} from '@cdc/core/helpers/testing'
import Dashboard from '@cdc/dashboard/src/CdcDashboard'
import type { MultiDashboardConfig } from '@cdc/dashboard/src/types/MultiDashboard'
import Chart from '../CdcChartComponent'
import type { ChartConfig } from '../types/ChartConfig'
import smallMultiplesBars from './_mock/small_multiples/small_multiples_bars.json'

const rows = [
  { State: 'CA', Week: 'Current period', Cases: '10', Level: 'A level that wraps onto a second line at narrow widths' },
  { State: 'NY', Week: 'Current period', Cases: '20', Level: '<em>draft</em>' }
]
const titleTemplate = '<strong title={{tileTitle}}>{{tileTitle}}</strong><br>{{level}}'
const defaultTemplate = '{{tileTitle}}'

const makeConfig = (data = rows, template?: string): ChartConfig =>
  ({
    ...smallMultiplesBars,
    data,
    formattedData: data,
    dataUrl: '',
    runtimeDataUrl: '',
    dataFileSourceType: 'file',
    filters: [],
    table: { ...smallMultiplesBars.table, show: false },
    legend: { ...smallMultiplesBars.legend, hide: true },
    visualizationSubType: 'regular',
    xAxis: { ...smallMultiplesBars.xAxis, dataKey: 'Week', type: 'categorical' },
    yAxis: { ...smallMultiplesBars.yAxis, label: 'Cases', titlePlacement: 'top', hideAxis: false, hideTicks: false },
    series: [{ dataKey: 'Cases', name: 'Reported cases', type: 'Bar', axis: 'Left', tooltip: true }],
    smallMultiples: {
      mode: 'by-column',
      tileColumn: 'State',
      tilesPerRowDesktop: 2,
      tilesPerRowMobile: 1,
      tileTitles: { CA: 'California', NY: 'New York' },
      titleTemplate: template
    },
    markupVariables: [{ name: 'level', tag: '{{level}}', columnName: 'Level', conditions: [] }],
    enableMarkupVariables: true
  } as ChartConfig)

const titlesIn = (root: HTMLElement) => Array.from(root.querySelectorAll('.tile-title'), title => title.textContent)
const formattedTitle = '.tile-title strong[title="New York"]'

function EditorWithReload() {
  const [preview, setPreview] = useState(() => ({ config: makeConfig(), revision: 0 }))
  const exported = useRef(preview.config)
  const captureConfig = useCallback((config: ChartConfig) => {
    exported.current = config
  }, [])

  const reloadConfig = () => {
    const config = JSON.parse(JSON.stringify(exported.current))
    setPreview(previous => ({ config, revision: previous.revision + 1 }))
  }

  return (
    <>
      <button type='button' onClick={reloadConfig}>
        Reload exported configuration
      </button>
      <Chart
        key={preview.revision}
        config={preview.config}
        setConfig={captureConfig}
        isEditor
        interactionLabel='tile-title-editor'
      />
    </>
  )
}

const wideConfig = makeConfig(rows, titleTemplate)
const addedTileConfig = makeConfig(
  [...rows, { State: 'WA', Week: 'Current period', Cases: '30', Level: 'High' }],
  titleTemplate
)

function ResponsiveTiles() {
  const [config, setConfig] = useState(wideConfig)

  return (
    <div data-testid='chart-width' style={{ width: 800, maxWidth: '100%' }}>
      <button type='button' onClick={() => setConfig(addedTileConfig)}>
        Add a tile
      </button>
      <Chart config={config} interactionLabel='responsive-tile-titles' />
    </div>
  )
}

const meta = { title: 'Components/Templates/Chart/Small Multiples/Title Template', component: Chart } satisfies Meta<
  typeof Chart
>
export default meta
type Story = StoryObj<typeof meta>

export const EditFormatAndReload: Story = {
  args: { interactionLabel: 'tile-title-editor' },
  render: () => <EditorWithReload />,
  play: async ({ canvasElement, canvas }) => {
    const openTemplate = async () => {
      await waitForEditor(canvas)
      await openAccordion(canvas, 'Small Multiples')
      return canvas.findByRole('textbox', { name: 'Tile Title Template' })
    }
    const reload = async () => {
      await userEvent.click(canvas.getByRole('button', { name: 'Reload exported configuration' }))
      return openTemplate()
    }
    const titles = () => titlesIn(canvasElement)
    await assertVisualizationRendered(canvasElement)
    const field = await openTemplate()
    expect(field).toHaveValue(defaultTemplate)

    await performAndAssert(
      'Format tile titles',
      () => canvasElement.querySelector(formattedTitle)?.textContent,
      async () => {
        await userEvent.clear(field)
        await userEvent.paste(titleTemplate)
      },
      (_before, after) => after === 'New York'
    )

    const reloadedField = await reload()
    expect(reloadedField).toHaveValue(titleTemplate)
    expect(await waitForPresence(formattedTitle, canvasElement)).toHaveTextContent('New York')
    await userEvent.clear(reloadedField)
    await waitForAbsence('.tile-title', canvasElement)
    const blankField = await reload()
    expect(blankField).toHaveValue('')
    await assertVisualizationRendered(canvasElement)
    expect(titles()).toEqual([])

    await performAndAssert(
      'Restore the original title token',
      titles,
      async () => {
        await userEvent.click(blankField)
        await userEvent.paste(defaultTemplate)
      },
      (_before, after) => after.join(', ') === 'California, New York'
    )
    await userEvent.selectOptions(canvas.getByLabelText(/tile mode/i), 'by-series')
    expect(await canvas.findByText('Reported cases', { selector: '.tile-title' })).toBeVisible()
    expect(canvas.getByRole('textbox', { name: 'Tile Title Template' })).toHaveValue(defaultTemplate)
  }
}

export const ResizeAndAddTiles: Story = {
  args: { interactionLabel: 'responsive-tile-titles' },
  render: () => <ResponsiveTiles />,
  play: async ({ canvasElement, canvas }) => {
    await assertVisualizationRendered(canvasElement)
    const plotTops = () =>
      Array.from(canvasElement.querySelectorAll('.tile-chart'), plot => plot.getBoundingClientRect().top)
    const plotsAligned = (tops: number[]) => tops.length >= 2 && Math.abs(tops[0] - tops[1]) < 0.1

    await waitFor(() => expect(plotsAligned(plotTops())).toBe(true))
    const newYork = canvasElement.querySelector(formattedTitle)?.closest('.tile-title')
    expect(newYork).toHaveTextContent('New York<em>draft</em>')
    expect(newYork?.querySelector('em')).toBeNull()
    expect(canvasElement.querySelector('.y-axis-top-title')).toHaveTextContent('Cases')

    const container = canvas.getByTestId('chart-width')
    container.style.width = '410px'
    try {
      await waitFor(() => {
        const [first, second] = plotTops()
        expect(second).toBeGreaterThan(first)
      })
    } finally {
      container.style.width = '800px'
    }
    await waitFor(() => expect(plotsAligned(plotTops())).toBe(true))

    await userEvent.click(canvas.getByRole('button', { name: 'Add a tile' }))
    const addedTitle = await canvas.findByText('WA', { selector: '.tile-title strong' })
    expect(addedTitle.closest('.tile-title')).toHaveTextContent('WAHigh')
  }
}

const dashboardConfig = {
  type: 'dashboard',
  version: '4.27.1',
  dashboard: { theme: 'theme-blue', title: 'Small multiple title templates' },
  rows: [{ columns: [{ width: 12, widgets: [{ widget: 'small-multiples' }] }] }],
  visualizations: {
    'small-multiples': {
      ...makeConfig(),
      uid: 'small-multiples',
      dataKey: 'chartData',
      smallMultiples: { mode: 'by-series', titleTemplate: '<strong>{{tileTitle}}</strong>' }
    }
  },
  datasets: {
    chartData: {
      data: rows,
      preview: true,
      dataFileName: 'chartData.json',
      dataFileSourceType: 'file',
      dataFileFormat: 'JSON'
    }
  },
  table: { show: false }
} as unknown as MultiDashboardConfig

export const DashboardChild: Story = {
  args: { interactionLabel: 'dashboard-tile-titles' },
  render: () => <Dashboard config={dashboardConfig} isEditor={false} />,
  play: async ({ canvasElement, canvas }) => {
    await assertVisualizationRendered(canvasElement)
    expect(await canvas.findByText('Reported cases', { selector: '.tile-title strong' })).toBeVisible()
  }
}
