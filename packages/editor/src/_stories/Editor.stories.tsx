import { useLayoutEffect, useState } from 'react'
import { Meta, StoryObj } from '@storybook/react-vite'
import CdcEditor from '../CdcEditor'
import { within, userEvent, expect, waitFor } from 'storybook/test'
import ChartEditorConfig from '../../../chart/src/_stories/_mock/editor-tests/bar-chart-editor-test.json'
import MapConfig from '../../../map/src/_stories/_mock/default-patterns.json'
import DashboardConfig from '../../../dashboard/src/_stories/_mock/dashboard_no_filter.json'
import DataTableConfig from '../../../data-table/examples/data-table-example.json'
import { assertVisualizationRendered, waitForPresence } from '@cdc/core/helpers/testing'
import { createNewChartConfig } from '@cdc/chart/src/helpers/createNewChartConfig'

const DATA_TABLE_EDITOR_CONFIG = {
  ...(() => {
    const { dataUrl, ...configWithoutDataUrl } = DataTableConfig
    return configWithoutDataUrl
  })(),
  data: [
    {
      week_end: '2025-10-04',
      new_admissions_100k_currentweek: '0.29',
      percent_hospitals_reporting: '90.88',
      geography: 'United States',
      pathogen: 'Influenza',
      reporting_above_80_percent: 'True'
    }
  ],
  filters: []
}

const NETWORK_SAMPLE_DATA_EDITOR_CONFIG = createNewChartConfig({
  type: 'chart',
  visualizationType: 'Network',
  visualizationSubType: 'regular',
  newViz: true,
  data: [],
  datasets: {}
})

const FILE_BACKED_CHART_CONFIG = {
  ...ChartEditorConfig,
  dataFileName: 'prototype.csv',
  dataFileSourceType: 'file',
  tracking: { modernizationAccepted: true }
}

const LIVE_URL = 'https://example.gov/api/live-chart.json'

const LIVE_URL_CHART_CONFIG = {
  ...ChartEditorConfig,
  dataUrl: LIVE_URL,
  dataFileName: LIVE_URL,
  dataFileSourceType: 'url'
}

const NON_LIVE_URL_CHART_CONFIG = {
  ...ChartEditorConfig,
  dataFileName: LIVE_URL,
  dataFileSourceType: 'url'
}

const LIVE_URL_DASHBOARD_CONFIG = {
  ...DashboardConfig,
  datasets: {
    ...DashboardConfig.datasets,
    'dashboard_example_map.csv': {
      ...DashboardConfig.datasets['dashboard_example_map.csv'],
      dataUrl: LIVE_URL,
      dataFileName: LIVE_URL,
      dataFileSourceType: 'url'
    }
  }
}

const TRANSFORMED_COLUMN_CHART_CONFIG = {
  ...FILE_BACKED_CHART_CONFIG,
  data: [{ year: '2025', measure: 'Cases', value: '1' }],
  formattedData: [{ year: '2025', Cases: '1' }],
  dataDescription: {
    horizontal: false,
    series: true,
    singleRow: false,
    xKey: 'year',
    seriesKey: 'measure',
    valueKey: 'value'
  },
  xAxis: { ...ChartEditorConfig.xAxis, dataKey: 'year', label: 'Year' },
  series: [{ ...ChartEditorConfig.series[0], dataKey: 'Cases' }]
}

const loadConfigFromTextArea = async (canvasElement, config) => {
  const user = userEvent.setup()
  const textArea = canvasElement.querySelector('#pasteConfig') as HTMLTextAreaElement
  const loadButton = canvasElement.querySelector('#load-data') as HTMLButtonElement

  expect(textArea).toBeTruthy()
  expect(loadButton).toBeTruthy()

  await user.click(textArea)
  await user.clear(textArea)
  await user.paste(JSON.stringify(config))
  await user.click(loadButton)
}

const assertImportDataTabAccessible = async canvas => {
  const user = userEvent.setup()
  await user.click(canvas.getByText('2. Import Data'))
  await expect(canvas.findByRole('heading', { name: 'Data Preview' })).resolves.toBeTruthy()
}

// Capture the production save event, including the stripped published config.
const AdoptionTrackingEditor = args => {
  const [loaded, setLoaded] = useState({ config: args.config, revision: 0 })
  const [exported, setExported] = useState('')
  useLayoutEffect(() => {
    const capture = (event: CustomEvent<string>) => setExported(event.detail)
    window.addEventListener('updateVizConfig', capture)
    return () => window.removeEventListener('updateVizConfig', capture)
  }, [])
  return (
    <>
      <button
        disabled={!exported}
        onClick={() => {
          setLoaded(previous => ({ config: JSON.parse(exported), revision: previous.revision + 1 }))
          setExported('')
        }}
      >
        Reload saved adoption config
      </button>
      <output data-testid='saved-adoption-config' hidden>
        {exported}
      </output>
      <CdcEditor {...args} key={loaded.revision} config={loaded.config} />
    </>
  )
}

const readAdoptionConfig = (canvasElement: HTMLElement) =>
  JSON.parse(within(canvasElement).getByTestId('saved-adoption-config').textContent)

const expectAdoption = async (canvasElement: HTMLElement, expected: Record<string, boolean | undefined>) => {
  await waitFor(() => {
    const config = readAdoptionConfig(canvasElement)
    for (const [marker, value] of Object.entries(expected)) {
      expect(config.tracking?.[marker]).toBe(value)
    }
  })
}

const meta: Meta<typeof CdcEditor> = {
  title: 'Components/Pages/CdcEditor',
  component: CdcEditor
}
export default meta

type Story = StoryObj<typeof CdcEditor>

export const DefaultEditor: Story = {
  args: {
    config: {}
  }
}

export const PreviewTableTests: Story = {
  args: {},
  parameters: {},
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const user = userEvent.setup()

    const mapButton = await canvas.findByRole('button', { name: 'United States (State- or County-Level)' })
    await user.click(mapButton)

    await user.click(canvas.getByText('2. Import Data'))

    const sampleData = await canvas.findByText('United States: County Sample Data')
    await user.click(sampleData)

    await expect(canvas.findByRole('heading', { name: 'Data Preview' })).resolves.toBeTruthy()
  }
}

export const NetworkSampleDataExample: Story = {
  args: { config: NETWORK_SAMPLE_DATA_EDITOR_CONFIG },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const user = userEvent.setup()

    await user.click(canvas.getByText('2. Import Data'))
    await user.click(await canvas.findByRole('button', { name: 'Network Chart Data' }))

    await expect(canvas.findByRole('heading', { name: 'Data Preview' })).resolves.toBeTruthy()
    await expect(canvas.findByText('source')).resolves.toBeTruthy()
    await expect(canvas.findAllByText('Community Clinic')).resolves.not.toHaveLength(0)
    expect(canvas.queryByRole('button', { name: 'Chart Sample Data' })).not.toBeInTheDocument()
  }
}

