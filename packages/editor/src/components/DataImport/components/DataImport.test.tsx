import { useReducer } from 'react'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import ConfigContext, { EditorDispatchContext } from '@cdc/core/contexts/EditorContext'
import reducer, { EditorState } from '@cdc/core/contexts/editor.reducer'
import DataImport from './DataImport'

vi.mock('../../PreviewDataTable', () => ({ default: () => null }))
vi.mock('./DataPreviewPanel', () => ({ default: () => null }))
vi.mock('./SampleData', () => ({ default: { Buttons: () => null } }))
vi.mock('../../../assets/icons/link.svg', () => ({ default: () => null }))
vi.mock('../../../assets/icons/file-upload-solid.svg', () => ({ default: () => null }))
vi.mock('@cdc/core/assets/icon-close.svg', () => ({ default: () => null }))
vi.mock('@cdc/core/components/managers/DataDesigner', () => ({ default: () => null }))

const fileConfig = {
  type: 'chart',
  visualizationType: 'Bar',
  dataFileName: 'original.json',
  dataFileSourceType: 'file',
  title: 'Authored title',
  data: [{ category: 'Original', value: 1 }],
  formattedData: [{ category: 'Original', value: 1 }],
  dataDescription: { horizontal: false, series: false, singleRow: false },
  xAxis: { dataKey: 'category' },
  series: [{ dataKey: 'value' }],
  tracking: { modernizationAccepted: true }
}

