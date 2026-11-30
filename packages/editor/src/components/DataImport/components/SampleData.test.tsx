import { fireEvent, render, screen } from '@testing-library/react'
import SampleData from './SampleData'
import SampleDataContext from './samples/SampleDataContext'

describe('SampleData', () => {
  afterEach(() => window.history.replaceState({}, '', '/'))

  it('loads the developer-only Describe Data examples from the chart sample-data list', () => {
    window.history.replaceState({}, '', '/?isCoveDeveloper=true')
    const sample = SampleData.data.charts.find(sample => sample.fileName === 'describe-data-multiple-rows.csv')
    const loadData = vi.fn()

    expect(sample).toEqual(
      expect.objectContaining({
        text: 'Describe Data: Multiple Rows Example',
        data: expect.stringContaining('Year,Measure,Value,Rate,Region,Notes')
      })
    )
    expect(sample?.data).toContain('2024,Deaths,2,0.8,North,Final')

    render(
      <SampleDataContext.Provider
        value={{ config: { type: 'chart', visualizationType: 'Bar' }, editingDataset: 0, loadData }}
      >
        <SampleData.Buttons />
      </SampleDataContext.Provider>
    )

    fireEvent.click(screen.getByRole('button', { name: 'Describe Data: Multiple Rows Example' }))
    expect(loadData).toHaveBeenCalledWith(expect.any(Blob), 'describe-data-multiple-rows.csv', 0)
    expect(screen.getByRole('button', { name: 'Describe Data: Horizontal Example' })).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Describe Data: Horizontal Multiple Series Example' })
    ).toBeInTheDocument()
  })

  it('hides Describe Data examples outside developer mode', () => {
    render(
      <SampleDataContext.Provider
        value={{ config: { type: 'chart', visualizationType: 'Bar' }, editingDataset: 0, loadData: vi.fn() }}
      >
        <SampleData.Buttons />
      </SampleDataContext.Provider>
    )

    expect(screen.queryByRole('button', { name: /Describe Data:/ })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Chart Sample Data' })).toBeInTheDocument()
  })

  it.each([
    ['specialized visualization', { type: 'chart', visualizationType: 'Scatter Plot' }],
    ['dashboard', { type: 'dashboard', visualizationType: 'Bar' }],
    ['Vega configuration', { type: 'chart', visualizationType: 'Bar', vegaType: 'vega-lite' }]
  ])('hides developer Describe Data examples for a %s', (_label, config) => {
    window.history.replaceState({}, '', '/?isCoveDeveloper=true')
    render(
      <SampleDataContext.Provider value={{ config, editingDataset: 0, loadData: vi.fn() }}>
        <SampleData.Buttons />
      </SampleDataContext.Provider>
    )

    expect(screen.queryByRole('button', { name: /Describe Data:/ })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Chart Sample Data' })).toBeInTheDocument()
  })

  it('includes annual multi-series Bar Race sample data', () => {
    const sample = SampleData.data.charts.find(sample => sample.fileName === 'valid-bar-race.csv')

    expect(sample).toEqual(
      expect.objectContaining({
        text: 'Bar Race Sample Data',
        data: expect.stringContaining(
          'Year,North Coast,Great Lakes,Northeast,Plains,Southeast,Southwest,Mountain,Territories'
        )
      })
    )
    expect(sample?.data).toContain('2024,77,74,80,71,75,73,82,64')
  })

  it('shows the Bar Race sample in the chart sample-data list', () => {
    render(
      <SampleDataContext.Provider
        value={{ config: { type: 'chart', visualizationType: 'Bar' }, editingDataset: 0, loadData: vi.fn() }}
      >
        <SampleData.Buttons />
      </SampleDataContext.Provider>
    )

    expect(screen.getByRole('button', { name: 'Bar Race Sample Data' })).toBeInTheDocument()
  })

  it('includes a synthetic varicella HeatMap sample dataset', () => {
    const sample = SampleData.data.charts.find(sample => sample.fileName === 'valid-heatmap-varicella-cases.csv')

    expect(sample).toBeDefined()
    expect(sample).toEqual(
      expect.objectContaining({
        text: 'HeatMap Data (Synthetic Varicella Cases)',
        data: expect.stringContaining('Month,HHS Region 1,HHS Region 2')
      })
    )
    expect(sample?.data).toContain('Apr,55,61,78,69,72,64,58,57,66,50')
  })

  it('includes long-format world time playback sample data in the map list', () => {
    const sample = SampleData.data.maps.find(sample => sample.fileName === 'valid-world-time-playback.csv')
    const loadData = vi.fn()

    expect(sample).toEqual(
      expect.objectContaining({
        text: 'World: Time Playback Sample Data',
        data: expect.stringContaining('Country,Year,Rate')
      })
    )
    expect(sample?.data).toContain('France,2023,85')

    render(
      <SampleDataContext.Provider value={{ config: { type: 'map' }, editingDataset: 0, loadData }}>
        <SampleData.Buttons />
      </SampleDataContext.Provider>
    )

    fireEvent.click(screen.getByRole('button', { name: 'World: Time Playback Sample Data' }))
    expect(loadData).toHaveBeenCalledWith(expect.any(Blob), 'valid-world-time-playback.csv', 0)
  })

  it('includes link styles and node colors in the Network sample', () => {
    const sample = SampleData.data.network.find(sample => sample.fileName === 'valid-network-data.csv')

    expect(sample?.data).toContain('source,target,weight,style,nodeColor')
    expect(sample?.data).toContain(',solid')
    expect(sample?.data).toContain(',dashed')
  })

  it('includes hierarchy, link style, and node color columns in the Dendrogram sample', () => {
    const sample = SampleData.data.dendrogram.find(sample => sample.fileName === 'valid-dendrogram-data.csv')

    expect(sample?.data).toContain('node,parent,linkStyle,nodeColor')
    expect(sample?.data).toContain('Public Health System,,solid,#005eaa')
    expect(sample?.data).toContain(',dashed,')
  })
})