export const LoadChartJsonConfig: Story = {
  args: {
    config: {}
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await loadConfigFromTextArea(canvasElement, ChartEditorConfig)
    await assertImportDataTabAccessible(canvas)
  }
}

export const LoadMapJsonConfig: Story = {
  args: {
    config: {}
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await loadConfigFromTextArea(canvasElement, MapConfig)
    await assertImportDataTabAccessible(canvas)
  }
}

export const LoadDashboardJsonConfig: Story = {
  args: {
    config: {}
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await loadConfigFromTextArea(canvasElement, DashboardConfig)
    await assertImportDataTabAccessible(canvas)
  }
}

export const LoadDataTableJsonConfig: Story = {
  args: {
    config: {}
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await loadConfigFromTextArea(canvasElement, DATA_TABLE_EDITOR_CONFIG)
    await assertImportDataTabAccessible(canvas)
  }
}

export const DownloadDashboardDatasetCSV: Story = {
  args: { config: {} },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const user = userEvent.setup()

    const sourceFile = 'dashboard_example_map.csv'
    const secondFile = 'second-dataset.csv'
    await loadConfigFromTextArea(canvasElement, {
      ...DashboardConfig,
      datasets: {
        ...DashboardConfig.datasets,
        [secondFile]: { ...DashboardConfig.datasets[sourceFile], dataFileName: secondFile, preview: false }
      }
    })
    await user.click(canvas.getByText('2. Import Data'))
    const table = await canvas.findByRole('table', { name: 'Data Sources' })
    const dataSources = within(table)
    expect(dataSources.getAllByRole('columnheader').map(header => header.textContent)).toEqual([
      'File',
      'Size',
      'Type',
      'Actions',
      'Edit',
      'Delete'
    ])
    expect(table.querySelector('thead')).toHaveStyle({ backgroundColor: '#005eaa' })
    const sourceCell = dataSources.getByRole('cell', { name: sourceFile })
    expect(sourceCell).toHaveStyle({ backgroundColor: '#eee' })
    expect(dataSources.getByRole('cell', { name: secondFile })).toHaveStyle({ backgroundColor: '#fff' })
    const sourceRow = within(sourceCell.closest('tr')!)
    expect(sourceRow.getByRole('button', { name: 'Remove' })).toHaveStyle({ textDecorationLine: 'underline' })

    const originalCreateObjectURL = URL.createObjectURL
    const originalRevokeObjectURL = URL.revokeObjectURL
    const originalAnchorClick = HTMLAnchorElement.prototype.click
    let capturedBlob: Blob | null = null
    URL.createObjectURL = (blob: Blob) => {
      capturedBlob = blob
      return 'blob:test-mock'
    }
    URL.revokeObjectURL = () => {}
    HTMLAnchorElement.prototype.click = () => {}

    try {
      const downloadBtn = sourceRow.getByRole('button', { name: 'Download' })
      await user.click(downloadBtn)

      expect(capturedBlob).toBeTruthy()
      const text = await capturedBlob!.text()
      expect(text).toContain('Location')
      expect(text).toContain('Rate')
    } finally {
      URL.createObjectURL = originalCreateObjectURL
      URL.revokeObjectURL = originalRevokeObjectURL
      HTMLAnchorElement.prototype.click = originalAnchorClick
    }
  }
}

export const EditDashboardDatasetLabel: Story = {
  args: { config: {} },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const user = userEvent.setup()

    await loadConfigFromTextArea(canvasElement, DashboardConfig)
    await user.click(canvas.getByText('2. Import Data'))
    await expect(canvas.findByText('Data Sources')).resolves.toBeTruthy()

    await user.click(await canvas.findByRole('button', { name: 'Edit' }))
    const nameInput = await canvas.findByLabelText('Enter Dataset Name')
    await expect(nameInput).toHaveValue('dashboard_example_map.csv')

    await user.clear(nameInput)
    await user.type(nameInput, 'Dashboard map data')
    await user.click(canvas.getByRole('button', { name: 'Save' }))

    await expect(canvas.findByText('Dashboard map data')).resolves.toBeTruthy()
    await expect(canvas.findByText('Location')).resolves.toBeTruthy()
  }
}