const Harness = ({ config = fileConfig }: { config?: any }) => {
  const [state, dispatch] = useReducer(reducer, {
    config,
    errors: [],
    currentViewport: 'lg',
    globalActive: 1
  } as unknown as EditorState)
  return (
    <ConfigContext.Provider value={{ ...state, setTempConfig: () => {} }}>
      <EditorDispatchContext.Provider value={dispatch}>
        <DataImport />
        <output data-testid='config'>{JSON.stringify(state.config)}</output>
      </EditorDispatchContext.Provider>
    </ConfigContext.Provider>
  )
}
const saved = () => JSON.parse(screen.getByTestId('config').textContent)
const mockRemote = (
  data: Record<string, unknown>[] | Record<string, unknown> = [{ category: 'Replacement', value: 2 }]
) => {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue({
      ok: true,
      blob: async () => new Blob([JSON.stringify(data)], { type: 'application/json' })
    })
  )
}
const startConversion = () => {
  fireEvent.click(screen.getByRole('button', { name: 'Edit' }))
  fireEvent.click(screen.getByRole('button', { name: 'Replace File with URL' }))
  fireEvent.change(screen.getByLabelText('Load data from external URL'), {
    target: { value: 'https://example.gov/data.json' }
  })
}
const load = () => fireEvent.click(screen.getByRole('button', { name: 'Save & Load' }))

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('Data Import adoption tracking', () => {
  it.each([true, false])('records successful conversion with Always load from URL = %s', async keepURL => {
    mockRemote()
    const { unmount } = render(<Harness />)
    startConversion()
    if (!keepURL) fireEvent.click(screen.getByLabelText(/Always load from URL/))
    expect(saved().tracking.fileToUrlConverted).toBeUndefined()
    load()
    await waitFor(() => expect(saved().tracking.fileToUrlConverted).toBe(true))
    expect(saved().tracking).toEqual({ modernizationAccepted: true, fileToUrlConverted: true })
    expect(saved().title).toBe('Authored title')
    expect(saved().dataFileSourceType).toBe('url')
    expect(saved().dataUrl).toBe(keepURL ? 'https://example.gov/data.json' : undefined)
    const persisted = saved()
    unmount()
    render(<Harness config={persisted} />)
    expect(saved().tracking.fileToUrlConverted).toBe(true)
  })

  it('records a successful Vega file to URL conversion through its JSON data update path', async () => {
    mockRemote({ source: [{ category: 'Vega replacement', value: 4 }] })
    render(
      <Harness
        config={{
          ...fileConfig,
          vegaType: 'Bar',
          vegaConfig: {
            data: [{ name: 'source', values: fileConfig.data }],
            marks: [{ type: 'rect', from: { data: 'source' } }],
            scales: []
          }
        }}
      />
    )
    fireEvent.click(screen.getByText('Update with JSON data'))
    fireEvent.change(screen.getByLabelText('Load data from external URL'), {
      target: { value: 'https://example.gov/data.json' }
    })
    load()
    await waitFor(() => expect(saved().tracking.fileToUrlConverted).toBe(true))
    expect(saved().data[0].category).toBe('Vega replacement')
    expect(saved().tracking.columnRemappingApplied).toBeUndefined()
  })

  it('does not record canceled conversions or failed fetches', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 500 }))
    vi.spyOn(console, 'error').mockImplementation(() => {})
    render(<Harness />)
    startConversion()
    fireEvent.click(screen.getByRole('button', { name: 'Cancel', exact: true }))
    expect(saved()).toEqual(fileConfig)
    expect(fetch).not.toHaveBeenCalled()
    startConversion()
    load()
    await screen.findByText('Error fetching or parsing data file.')
    expect(saved()).toEqual(fileConfig)
  })

  it('does not count initial URL import as conversion', async () => {
    mockRemote()
    render(
      <Harness
        config={{
          ...fileConfig,
          data: [],
          formattedData: [],
          dataDescription: undefined,
          dataFileName: undefined,
          dataFileSourceType: undefined
        }}
      />
    )
    fireEvent.click(screen.getByText('Load from URL'))
    fireEvent.change(screen.getByLabelText('Load data from external URL'), {
      target: { value: 'https://example.gov/data.json' }
    })
    load()
    await waitFor(() => expect(saved().dataFileSourceType).toBe('url'))
    expect(saved().dataDescription).toEqual({ horizontal: false, series: false })
    expect(saved().tracking).toEqual({ modernizationAccepted: true })
  })

  it('does not record a conversion or remap for a same-schema file replacement', async () => {
    render(<Harness />)
    const replacement = new File([JSON.stringify([{ category: 'New file', value: 3 }])], 'replacement.json', {
      type: 'application/json'
    })
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }))
    fireEvent.change(screen.getByLabelText('Replace data file'), { target: { files: [replacement] } })
    await waitFor(() => expect(saved().dataFileName).toBe('replacement.json'))
    expect(saved().tracking).toEqual({ modernizationAccepted: true })
  })

  it('does not record adoption when ambiguous mappings block replacement', async () => {
    mockRemote([{ period: 'Replacement', value: 2 }])
    const config = { ...fileConfig, data: [{ category: 'category', value: 1 }] }
    render(<Harness config={config} />)
    startConversion()
    load()
    await screen.findByText(/appears both as a column name and as a value/)
    expect(screen.queryByRole('button', { name: 'Apply & replace data' })).not.toBeInTheDocument()
    expect(saved()).toEqual(config)
  })

  it('records both markers only after a required mapping is applied', async () => {
    mockRemote([{ period: 'Replacement', value: 2 }])
    render(<Harness />)
    startConversion()
    load()
    await screen.findByRole('heading', { name: 'Remap Changed Columns' })
    expect(screen.getByRole('button', { name: 'Apply & replace data' })).toBeDisabled()
    expect(saved()).toEqual(fileConfig)
    fireEvent.click(screen.getByRole('button', { name: 'Cancel column remapping' }))
    expect(saved()).toEqual(fileConfig)
    load()
    fireEvent.change(await screen.findByLabelText('Replacement for category'), { target: { value: 'period' } })
    fireEvent.click(screen.getByRole('button', { name: 'Apply & replace data' }))
    await waitFor(() => expect(saved().tracking.columnRemappingApplied).toBe(true))
    expect(saved().tracking).toEqual({
      modernizationAccepted: true,
      fileToUrlConverted: true,
      columnRemappingApplied: true
    })
    expect(saved().xAxis.dataKey).toBe('period')
    expect(saved().title).toBe('Authored title')
  })
})