export const ReplaceDashboardFileDataset: Story = {
  render: args => <AdoptionTrackingEditor {...args} />,
  args: { config: {} },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const user = userEvent.setup()
    const remoteData = [{ Location: 'Remote State', Rate: '4321' }]
    const remoteBlob = new Blob([JSON.stringify(remoteData)], { type: 'application/json' })
    const originalFetch = window.fetch
    const originalConsoleError = console.error
    console.error = () => {}
    window.fetch = input => {
      if (String(input).includes('fails.json')) {
        return Promise.resolve({ ok: false, status: 500 } as Response)
      }
      return Promise.resolve({
        ok: true,
        blob: () => Promise.resolve(remoteBlob),
        json: () => Promise.resolve(remoteData)
      } as Response)
    }

    try {
      await loadConfigFromTextArea(canvasElement, DashboardConfig)
      await user.click(canvas.getByText('2. Import Data'))
      const sources = within(await canvas.findByRole('table', { name: 'Data Sources' }))
      const originalFile = 'dashboard_example_map.csv'
      await expect(sources.findByRole('cell', { name: originalFile })).resolves.toBeVisible()

      await user.click(await canvas.findByRole('button', { name: 'Edit' }))
      expect(canvas.getByRole('button', { name: 'Replace File', exact: true })).toBeVisible()
      expect(canvas.getByRole('button', { name: 'Replace File with URL' })).toBeVisible()
      expect(canvas.queryByRole('button', { name: 'Reset configuration' })).not.toBeInTheDocument()
      const replacementFile = new File(['Location,Rate\nReplacement State,9876'], 'replacement.csv', {
        type: 'text/csv'
      })
      await user.upload(await canvas.findByLabelText('Replace dataset file'), replacementFile)

      expect(canvas.getByLabelText('Enter Dataset Name')).toHaveValue('replacement.csv')
      expect(sources.getByRole('cell', { name: originalFile })).toBeVisible()
      await expect(canvas.findByText('Alabama')).resolves.toBeTruthy()
      expect(canvas.queryByText('Replacement State')).not.toBeInTheDocument()
      await user.click(canvas.getByRole('button', { name: 'Cancel' }))
      expect(sources.getByRole('cell', { name: originalFile })).toBeVisible()

      await user.click(sources.getByRole('button', { name: 'Edit' }))
      expect(canvas.getByLabelText('Enter Dataset Name')).toHaveValue(originalFile)
      await user.upload(await canvas.findByLabelText('Replace dataset file'), replacementFile)
      await user.click(await canvas.findByRole('button', { name: 'Save & Load' }))

      await expect(canvas.findByText('Replacement State')).resolves.toBeTruthy()
      await expect(sources.findByRole('cell', { name: 'replacement.csv' })).resolves.toBeVisible()
      expect(sources.queryByRole('cell', { name: originalFile })).not.toBeInTheDocument()
      expect(canvas.queryByText('Alabama')).not.toBeInTheDocument()
      await expectAdoption(canvasElement, { fileToUrlConverted: undefined, columnRemappingApplied: undefined })
      await waitFor(() =>
        expect(readAdoptionConfig(canvasElement).datasets[originalFile].label).toBe('replacement.csv')
      )

      await user.click(await canvas.findByRole('button', { name: 'Edit' }))
      await expect(canvas.findByText('Current file: replacement.csv')).resolves.toBeTruthy()
      await user.click(await canvas.findByRole('button', { name: 'Replace File with URL' }))
      await expect(canvas.findByLabelText(/Always load from URL/)).resolves.toBeChecked()

      const draftUrlInput = await canvas.findByLabelText('Load data from external URL')
      await user.type(draftUrlInput, 'https://example.gov/api/draft.json')
      await user.click(await canvas.findByRole('button', { name: 'Cancel' }))
      await expectAdoption(canvasElement, { fileToUrlConverted: undefined, columnRemappingApplied: undefined })

      expect(canvas.queryByLabelText('Load data from external URL')).not.toBeInTheDocument()
      await expect(canvas.findByText('Current file: replacement.csv')).resolves.toBeTruthy()
      await expect(canvas.findByText('Replacement State')).resolves.toBeTruthy()

      await user.click(await canvas.findByRole('button', { name: 'Replace File with URL' }))
      const urlInput = await canvas.findByLabelText('Load data from external URL')
      await user.type(urlInput, 'https://example.gov/api/fails.json')
      await user.click(await canvas.findByRole('button', { name: 'Save & Load' }))

      await expect(canvas.findByText('Error fetching or parsing data file.')).resolves.toBeTruthy()
      await expectAdoption(canvasElement, { fileToUrlConverted: undefined, columnRemappingApplied: undefined })
      await expect(canvas.findByText('Replacement State')).resolves.toBeTruthy()

      await user.clear(urlInput)
      await user.type(urlInput, 'https://example.gov/api/dashboard.json')
      await user.click(await canvas.findByRole('button', { name: 'Save & Load' }))

      await expect(canvas.findByText('Remote State')).resolves.toBeTruthy()
      await expectAdoption(canvasElement, { fileToUrlConverted: true, columnRemappingApplied: undefined })
      expect(canvas.queryByText('Replacement State')).not.toBeInTheDocument()

      await user.click(await canvas.findByRole('button', { name: 'Edit' }))
      await expect(canvas.findByLabelText('Load data from external URL')).resolves.toHaveValue(
        'https://example.gov/api/dashboard.json'
      )
      await expect(canvas.findByLabelText(/Always load from URL/)).resolves.toBeChecked()
    } finally {
      window.fetch = originalFetch
      console.error = originalConsoleError
    }
  }
}

export const DownloadSingleVizCSV: Story = {
  args: { config: {} },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const user = userEvent.setup()

    await loadConfigFromTextArea(canvasElement, ChartEditorConfig)
    await user.click(canvas.getByText('2. Import Data'))
    await expect(canvas.findByRole('heading', { name: 'Data Preview' })).resolves.toBeTruthy()
    const sourceTable = within(await canvas.findByRole('table', { name: 'Data Source' }))
    expect(sourceTable.getAllByRole('columnheader').map(header => header.textContent)).toEqual([
      'File',
      'Size',
      'Type',
      'Actions',
      'Edit',
      'Delete'
    ])
    expect(sourceTable.getAllByRole('row')).toHaveLength(2)
    expect(canvas.queryByRole('button', { name: 'Add More Files' })).not.toBeInTheDocument()

    const originalCreateObjectURL = URL.createObjectURL
    const originalRevokeObjectURL = URL.revokeObjectURL
    const originalAnchorClick = HTMLAnchorElement.prototype.click
    let capturedBlob: Blob | null = null
    URL.createObjectURL = (blob: Blob) => {
      capturedBlob = blob
      return 'blob:test-mock'
    }
    URL.revokeObjectURL = () => {}
    HTMLAnchorElement.prototype.click = () => {}

    try {
      const downloadBtn = await sourceTable.findByRole('button', { name: 'Download' })
      await user.click(downloadBtn)

      expect(capturedBlob).toBeTruthy()
      const text = await capturedBlob!.text()
      expect(text).toContain('Year')
      expect(text).toContain('Category')
    } finally {
      URL.createObjectURL = originalCreateObjectURL
      URL.revokeObjectURL = originalRevokeObjectURL
      HTMLAnchorElement.prototype.click = originalAnchorClick
    }
  }
}

export const RemoveSingleVizSource: Story = {
  args: { config: FILE_BACKED_CHART_CONFIG },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const user = userEvent.setup()
    const originalConfirm = window.confirm
    try {
      await user.click(canvas.getByText('2. Import Data'))
      const table = await canvas.findByRole('table', { name: 'Data Source' })
      const remove = within(table).getByRole('button', { name: 'Remove' })

      window.confirm = () => false
      await user.click(remove)
      expect(table).toBeVisible()

      window.confirm = () => true
      await user.click(remove)
      expect(canvas.queryByRole('table', { name: 'Data Source' })).not.toBeInTheDocument()
      expect(await canvas.findByText('Upload File')).toBeVisible()
      expect(canvas.queryByRole('button', { name: 'Add More Files' })).not.toBeInTheDocument()
    } finally {
      window.confirm = originalConfirm
    }
  }
}

export const DownloadRemoteOnlySource: Story = {
  args: { config: { ...LIVE_URL_CHART_CONFIG, data: undefined, formattedData: undefined } },
  beforeEach: () => {
    const originalFetch = window.fetch
    window.fetch = (input, options) =>
      String(input) === LIVE_URL
        ? Promise.resolve(
            new Response(JSON.stringify(ChartEditorConfig.data), {
              headers: { 'content-type': 'application/json' }
            })
          )
        : originalFetch(input, options)
    return () => {
      window.fetch = originalFetch
    }
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const user = userEvent.setup()
    await user.click(canvas.getByText('2. Import Data'))
    const source = within(await canvas.findByRole('table', { name: 'Data Source' }))
    expect(source.getByRole('cell', { name: LIVE_URL })).toBeVisible()
    await waitFor(() => expect(source.getByRole('button', { name: 'Download' })).toBeEnabled())
  }
}

export const LoadFromApiUrlPreview: Story = {
  render: args => <AdoptionTrackingEditor {...args} />,
  args: { config: {} },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const user = userEvent.setup()

    // Intercept fetch and return JSON with a charset in the Content-Type header.
    // This exercises the MIME type normalisation fix: fetch preserves the full
    // Content-Type value (e.g. 'application/json; charset=utf-8') while the old
    // axios code would strip parameters, so the blob re-typing comparison
    // must use the base type before the semicolon.
    const mockData = [
      { state: 'Alabama', value: '42' },
      { state: 'Alaska', value: '37' },
      { state: 'Arizona', value: '55' }
    ]
    const replacementData = [
      { state: 'California', value: '99' },
      { state: 'Colorado', value: '88' }
    ]
    const mockBlob = new Blob([JSON.stringify(mockData)], { type: 'application/json; charset=utf-8' })
    const replacementBlob = new Blob([JSON.stringify(replacementData)], {
      type: 'application/json; charset=utf-8'
    })
    const originalFetch = window.fetch
    window.fetch = input =>
      Promise.resolve({
        ok: true,
        blob: () => Promise.resolve(String(input).includes('replacement.json') ? replacementBlob : mockBlob)
      } as Response)

    try {
      // Select Dashboard so the dataset name becomes meaningful and the
      // multi-dataset import flow is exercised
      await user.click(await canvas.findByRole('button', { name: 'Dashboard' }))

      await user.click(canvas.getByText('2. Import Data'))

      // Switch to the URL tab
      await user.click(await canvas.findByText('Load from URL'))

      // Both fields are required before the button is enabled
      const nameInput = await canvas.findByLabelText('Enter Dataset Name')
      const urlInput = await canvas.findByLabelText('Load data from external URL')
      await user.type(urlInput, 'https://example.gov/api/data.json')

      const loadButton = await canvas.findByRole('button', { name: 'Save & Load' })
      await expect(loadButton).toBeDisabled()

      await user.type(nameInput, 'api-data')
      await expect(loadButton).toBeEnabled()

      await user.click(loadButton)

      // After a successful dashboard dataset load the Data Sources table appears
      // and the preview panel should auto-populate (dataset is created with preview: true)
      await expect(canvas.findByText('Data Sources')).resolves.toBeTruthy()
      await expect(canvas.findByRole('heading', { name: 'Data Preview' })).resolves.toBeTruthy()
      await expectAdoption(canvasElement, { fileToUrlConverted: undefined, columnRemappingApplied: undefined })
      await expect(canvas.findByText('state')).resolves.toBeTruthy()
      await expect(canvas.findByText('Alabama')).resolves.toBeTruthy()

      // Navigate away to tab 3 then back to tab 2 — the dataset must survive the round-trip
      await user.click(canvas.getByText('3. Configure'))
      await user.click(canvas.getByText('2. Import Data'))

      await expect(canvas.findByText('Data Sources')).resolves.toBeTruthy()
      await expect(canvas.findByRole('heading', { name: 'Data Preview' })).resolves.toBeTruthy()
      await expectAdoption(canvasElement, { fileToUrlConverted: undefined, columnRemappingApplied: undefined })
      await expect(canvas.findByText('Alabama')).resolves.toBeTruthy()

      // Replacing a URL-backed dataset keeps its stable key but fully replaces
      // source-derived fields, so stale formattedData cannot win in Configure.
      await user.click(await canvas.findByRole('button', { name: 'Edit' }))
      const editUrlInput = await canvas.findByLabelText('Load data from external URL')
      await user.clear(editUrlInput)
      await user.type(editUrlInput, 'https://example.gov/api/replacement.json')
      await user.click(canvas.getByRole('button', { name: 'Save & Load' }))

      await expect(canvas.findByText('California')).resolves.toBeTruthy()
      expect(canvas.queryByText('Alabama')).not.toBeInTheDocument()

      await user.click(canvas.getByText('3. Configure'))
      await waitForPresence('.editor-heading', canvasElement)
      await user.click(canvas.getByText('Dashboard Preview'))
      await expect(canvas.findByText('California')).resolves.toBeTruthy()
    } finally {
      window.fetch = originalFetch
    }
  }
}

export const LoadStandaloneFromApiUrl: Story = {
  render: args => <AdoptionTrackingEditor {...args} />,
  args: { config: {} },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const user = userEvent.setup()
    const mockData = [
      { category: 'Alpha', value: '42' },
      { category: 'Beta', value: '37' }
    ]
    const mockBlob = new Blob([JSON.stringify(mockData)], { type: 'application/json' })
    const originalFetch = window.fetch
    window.fetch = () => Promise.resolve({ ok: true, blob: () => Promise.resolve(mockBlob) } as Response)

    try {
      await user.click(await canvas.findByRole('button', { name: 'Bar' }))
      await user.click(await canvas.findByText('Load from URL'))

      expect(canvas.queryByLabelText('Enter Dataset Name')).not.toBeInTheDocument()

      const urlInput = await canvas.findByLabelText('Load data from external URL')
      const loadButton = await canvas.findByRole('button', { name: 'Save & Load' })
      await expect(loadButton).toBeDisabled()

      await user.type(urlInput, 'https://example.gov/api/chart.json')
      await expect(loadButton).toBeEnabled()
      await user.click(loadButton)

      await expect(canvas.findByRole('heading', { name: 'Data Preview' })).resolves.toBeTruthy()
      await expectAdoption(canvasElement, { fileToUrlConverted: undefined, columnRemappingApplied: undefined })
      await expect(canvas.findByText('Alpha')).resolves.toBeTruthy()

      // Force DataImport to unmount and remount, matching an author leaving and returning to the tab.
      await user.click(canvas.getByText('1. Choose Visualization Type'))
      await user.click(canvas.getByText('2. Import Data'))

      expect(canvas.queryByLabelText('Enter Dataset Name')).not.toBeInTheDocument()
      const source = within(await canvas.findByRole('table', { name: 'Data Source' }))
      expect(source.getByRole('cell', { name: 'https://example.gov/api/chart.json' })).toBeVisible()
      expect(source.getByRole('cell', { name: 'JSON' })).toBeVisible()
      expect(source.getByRole('cell', { name: `${mockBlob.size}B` })).toBeVisible()
      await user.click(source.getByRole('button', { name: 'Edit' }))
      await expect(canvas.findByLabelText('Load data from external URL')).resolves.toHaveValue(
        'https://example.gov/api/chart.json'
      )
      await expect(canvas.findByRole('button', { name: 'Save & Load' })).resolves.toBeEnabled()
    } finally {
      window.fetch = originalFetch
    }
  }
}

export const ResetStandaloneDataConfiguration: Story = {
  render: args => <AdoptionTrackingEditor {...args} />,
  args: { config: TRANSFORMED_COLUMN_CHART_CONFIG },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const user = userEvent.setup()
    await user.click(canvas.getByText('2. Import Data'))
    const heading = canvas.getByRole('heading', { name: 'Data Configuration' })
    const reset = within(heading.parentElement!).getByRole('button', { name: 'Reset configuration' })
    expect(reset.getBoundingClientRect().left).toBeGreaterThan(heading.getBoundingClientRect().right)
    expect(canvas.queryByRole('heading', { name: 'Update Dataset' })).not.toBeInTheDocument()
    await user.click(reset)
    await waitFor(() => {
      const saved = readAdoptionConfig(canvasElement)
      expect(saved.dataDescription).toBeUndefined()
      expect(saved.data).toEqual(TRANSFORMED_COLUMN_CHART_CONFIG.data)
      expect(saved.dataFileName).toBe(TRANSFORMED_COLUMN_CHART_CONFIG.dataFileName)
      expect(saved.series).toEqual(TRANSFORMED_COLUMN_CHART_CONFIG.series)
    })
    expect(reset).toBeVisible()
    expect(canvas.queryByText('Data configured successfully')).not.toBeInTheDocument()
  }
}

export const ReplaceStandaloneFileWithUrl: Story = {
  render: args => <AdoptionTrackingEditor {...args} />,
  args: { config: FILE_BACKED_CHART_CONFIG },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const user = userEvent.setup()
    const remoteData = [
      {
        Year: '2030',
        Category: 'Remote data',
        'White, non-Hispanic': '4.2'
      }
    ]
    const mockBlob = new Blob([JSON.stringify(remoteData)], { type: 'application/json' })
    const originalFetch = window.fetch
    const originalConsoleError = console.error
    console.error = () => {}
    window.fetch = input => {
      if (String(input).includes('fails.json')) {
        return Promise.resolve({ ok: false, status: 500 } as Response)
      }
      return Promise.resolve({ ok: true, blob: () => Promise.resolve(mockBlob) } as Response)
    }

    try {
      await user.click(canvas.getByText('2. Import Data'))
      await expect(canvas.findByText('prototype.csv')).resolves.toBeTruthy()

      await user.click(await canvas.findByRole('button', { name: 'Edit' }))
      const replaceWithUrlButton = await canvas.findByRole('button', { name: 'Replace File with URL' })
      await user.click(replaceWithUrlButton)

      expect(canvas.queryByLabelText('Enter Dataset Name')).not.toBeInTheDocument()
      await expect(canvas.findByLabelText(/Always load from URL/)).resolves.toBeChecked()

      const draftUrlInput = await canvas.findByLabelText('Load data from external URL')
      await user.type(draftUrlInput, 'https://example.gov/api/draft.json')
      await user.click(await canvas.findByRole('button', { name: 'Cancel' }))
      await expectAdoption(canvasElement, { fileToUrlConverted: undefined, columnRemappingApplied: undefined })

      expect(canvas.queryByLabelText('Load data from external URL')).not.toBeInTheDocument()
      await expect(canvas.findByText('prototype.csv')).resolves.toBeTruthy()

      await user.click(await canvas.findByRole('button', { name: 'Edit' }))
      await user.click(await canvas.findByRole('button', { name: 'Replace File with URL' }))
      const urlInput = await canvas.findByLabelText('Load data from external URL')
      await user.type(urlInput, 'https://example.gov/api/fails.json')
      await user.click(await canvas.findByRole('button', { name: 'Save & Load' }))

      await expect(canvas.findByText('Error fetching or parsing data file.')).resolves.toBeTruthy()
      await expectAdoption(canvasElement, { fileToUrlConverted: undefined, columnRemappingApplied: undefined })
      await expect(canvas.findByText('prototype.csv')).resolves.toBeTruthy()

      await user.clear(urlInput)
      await user.type(urlInput, 'https://example.gov/api/chart.json')
      await user.click(await canvas.findByRole('button', { name: 'Save & Load' }))

      await expect(canvas.findByText('2030')).resolves.toBeTruthy()
      await expectAdoption(canvasElement, { fileToUrlConverted: true, columnRemappingApplied: undefined })
      expect(canvas.queryByLabelText('Load data from external URL')).not.toBeInTheDocument()
      await user.click(await canvas.findByRole('button', { name: 'Edit' }))
      await expect(canvas.findByLabelText('Load data from external URL')).resolves.toHaveValue(
        'https://example.gov/api/chart.json'
      )
      expect(canvas.getByRole('button', { name: 'Replace File with URL' })).toBeVisible()
      await user.click(canvas.getByRole('button', { name: 'Reload saved adoption config' }))
      await user.click(await canvas.findByText('2. Import Data'))
      await expectAdoption(canvasElement, { fileToUrlConverted: true, columnRemappingApplied: undefined })
    } finally {
      window.fetch = originalFetch
      console.error = originalConsoleError
    }
  }
}

export const InvalidJsonShowsValidationAlert: Story = {
  args: {
    config: {}
  },
  play: async ({ canvasElement }) => {
    const user = userEvent.setup()
    const textArea = canvasElement.querySelector('#pasteConfig') as HTMLTextAreaElement
    const loadButton = canvasElement.querySelector('#load-data') as HTMLButtonElement

    expect(textArea).toBeTruthy()
    expect(loadButton).toBeTruthy()

    const originalAlert = window.alert
    const originalOnError = window.onerror
    let alertText = ''

    window.alert = message => {
      alertText = String(message)
    }

    window.onerror = () => true

    try {
      await user.click(textArea)
      await user.clear(textArea)
      await user.paste('{"broken": true, }')
      await user.click(loadButton)

      await expect(alertText).toBe('The JSON that was entered is invalid.')
    } finally {
      window.alert = originalAlert
      window.onerror = originalOnError
    }
  }
}

export const SameLiveUrlShowsStableSchemaGuidance: Story = {
  name: 'Unchanged live URL shows stable-schema guidance',
  args: { config: LIVE_URL_CHART_CONFIG },
  beforeEach: () => {
    const originalFetch = window.fetch
    const replacementData = ChartEditorConfig.data.map(row => {
      const replacementRow: Record<string, string | number> = {
        ...row,
        Period: row.Year,
        Amount: row['White, non-Hispanic']
      }
      delete replacementRow.Year
      delete replacementRow['White, non-Hispanic']
      return replacementRow
    })
    const replacementBlob = new Blob([JSON.stringify(replacementData)], { type: 'application/json' })

    window.fetch = () =>
      Promise.resolve({
        ok: true,
        blob: () => Promise.resolve(replacementBlob),
        json: () => Promise.resolve(replacementData)
      } as Response)

    return () => {
      window.fetch = originalFetch
    }
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const user = userEvent.setup()
    const originalConfirm = window.confirm
    let confirmationCalls = 0

    window.confirm = () => {
      confirmationCalls += 1
      return false
    }

    try {
      await user.click(canvas.getByText('2. Import Data'))
      await user.click(await canvas.findByRole('button', { name: 'Edit' }))
      await expect(canvas.findByLabelText('Load data from external URL')).resolves.toHaveValue(LIVE_URL)
      await expect(canvas.findByLabelText(/Always load from URL/)).resolves.toBeChecked()

      await user.click(canvas.getByRole('button', { name: 'Save & Load' }))

      await expect(canvas.findByText(/This data source already loads live from this URL/)).resolves.toBeTruthy()
      expect(confirmationCalls).toBe(0)
      expect(canvas.queryByRole('heading', { name: 'Remap Changed Columns' })).not.toBeInTheDocument()
    } finally {
      window.confirm = originalConfirm
    }
  }
}

export const SameNonLiveUrlRemapsColumns: Story = {
  render: args => <AdoptionTrackingEditor {...args} />,
  name: 'Unchanged non-live URL remaps columns',
  args: { config: NON_LIVE_URL_CHART_CONFIG },
  beforeEach: () => {
    const originalFetch = window.fetch
    const replacementData = ChartEditorConfig.data.map(row => {
      const replacementRow: Record<string, string | number> = {
        ...row,
        Period: row.Year,
        Amount: row['White, non-Hispanic']
      }
      delete replacementRow.Year
      delete replacementRow['White, non-Hispanic']
      return replacementRow
    })
    const replacementBlob = new Blob([JSON.stringify(replacementData)], { type: 'application/json' })

    window.fetch = () =>
      Promise.resolve({
        ok: true,
        blob: () => Promise.resolve(replacementBlob),
        json: () => Promise.resolve(replacementData)
      } as Response)

    return () => {
      window.fetch = originalFetch
    }
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const user = userEvent.setup()

    await user.click(canvas.getByText('2. Import Data'))
    await user.click(await canvas.findByRole('button', { name: 'Edit' }))
    await expect(canvas.findByLabelText('Load data from external URL')).resolves.toHaveValue(LIVE_URL)
    await expect(canvas.findByLabelText(/Always load from URL/)).resolves.not.toBeChecked()

    await user.click(canvas.getByRole('button', { name: 'Save & Load' }))

    await expect(canvas.findByRole('heading', { name: 'Remap Changed Columns' })).resolves.toBeTruthy()
    await expect(canvas.findByLabelText('Replacement for Year')).resolves.toBeTruthy()
    await expect(canvas.findByLabelText('Replacement for White, non-Hispanic')).resolves.toBeTruthy()
  }
}

export const FileToUrlConversionWithRemapping: Story = {
  ...SameNonLiveUrlRemapsColumns,
  name: 'File to URL conversion records both markers only after mappings apply',
  args: { config: FILE_BACKED_CHART_CONFIG },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const user = userEvent.setup()
    await user.click(canvas.getByText('2. Import Data'))
    await user.click(await canvas.findByRole('button', { name: 'Edit' }))
    await user.click(await canvas.findByRole('button', { name: 'Replace File with URL' }))
    await user.type(await canvas.findByLabelText('Load data from external URL'), LIVE_URL)
    await user.click(canvas.getByRole('button', { name: 'Save & Load' }))
    await expect(canvas.findByRole('heading', { name: 'Remap Changed Columns' })).resolves.toBeTruthy()
    await expectAdoption(canvasElement, { fileToUrlConverted: undefined, columnRemappingApplied: undefined })
    await user.selectOptions(await canvas.findByLabelText('Replacement for Year'), 'Period')
    await user.selectOptions(await canvas.findByLabelText('Replacement for White, non-Hispanic'), 'Amount')
    await user.click(canvas.getByRole('button', { name: 'Apply & replace data' }))
    await expectAdoption(canvasElement, {
      fileToUrlConverted: true,
      columnRemappingApplied: true,
      modernizationAccepted: true
    })
    expect(readAdoptionConfig(canvasElement).xAxis.dataKey).toBe('Period')
    await user.click(canvas.getByRole('button', { name: 'Reload saved adoption config' }))
    await user.click(await canvas.findByText('2. Import Data'))
    await expectAdoption(canvasElement, {
      fileToUrlConverted: true,
      columnRemappingApplied: true,
      modernizationAccepted: true
    })
  }
}

export const BlockedRemappingDoesNotRecordAdoption: Story = {
  ...SameNonLiveUrlRemapsColumns,
  name: 'Ambiguous file to URL replacement does not record adoption',
  args: {
    config: {
      ...FILE_BACKED_CHART_CONFIG,
      data: [{ ...ChartEditorConfig.data[0], Category: 'Year' }]
    }
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const user = userEvent.setup()
    await user.click(canvas.getByText('2. Import Data'))
    await user.click(await canvas.findByRole('button', { name: 'Edit' }))
    await user.click(await canvas.findByRole('button', { name: 'Replace File with URL' }))
    await user.type(await canvas.findByLabelText('Load data from external URL'), LIVE_URL)
    await user.click(canvas.getByRole('button', { name: 'Save & Load' }))
    await expect(canvas.findByText(/appears both as a column name and as a value/)).resolves.toBeTruthy()
    expect(canvas.queryByRole('button', { name: 'Apply & replace data' })).not.toBeInTheDocument()
    await expectAdoption(canvasElement, { fileToUrlConverted: undefined, columnRemappingApplied: undefined })
    expect(readAdoptionConfig(canvasElement).dataFileName).toBe('prototype.csv')
    await user.click(canvas.getByRole('button', { name: 'Cancel column remapping' }))
    await expectAdoption(canvasElement, { fileToUrlConverted: undefined, columnRemappingApplied: undefined })
  }
}

export const SameLiveDashboardUrlPreservesData: Story = {
  name: 'Unchanged live dashboard URL preserves data and saves its label',
  args: { config: LIVE_URL_DASHBOARD_CONFIG },
  beforeEach: () => {
    const originalFetch = window.fetch
    const remoteData = DashboardConfig.datasets['dashboard_example_map.csv'].data
    const remoteBlob = new Blob([JSON.stringify(remoteData)], { type: 'application/json' })

    window.fetch = () =>
      Promise.resolve({
        ok: true,
        blob: () => Promise.resolve(remoteBlob),
        json: () => Promise.resolve(remoteData)
      } as Response)

    return () => {
      window.fetch = originalFetch
    }
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const user = userEvent.setup()

    await user.click(canvas.getByText('2. Import Data'))
    await user.click(await canvas.findByRole('button', { name: 'Edit' }))
    const datasetNameInput = await canvas.findByLabelText('Enter Dataset Name')
    await user.clear(datasetNameInput)
    await user.type(datasetNameInput, 'Renamed live dataset')

    await expect(canvas.findByLabelText('Load data from external URL')).resolves.toHaveValue(LIVE_URL)
    await expect(canvas.findByLabelText(/Always load from URL/)).resolves.toBeChecked()
    await user.click(canvas.getByRole('button', { name: 'Save & Load' }))

    await expect(canvas.findByText(/This data source already loads live from this URL/)).resolves.toBeTruthy()
    await expect(canvas.findByDisplayValue('Renamed live dataset')).resolves.toBeTruthy()
    await expect(canvas.findByText('Renamed live dataset')).resolves.toBeTruthy()
    await expect(canvas.findByText('Alabama')).resolves.toBeTruthy()
    expect(canvas.queryByRole('heading', { name: 'Remap Changed Columns' })).not.toBeInTheDocument()
  }
}

export const RemapStandaloneReplacementColumns: Story = {
  render: args => <AdoptionTrackingEditor {...args} />,
  args: { config: FILE_BACKED_CHART_CONFIG },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const user = userEvent.setup()
    const currentRow = ChartEditorConfig.data[0]
    const replacementRow: Record<string, string> = {
      ...currentRow,
      Period: '2035',
      Amount: currentRow['White, non-Hispanic']
    }
    delete replacementRow.Year
    delete replacementRow['White, non-Hispanic']
    const replacementFile = new File([JSON.stringify([replacementRow])], 'renamed-columns.json', {
      type: 'application/json'
    })

    await user.click(canvas.getByText('2. Import Data'))
    await user.click(await canvas.findByRole('button', { name: 'Edit' }))
    const replacementInput = await canvas.findByLabelText('Replace data file')
    await user.upload(replacementInput, replacementFile)

    await expect(canvas.findByRole('heading', { name: 'Remap Changed Columns' })).resolves.toBeTruthy()
    await expect(canvas.getByRole('button', { name: 'Apply & replace data' })).toBeDisabled()
    const remapDialog = within(canvas.getByRole('dialog', { name: 'Remap Changed Columns' }))
    await user.click(remapDialog.getByRole('button', { name: 'Cancel', exact: true }))
    await expectAdoption(canvasElement, { fileToUrlConverted: undefined, columnRemappingApplied: undefined })
    await user.upload(
      replacementInput,
      new File([replacementFile], 'retry-renamed-columns.json', { type: 'application/json' })
    )
    await user.selectOptions(await canvas.findByLabelText('Replacement for Year'), 'Period')
    await user.selectOptions(await canvas.findByLabelText('Replacement for White, non-Hispanic'), 'Amount')
    await expect(canvas.findByText(/configuration references will be replaced/)).resolves.toBeTruthy()
    await expectAdoption(canvasElement, { fileToUrlConverted: undefined, columnRemappingApplied: undefined })
    await user.click(canvas.getByRole('button', { name: 'Apply & replace data' }))
    await expectAdoption(canvasElement, { fileToUrlConverted: undefined, columnRemappingApplied: true })

    await expect(canvas.findByText('2035')).resolves.toBeTruthy()
    await user.click(canvas.getByText('3. Configure'))
    await assertVisualizationRendered(canvasElement)
    await expect(canvas.findAllByText('2035')).resolves.not.toHaveLength(0)
    await expectAdoption(canvasElement, { columnRemappingApplied: true, modernizationAccepted: true })
    await user.click(canvas.getByRole('button', { name: 'Reload saved adoption config' }))
    await assertVisualizationRendered(canvasElement)
    await expectAdoption(canvasElement, { columnRemappingApplied: true, modernizationAccepted: true })
  }
}

export const RemapDashboardReplacementColumns: Story = {
  render: args => <AdoptionTrackingEditor {...args} />,
  args: { config: {} },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const user = userEvent.setup()
    const replacementFile = new File(
      [JSON.stringify([{ Place: 'Remapped State', Amount: 2468 }])],
      'dashboard-renamed-columns.json',
      { type: 'application/json' }
    )

    await loadConfigFromTextArea(canvasElement, DashboardConfig)
    await user.click(canvas.getByText('2. Import Data'))
    await user.click(await canvas.findByRole('button', { name: 'Edit' }))
    const datasetNameInput = await canvas.findByLabelText('Enter Dataset Name')
    await user.clear(datasetNameInput)
    await user.type(datasetNameInput, 'Remapped Dataset')
    await user.upload(await canvas.findByLabelText('Replace dataset file'), replacementFile)
    expect(datasetNameInput).toHaveValue('Remapped Dataset')
    await user.click(canvas.getByRole('button', { name: 'Save & Load' }))

    await expect(canvas.findByRole('heading', { name: 'Remap Changed Columns' })).resolves.toBeTruthy()
    await user.selectOptions(await canvas.findByLabelText('Replacement for Location'), 'Place')
    await user.selectOptions(await canvas.findByLabelText('Replacement for Rate'), 'Amount')
    await expectAdoption(canvasElement, { fileToUrlConverted: undefined, columnRemappingApplied: undefined })
    await user.click(canvas.getByRole('button', { name: 'Apply & replace data' }))
    await expectAdoption(canvasElement, { fileToUrlConverted: undefined, columnRemappingApplied: true })

    await expect(canvas.findByText('Remapped State')).resolves.toBeTruthy()
    await expect(canvas.findByText('Remapped Dataset')).resolves.toBeTruthy()
    await user.click(canvas.getByText('3. Configure'))
    await waitForPresence('.editor-heading', canvasElement)
    await user.click(canvas.getByText('Dashboard Preview'))
    await assertVisualizationRendered(canvasElement)
    await expect(canvas.findByText('Remapped State')).resolves.toBeTruthy()
  }
}

export const RemapGeneratedColumnsInSingleModal: Story = {
  render: args => <AdoptionTrackingEditor {...args} />,
  args: { config: TRANSFORMED_COLUMN_CHART_CONFIG },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const user = userEvent.setup()
    const replacementFile = new File(
      [JSON.stringify([{ year: '2025', measure: 'Count', value: '10' }])],
      'renamed-generated-column.json',
      { type: 'application/json' }
    )

    await user.click(canvas.getByText('2. Import Data'))
    await user.click(await canvas.findByRole('button', { name: 'Edit' }))
    const replacementInput = await canvas.findByLabelText('Replace data file')
    await user.upload(replacementInput, replacementFile)

    await expect(canvas.findByRole('heading', { name: 'Remap Changed Columns' })).resolves.toBeTruthy()
    expect(canvas.queryByRole('heading', { name: 'Data columns' })).not.toBeInTheDocument()
    await expect(canvas.findByRole('heading', { name: 'Generated columns' })).resolves.toBeTruthy()
    const generatedSelect = await canvas.findByLabelText('Replacement for Cases')
    expect(Array.from((generatedSelect as HTMLSelectElement).options).map(option => option.value)).toContain('Count')
    await user.selectOptions(generatedSelect, 'Count')
    await expectAdoption(canvasElement, { fileToUrlConverted: undefined, columnRemappingApplied: undefined })
    await user.click(canvas.getByRole('button', { name: 'Apply & replace data' }))
    await expectAdoption(canvasElement, { fileToUrlConverted: undefined, columnRemappingApplied: true })

    await user.click(canvas.getByText('3. Configure'))
    await assertVisualizationRendered(canvasElement)
    await expect(canvas.findAllByText('Count')).resolves.not.toHaveLength(0)
  }
}

export const SelectableModernizationWorkspace: Story = {
  args: {
    config: {
      ...ChartEditorConfig,
      titleStyle: 'legacy',
      yAxis: {
        ...ChartEditorConfig.yAxis,
        titlePlacement: 'side',
        numTicks: 7,
        min: ''
      },
      xAxis: {
        ...ChartEditorConfig.xAxis,
        manual: false,
        numTicks: 3,
        viewportNumTicks: { xs: 2, xxs: 2 }
      }
    }
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const user = userEvent.setup()

    await user.click(
      await canvas.findByRole('button', { name: 'Preview a modernized version of this chart' }, { timeout: 10000 })
    )

    const workspace = await canvas.findByTestId('modern-styles-workspace')
    const preview = workspace.querySelector('.modern-styles-workspace__preview') as HTMLElement
    const controls = workspace.querySelector('.modern-styles-workspace__controls') as HTMLElement
    const workspaceStyles = getComputedStyle(workspace)
    expect(workspaceStyles.display).toBe('grid')
    expect(workspaceStyles.gridTemplateColumns).toContain('350px')
    expect(workspaceStyles.borderTopColor).toBe('rgb(200, 79, 31)')
    expect(getComputedStyle(preview).overflow).toBe('auto')
    expect(getComputedStyle(controls).backgroundColor).toBe('rgb(255, 250, 245)')
    const previewHeading = await canvas.findByRole('heading', { name: 'Previewing chart' })
    const controlsHeading = canvas.getByRole('heading', { name: 'Modernize this chart' })
    const segmentedControl = workspace.querySelector('.modern-styles-workspace__segmented-control') as HTMLElement
    expect(getComputedStyle(previewHeading).color).toBe('rgb(63, 42, 26)')
    expect(getComputedStyle(controlsHeading).color).toBe('rgb(63, 42, 26)')
    expect(getComputedStyle(previewHeading).fontWeight).toBe('700')
    expect(getComputedStyle(controlsHeading).fontWeight).toBe('700')
    expect(
      Math.abs(previewHeading.getBoundingClientRect().top - controlsHeading.getBoundingClientRect().top)
    ).toBeLessThanOrEqual(1)
    expect(
      Math.abs(previewHeading.getBoundingClientRect().top - segmentedControl.getBoundingClientRect().top)
    ).toBeLessThanOrEqual(1)
    expect(canvas.queryByText('1. Choose Visualization Type')).toBeNull()
    expect(workspace.querySelector('.cove-title--small')).toBeTruthy()

    const reviewButton = canvas.getByRole('button', { name: 'Review changes individually' })
    const acceptButton = canvas.getByRole('button', { name: 'Accept all changes' })
    expect(getComputedStyle(reviewButton).fontSize).toBe(getComputedStyle(acceptButton).fontSize)
    expect(getComputedStyle(reviewButton).borderTopStyle).toBe('solid')
    expect(getComputedStyle(reviewButton).borderTopWidth).toBe('1px')
    expect(getComputedStyle(reviewButton).borderTopColor).toBe('rgb(169, 67, 26)')
    expect(getComputedStyle(reviewButton).backgroundColor).toBe('rgb(255, 250, 245)')
    acceptButton.focus()
    await user.tab()
    await user.tab()
    expect(document.activeElement).toBe(reviewButton)
    expect(getComputedStyle(reviewButton).outlineStyle).toBe('dashed')
    expect(getComputedStyle(reviewButton).outlineWidth).toBe('2px')
    await user.click(reviewButton)
    const changeList = canvas.getByLabelText('Modernization changes')
    expect(getComputedStyle(changeList).overflow).toBe('auto')
    const breadcrumbs = changeList.querySelector('.modern-styles-workspace__breadcrumbs') as HTMLElement
    expect(getComputedStyle(breadcrumbs).overflowWrap).toBe('anywhere')
    expect((await canvas.findAllByRole('switch')).length).toBeGreaterThan(1)

    const currentButton = canvas.getByRole('button', { name: 'Current version' })
    workspace.style.height = '240px'
    preview.scrollTop = 100
    const scrollTopBeforeCurrent = preview.scrollTop
    expect(scrollTopBeforeCurrent).toBe(100)
    await user.click(currentButton)
    await waitFor(() => expect(preview.scrollTop).toBe(scrollTopBeforeCurrent))
    await user.unhover(currentButton)
    currentButton.blur()
    expect(currentButton).toHaveAttribute('aria-pressed', 'true')
    await waitFor(() => expect(getComputedStyle(currentButton).backgroundColor).toBe('rgb(106, 58, 20)'))
    expect(canvas.getByRole('heading', { name: 'Previewing chart' })).toBeTruthy()
    expect(workspace.querySelector('.cove-title--small')).toBeNull()

    await user.click(canvas.getByRole('button', { name: 'Modernized version' }))
    await waitFor(() => expect(preview.scrollTop).toBe(scrollTopBeforeCurrent))
    expect(canvas.getByRole('heading', { name: 'Previewing chart' })).toBeTruthy()
    expect(workspace.querySelector('.cove-title--small')).toBeTruthy()

    await user.click(canvas.getByRole('button', { name: 'Deselect All' }))
    await waitFor(() => expect(preview.scrollTop).toBe(scrollTopBeforeCurrent))
    const disabledAcceptButton = canvas.getByRole('button', { name: 'Accept 0 changes' })
    expect(disabledAcceptButton).toBeDisabled()
    await waitFor(() => expect(getComputedStyle(disabledAcceptButton).backgroundColor).toBe('rgb(245, 246, 247)'))
    expect(getComputedStyle(disabledAcceptButton).cursor).toBe('not-allowed')
  }
}
