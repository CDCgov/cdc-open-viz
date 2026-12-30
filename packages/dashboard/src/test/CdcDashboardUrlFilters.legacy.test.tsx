import React from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import CdcDashboardComponent from '../CdcDashboardComponent'
import { getDataURL, getNewFileName } from '../helpers/reloadURLHelpers'
import { getFilterValues, getParentParams, setActiveNestedDropdown } from '../helpers/apiFilterHelpers'
import { FILTER_STYLE } from '../types/FilterStyles'
import type { InitialState } from '../types/InitialState'

class ResizeObserverMock {
  observe() {}
  unobserve() {}
  disconnect() {}
}

vi.mock('@cdc/chart/src/CdcChartComponent', () => ({
  default: () => <div data-testid='mock-chart' />
}))

vi.mock('@cdc/data-bite/src/CdcDataBite', () => ({
  default: ({ config, rawData }) => (
    <div data-testid={`data-bite-${config.uid}`}>
      {JSON.stringify({
        data: config.data,
        rawData
      })}
    </div>
  )
}))

vi.mock('@cdc/markup-include/src/CdcMarkupInclude', () => ({
  default: ({ config, datasets }) => {
    const dataKey = config.dataKey
    const dataset = dataKey ? datasets?.[dataKey] : undefined
    return (
      <>
        <span data-testid='datasets-probe'>{JSON.stringify(datasets)}</span>
        <div data-testid={`dataset-${dataKey || config.uid || 'markup'}`}>
          {JSON.stringify({
            data: dataset?.data,
            runtimeDataUrl: dataset?.runtimeDataUrl
          })}
        </div>
      </>
    )
  }
}))

vi.mock('@cdc/core/components/Alert', () => ({
  default: ({ message }) => <div role='alert'>{message}</div>
}))

vi.mock('@cdc/core/assets/icon-magnifying-glass.svg', () => ({
  default: props => <svg data-testid='mock-magnifying-glass' {...props} />
}))

const requestedUrls: string[] = []

const routeData = {
  '/viz.json': [{ dataset: 'viz' }],
  '/row.json': [{ dataset: 'row' }],
  '/footnote.json': [{ dataset: 'footnote' }],
  '/condition.json': [{ dataset: 'condition' }],
  '/files/Weekly_New_York_City_Report.json': [{ dataset: 'filename' }],
  '/files/Weekly_New_York_City_Report_Data_Bite.json': [{ dataset: 'filename-bite' }],
  '/files/static.json': [{ dataset: 'filename-untargeted' }],
  '/files/state-CA.json': [
    { dataset: 'dynamic-ca', state_code: 'CA', dynamicValue: 1 },
    { dataset: 'dynamic-ca', state_code: 'NY', dynamicValue: 99 }
  ],
  '/files/state-NY.json': [
    { dataset: 'dynamic-ny', state_code: 'CA', dynamicValue: 99 },
    { dataset: 'dynamic-ny', state_code: 'NY', dynamicValue: 2 }
  ],
  '/api/regions.json': [
    { region_name: 'Northeast', region_id: 'NE' },
    { region_name: 'Southwest', region_id: 'SW' }
  ],
  '/api/autoload-regions.json': [
    { region_name: 'Default Northeast', region_id: 'NE-default' },
    { region_name: 'Default Southwest', region_id: 'SW-default' }
  ],
  '/api-data.json': [{ dataset: 'api' }],
  '/deep-link.json': [{ dataset: 'deep-link' }],
  '/autoload-data.json': [{ dataset: 'autoload' }],
  '/files/NE.json': [{ dataset: 'file-name-api-backed-initial' }],
  '/files/SW.json': [{ dataset: 'file-name-api-backed' }],
  '/api/diseases.json': [
    { disease_name: 'Asthma', disease_id: 'asthma' },
    { disease_name: 'Cancer', disease_id: 'cancer' }
  ],
  '/condition-metadata-hidden-weekly.json': [{ disease_id: 'asthma', module_weekly: 'false' }],
  '/condition-metadata-visible-weekly.json': [{ disease_id: 'asthma', module_weekly: 'true' }],
  '/metadata.json': [{ dataset: 'metadata' }],
  '/files/disease-asthma.json': [{ disease_id: 'asthma', metric: 10 }]
}

const jsonResponse = data => ({
  ok: true,
  json: async () => data
})

const readDatasetProbe = (testId: string) => JSON.parse(screen.getByTestId(testId).textContent || '{}')

const readDataBiteProbe = (testId: string) => JSON.parse(screen.getByTestId(testId).textContent || '{}')

const readDatasetsProbe = () => JSON.parse(screen.getAllByTestId('datasets-probe')[0].textContent || '{}')

const decodedRequestedUrls = () => requestedUrls.map(url => decodeURIComponent(url))

const createMinimalUrlFilterState = ({
  sharedFilters,
  filterBehavior = 'Apply Button',
  autoLoad = false,
  filtersApplied = filterBehavior !== 'Apply Button',
  dataUrl = 'https://data.test/api-data.json',
  sharedFilterIndexes = sharedFilters.map((_filter, index) => index)
}: {
  sharedFilters: any[]
  filterBehavior?: 'Apply Button' | 'Filter Change'
  autoLoad?: boolean
  filtersApplied?: boolean
  dataUrl?: string
  sharedFilterIndexes?: number[]
}): InitialState =>
  ({
    config: {
      type: 'dashboard',
      dashboard: {
        title: 'Legacy API URL filter dashboard',
        titleStyle: 'small',
        theme: 'theme-blue',
        sharedFilters
      },
      visualizations: {
        filters: {
          uid: 'filters',
          type: 'dashboardFilters',
          visualizationType: 'dashboardFilters',
          filterBehavior,
          autoLoad,
          sharedFilterIndexes
        },
        apiViz: {
          uid: 'apiViz',
          type: 'markup-include',
          dataKey: 'apiData',
          contentEditor: { inlineHTML: '<p>API</p>', useInlineHTML: true }
        }
      },
      rows: [
        { columns: [{ width: 12, widgets: [{ widget: 'filters' }] }], expandCollapseAllButtons: false },
        { columns: [{ width: 12, widgets: [{ widget: 'apiViz' }] }], expandCollapseAllButtons: false }
      ],
      datasets: {
        apiData: { dataUrl }
      },
      table: {}
    },
    data: {},
    loading: false,
    filteredData: {},
    preview: false,
    tabSelected: 'Dashboard Preview',
    filtersApplied
  } as InitialState)

const createApiFilter = (overrides = {}) => ({
  key: 'API Region',
  type: 'urlfilter',
  filterBy: 'Query String',
  filterStyle: 'dropdown',
  showDropdown: true,
  values: [],
  active: '',
  resetLabel: '- Select Region -',
  apiFilter: {
    apiEndpoint: 'https://api.test/api/regions.json',
    textSelector: 'region_name',
    valueSelector: 'region_id'
  },
  usedBy: ['apiViz'],
  ...overrides
})

const createHiddenModuleFetchFailureState = (
  metadataPath: string,
  datasetOrder: 'metadata-first' | 'weekly-first' = 'metadata-first'
): InitialState => {
  const datasets =
    datasetOrder === 'weekly-first'
      ? {
          weeklyData: { dataUrl: 'https://data.test/files/current-weekly.json' },
          metadataData: { dataUrl: `https://data.test/${metadataPath}` }
        }
      : {
          metadataData: { dataUrl: `https://data.test/${metadataPath}` },
          weeklyData: { dataUrl: 'https://data.test/files/current-weekly.json' }
        }

  return {
    config: {
      type: 'dashboard',
      dashboard: {
        title: 'Hidden module fetch failure dashboard',
        titleStyle: 'small',
        theme: 'theme-blue',
        sharedFilters: [
          {
            key: 'Disease',
            type: 'urlfilter',
            filterBy: 'File Name',
            filterStyle: 'dropdown',
            showDropdown: true,
            values: [],
            active: 'asthma',
            columnName: 'disease_id',
            fileNameTargets: [{ datasetKey: 'weeklyData', fileName: 'disease-${value}-weekly' }],
            apiFilter: {
              apiEndpoint: 'https://api.test/api/diseases.json',
              textSelector: 'disease_name',
              valueSelector: 'disease_id'
            },
            usedBy: []
          }
        ]
      },
      visualizations: {
        filters: {
          uid: 'filters',
          type: 'dashboardFilters',
          visualizationType: 'dashboardFilters',
          filterBehavior: 'Filter Change',
          sharedFilterIndexes: [0]
        },
        metadataViz: {
          uid: 'metadataViz',
          type: 'markup-include',
          dataKey: 'metadataData',
          contentEditor: { inlineHTML: '<p>Metadata</p>', useInlineHTML: true }
        },
        weeklyViz: {
          uid: 'weeklyViz',
          type: 'markup-include',
          dataKey: 'weeklyData',
          contentEditor: { inlineHTML: '<p>Weekly</p>', useInlineHTML: true }
        }
      },
      rows: [
        { columns: [{ width: 12, widgets: [{ widget: 'filters' }] }], expandCollapseAllButtons: false },
        { columns: [{ width: 12, widgets: [{ widget: 'metadataViz' }] }], expandCollapseAllButtons: false },
        {
          columns: [{ width: 12, widgets: [{ widget: 'weeklyViz' }] }],
          dashboardCondition: {
            id: 'weekly-condition',
            datasetKey: 'metadataData',
            operator: 'columnHasAnyValue',
            columnName: 'module_weekly',
            values: ['true']
          },
          expandCollapseAllButtons: false
        }
      ],
      datasets,
      table: {}
    },
    data: {},
    loading: false,
    filteredData: {},
    preview: false,
    tabSelected: 'Dashboard Preview',
    filtersApplied: true
  } as InitialState
}

const staticStateBiteData = [
  { state_code: 'CA', label: 'California static bite', value: 100 },
  { state_code: 'NY', label: 'New York static bite', value: 200 }
]

const createHybridFileNameUrlFilterState = (): InitialState =>
  ({
    config: {
      type: 'dashboard',
      dashboard: {
        title: 'Hybrid File Name URL filter dashboard',
        titleStyle: 'small',
        theme: 'theme-blue',
        sharedFilters: [
          {
            key: 'State File',
            type: 'urlfilter',
            filterBy: 'File Name',
            filterStyle: 'dropdown',
            showDropdown: true,
            values: ['CA', 'NY'],
            active: 'CA',
            fileNameTargets: [{ datasetKey: 'dynamicStateData', fileName: 'state-${value}' }],
            apiFilter: { valueSelector: 'state_code' },
            usedBy: ['dynamicStateViz', 'dynamicStateBite', 'staticStateBite']
          }
        ]
      },
      visualizations: {
        filters: {
          uid: 'filters',
          type: 'dashboardFilters',
          visualizationType: 'dashboardFilters',
          filterBehavior: 'Filter Change',
          sharedFilterIndexes: [0]
        },
        dynamicStateViz: {
          uid: 'dynamicStateViz',
          type: 'markup-include',
          dataKey: 'dynamicStateData',
          contentEditor: { inlineHTML: '<p>Dynamic state data</p>', useInlineHTML: true }
        },
        dynamicStateBite: {
          uid: 'dynamicStateBite',
          type: 'data-bite',
          visualizationType: 'data-bite',
          dataKey: 'dynamicStateData'
        },
        staticStateBite: {
          uid: 'staticStateBite',
          type: 'data-bite',
          visualizationType: 'data-bite',
          dataKey: 'staticStateData'
        }
      },
      rows: [
        { columns: [{ width: 12, widgets: [{ widget: 'filters' }] }], expandCollapseAllButtons: false },
        { columns: [{ width: 12, widgets: [{ widget: 'dynamicStateViz' }] }], expandCollapseAllButtons: false },
        { columns: [{ width: 12, widgets: [{ widget: 'dynamicStateBite' }] }], expandCollapseAllButtons: false },
        { columns: [{ width: 12, widgets: [{ widget: 'staticStateBite' }] }], expandCollapseAllButtons: false }
      ],
      datasets: {
        dynamicStateData: { dataUrl: 'https://data.test/files/state-current.json' },
        staticStateData: { data: staticStateBiteData }
      },
      table: {}
    },
    data: {},
    loading: false,
    filteredData: {},
    preview: false,
    tabSelected: 'Dashboard Preview',
    filtersApplied: true
  } as InitialState)

const createLegacyUrlFilterState = (): InitialState =>
  ({
    config: {
      type: 'dashboard',
      dashboard: {
        title: 'Legacy URL filter dashboard',
        titleStyle: 'small',
        theme: 'theme-blue',
        sharedFilters: [
          {
            key: 'Region',
            type: 'urlfilter',
            filterBy: 'Query String',
            filterStyle: 'dropdown',
            showDropdown: true,
            values: ['North East', 'South West'],
            active: 'South West',
            setByQueryParameter: 'region',
            resetLabel: '- Select Region -'
          },
          {
            key: 'Global Scope',
            type: 'urlfilter',
            filterBy: 'Query String',
            filterStyle: 'dropdown',
            showDropdown: true,
            values: ['Everywhere'],
            active: 'Everywhere',
            queryParameter: 'globalScope',
            usedBy: []
          },
          {
            key: 'Year',
            type: 'urlfilter',
            filterBy: 'Query String',
            filterStyle: 'dropdown',
            showDropdown: true,
            values: ['2023', '2024'],
            active: '2024',
            queryParameter: 'year',
            usedBy: ['chartA']
          },
          {
            key: 'Audience',
            type: 'urlfilter',
            filterBy: 'Query String',
            filterStyle: 'dropdown',
            showDropdown: true,
            values: ['Adults'],
            active: 'Adults',
            queryParameter: 'audience',
            usedBy: [1, 3]
          },
          {
            key: 'Footnote Type',
            type: 'urlfilter',
            filterBy: 'Query String',
            filterStyle: 'dropdown',
            showDropdown: true,
            values: ['detail'],
            active: 'detail',
            queryParameter: 'footnoteType',
            usedBy: ['chartA']
          },
          {
            key: 'File Location',
            type: 'urlfilter',
            filterBy: 'File Name',
            filterStyle: 'dropdown',
            showDropdown: true,
            values: ['new york city'],
            active: 'new york city',
            fileNameTargets: [
              { datasetKey: 'filenameData', fileName: 'weekly ${value} report' },
              { datasetKey: 'filenameBiteData', fileName: 'weekly ${value} report data bite' }
            ],
            forceFileNameCapitalization: true,
            whitespaceReplacement: 'Replace With Underscore',
            usedBy: ['filenameViz']
          }
        ]
      },
      visualizations: {
        filters: {
          uid: 'filters',
          type: 'dashboardFilters',
          visualizationType: 'dashboardFilters',
          filterBehavior: 'Apply Button',
          sharedFilterIndexes: [0, 1, 2, 3, 4, 5]
        },
        chartA: {
          uid: 'chartA',
          type: 'markup-include',
          dataKey: 'vizData',
          contentEditor: { inlineHTML: '<p>Viz</p>', useInlineHTML: true },
          footnotes: { dataKey: 'footnoteData' }
        },
        filenameViz: {
          uid: 'filenameViz',
          type: 'markup-include',
          dataKey: 'filenameData',
          contentEditor: { inlineHTML: '<p>Filename</p>', useInlineHTML: true }
        },
        filenameBiteViz: {
          uid: 'filenameBiteViz',
          type: 'markup-include',
          dataKey: 'filenameBiteData',
          contentEditor: { inlineHTML: '<p>Filename Bite</p>', useInlineHTML: true }
        },
        filenameUntargetedViz: {
          uid: 'filenameUntargetedViz',
          type: 'markup-include',
          dataKey: 'filenameUntargetedData',
          contentEditor: { inlineHTML: '<p>Filename Untargeted</p>', useInlineHTML: true }
        }
      },
      rows: [
        { columns: [{ width: 12, widgets: [{ widget: 'filters' }] }], expandCollapseAllButtons: false },
        {
          dataKey: 'rowData',
          columns: [{ width: 12, widgets: [{ widget: 'chartA' }] }],
          expandCollapseAllButtons: false
        },
        { columns: [{ width: 12, widgets: [{ widget: 'filenameViz' }] }], expandCollapseAllButtons: false },
        {
          columns: [{ width: 12, widgets: [{ widget: 'chartA' }] }],
          dashboardCondition: {
            id: 'condition-1',
            datasetKey: 'conditionData',
            operator: 'hasData'
          },
          expandCollapseAllButtons: false
        },
        { columns: [{ width: 12, widgets: [{ widget: 'filenameBiteViz' }] }], expandCollapseAllButtons: false },
        { columns: [{ width: 12, widgets: [{ widget: 'filenameUntargetedViz' }] }], expandCollapseAllButtons: false }
      ],
      datasets: {
        vizData: { dataUrl: 'https://data.test/viz.json?$limit=5000&stale="old"' },
        rowData: { dataUrl: 'https://data.test/row.json' },
        footnoteData: { dataUrl: 'https://data.test/footnote.json' },
        conditionData: { dataUrl: 'https://data.test/condition.json' },
        filenameData: { dataUrl: 'https://data.test/files/current.json' },
        filenameBiteData: { dataUrl: 'https://data.test/files/current-data-bite.json' },
        filenameUntargetedData: { dataUrl: 'https://data.test/files/static.json' }
      },
      table: {}
    },
    data: {},
    loading: false,
    filteredData: {},
    preview: false,
    tabSelected: 'Dashboard Preview',
    filtersApplied: false
  } as InitialState)

describe('CdcDashboard legacy URL filter behavior', () => {
  beforeEach(() => {
    requestedUrls.length = 0
    window.history.pushState({}, '', '/dashboard')
    vi.stubGlobal('ResizeObserver', ResizeObserverMock)
    vi.stubGlobal(
      'fetch',
      vi.fn(async input => {
        const href = String(input)
        requestedUrls.push(href)
        const path = new URL(href).pathname
        if (!routeData[path]) {
          return { ok: false, json: async () => ({ error: `No route for ${path}` }) }
        }
        return jsonResponse(routeData[path])
      })
    )
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it.each(['Harmful, Chronic', 'Harmful, Acute', 'Summary', 'Other'])(
    'isolates the shared API dataset when switching from %s to the age-filtered tab and back',
    async category => {
      const allAgesRow = { age: 'All Ages', cause_type: 'All-ages total', overall: 100 }
      const under21Row = { age: 'Under 21', cause_type: 'Under-21 total', overall: 10 }
      const categories = ['Summary', 'Other', 'Harmful, Chronic', 'Harmful, Acute']
      vi.stubGlobal(
        'fetch',
        vi.fn(async input => {
          const url = new URL(String(input))
          requestedUrls.push(String(input))
          if (url.pathname === '/api/categories.json') {
            return jsonResponse(categories.map(data_category => ({ data_category })))
          }
          const selectedCategory = url.searchParams.get('data_category')?.replaceAll('"', '')
          return jsonResponse(selectedCategory?.startsWith('Harmful') ? [allAgesRow] : [allAgesRow, under21Row])
        })
      )
      const state = createMinimalUrlFilterState({
        dataUrl: 'https://data.test/api-data.json?$datakey=ardi_aad',
        filtersApplied: true,
        sharedFilters: [
          createApiFilter({
            key: 'Category',
            filterBy: undefined,
            active: 'Summary',
            apiFilter: {
              apiEndpoint: 'https://api.test/api/categories.json',
              valueSelector: 'data_category',
              textSelector: 'data_category'
            }
          })
        ]
      })
      const ageTab = {
        label: 'API Dashboard 2',
        dashboard: {
          ...state.config.dashboard,
          sharedFilters: [
            {
              key: 'Age',
              type: 'datafilter',
              columnName: 'age',
              showDropdown: true,
              values: ['All Ages', 'Under 21'],
              defaultValue: 'All Ages',
              active: 'All Ages',
              usedBy: ['ageTable']
            }
          ]
        },
        visualizations: {
          filters: { ...state.config.visualizations.filters, filterBehavior: 'Filter Change' },
          ageTable: {
            uid: 'ageTable',
            type: 'table',
            visualizationType: 'table',
            dataKey: 'apiData',
            filters: [],
            columns: {},
            dataFormat: {},
            table: { label: 'Age data', show: true, expanded: true, collapsible: false, showVertical: true }
          }
        },
        rows: [
          { columns: [{ width: 12, widgets: [{ widget: 'filters' }] }] },
          { columns: [{ width: 12, widgets: [{ widget: 'ageTable' }] }] }
        ]
      }
      state.config.activeDashboard = 0
      state.config.multiDashboards = [
        {
          label: 'API Dashboard',
          dashboard: state.config.dashboard,
          visualizations: state.config.visualizations,
          rows: state.config.rows
        },
        ageTab
      ] as any

      render(<CdcDashboardComponent initialState={state} interactionLabel='api-tab-isolation' isEditor={false} />)
      await screen.findByTestId('dataset-apiData')
      await waitFor(() => expect(screen.getByLabelText('Category').querySelectorAll('option')).toHaveLength(4))
      fireEvent.change(screen.getByLabelText('Category'), { target: { value: category } })
      fireEvent.click(screen.getByRole('button', { name: 'GO!' }))
      await waitFor(() =>
        expect(new URL(readDatasetProbe('dataset-apiData').runtimeDataUrl).searchParams.get('data_category')).toBe(
          '"' + category + '"'
        )
      )

      fireEvent.click(screen.getByRole('tab', { name: 'API Dashboard 2' }))
      await waitFor(() => {
        const lastRequest = new URL(requestedUrls.at(-1)!)
        expect(lastRequest.searchParams.get('$datakey')).toBe('ardi_aad')
        expect(lastRequest.searchParams.has('data_category')).toBe(false)
      })
      fireEvent.change(screen.getByLabelText('Age'), { target: { value: 'Under 21' } })
      expect(await screen.findByText('Under-21 total')).toBeInTheDocument()
      expect(screen.queryByText('All-ages total')).not.toBeInTheDocument()

      fireEvent.click(screen.getByRole('tab', { name: 'API Dashboard' }))
      await waitFor(() => {
        const probe = readDatasetProbe('dataset-apiData')
        expect(new URL(probe.runtimeDataUrl).searchParams.get('data_category')).toBe('"' + category + '"')
        expect(probe.data).toEqual(category.startsWith('Harmful') ? [allAgesRow] : [allAgesRow, under21Row])
      })
    }
  )

  it('suppresses fetch error alerts for failed datasets used only by hidden dashboard-condition modules', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})

    render(
      <CdcDashboardComponent
        initialState={createHiddenModuleFetchFailureState('condition-metadata-hidden-weekly.json')}
        interactionLabel='hidden-module-fetch-error-test'
        isEditor={false}
      />
    )

    await waitFor(() =>
      expect(decodedRequestedUrls()).toEqual([
        'https://api.test/api/diseases.json',
        'https://data.test/condition-metadata-hidden-weekly.json',
        'https://data.test/files/disease-asthma-weekly.json'
      ])
    )

    expect(screen.queryByText('There was a problem returning data. Please try again.')).not.toBeInTheDocument()
    expect(screen.queryByTestId('dataset-weeklyData')).not.toBeInTheDocument()
  })

  it('suppresses fetch error alerts after later condition data resolves a failed dataset as hidden', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})

    render(
      <CdcDashboardComponent
        initialState={createHiddenModuleFetchFailureState('condition-metadata-hidden-weekly.json', 'weekly-first')}
        interactionLabel='hidden-module-fetch-error-order-test'
        isEditor={false}
      />
    )

    await waitFor(() =>
      expect(decodedRequestedUrls()).toEqual([
        'https://api.test/api/diseases.json',
        'https://data.test/files/disease-asthma-weekly.json',
        'https://data.test/condition-metadata-hidden-weekly.json'
      ])
    )

    expect(screen.queryByText('There was a problem returning data. Please try again.')).not.toBeInTheDocument()
    expect(screen.queryByTestId('dataset-weeklyData')).not.toBeInTheDocument()
  })

  it('keeps fetch error alerts for failed datasets used by visible modules', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})

    render(
      <CdcDashboardComponent
        initialState={createHiddenModuleFetchFailureState('condition-metadata-visible-weekly.json')}
        interactionLabel='visible-module-fetch-error-test'
        isEditor={false}
      />
    )

    await waitFor(() =>
      expect(decodedRequestedUrls()).toEqual([
        'https://api.test/api/diseases.json',
        'https://data.test/condition-metadata-visible-weekly.json',
        'https://data.test/files/disease-asthma-weekly.json'
      ])
    )

    await screen.findByText('There was a problem returning data. Please try again.')
  })

  it.each(['hasNoData', 'columnHasNoneOfValues'] as const)(
    'keeps %s unresolved after a failed fetch until the condition dataset loads',
    async operator => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      const metadataPath = 'condition-metadata-failure.json'
      const state = createHiddenModuleFetchFailureState(metadataPath)
      state.config.rows[2].dashboardCondition.operator = operator
      state.config.datasets.weeklyData.dataUrl = undefined
      state.config.datasets.weeklyData.data = [{ category: 'A' }, { category: 'B' }]
      state.config.dashboard.sharedFilters.push({
        key: 'Category',
        type: 'datafilter',
        filterStyle: 'dropdown',
        columnName: 'category',
        showDropdown: true,
        values: ['A', 'B'],
        active: 'A',
        usedBy: ['weeklyViz']
      })
      Object.assign(state.config.visualizations.filters, { sharedFilterIndexes: [0, 1] })

      let metadataAvailable = false
      const fetchRoute = vi.mocked(fetch).getMockImplementation()!
      vi.mocked(fetch).mockImplementation(async (input, init) => {
        if (metadataAvailable && new URL(String(input)).pathname === `/${metadataPath}`) {
          return jsonResponse([]) as Response
        }
        return fetchRoute(input, init)
      })

      render(<CdcDashboardComponent initialState={state} interactionLabel='failed-condition-data' isEditor={false} />)

      await screen.findByText('There was a problem returning data. Please try again.')
      expect(screen.getByTestId('dataset-metadataData')).toBeInTheDocument()
      expect(screen.queryByTestId('dataset-weeklyData')).not.toBeInTheDocument()

      fireEvent.change(screen.getByLabelText('Category'), { target: { value: 'B' } })
      expect(screen.getByLabelText('Category')).toHaveValue('B')
      expect(screen.queryByTestId('dataset-weeklyData')).not.toBeInTheDocument()

      metadataAvailable = true
      fireEvent.change(screen.getByLabelText('Disease'), { target: { value: 'cancer' } })
      expect(await screen.findByTestId('dataset-weeklyData')).toBeInTheDocument()
    }
  )

  it('reloads scoped legacy Query String and File Name URL-filter datasets with current URL semantics', async () => {
    render(
      <CdcDashboardComponent
        initialState={createLegacyUrlFilterState()}
        interactionLabel='legacy-url-filter-test'
        isEditor={false}
      />
    )

    await waitFor(() => expect(requestedUrls).toHaveLength(7))
    requestedUrls.length = 0

    fireEvent.change(screen.getByLabelText('Region'), { target: { value: 'North East' } })
    fireEvent.click(screen.getByRole('button', { name: 'GO!' }))

    await waitFor(() => expect(requestedUrls).toHaveLength(7))

    expect(decodedRequestedUrls()).toEqual([
      'https://data.test/viz.json?$limit=5000&stale="old"&region="North East"&globalScope="Everywhere"&year=2024&footnoteType="detail"',
      'https://data.test/row.json?region="North East"&globalScope="Everywhere"&audience="Adults"',
      'https://data.test/footnote.json?region="North East"&globalScope="Everywhere"&year=2024&footnoteType="detail"',
      'https://data.test/condition.json?region="North East"&globalScope="Everywhere"&audience="Adults"',
      'https://data.test/files/Weekly_New_York_City_Report.json?region="North East"&globalScope="Everywhere"',
      'https://data.test/files/Weekly_New_York_City_Report_Data_Bite.json?region="North East"&globalScope="Everywhere"',
      'https://data.test/files/static.json?region="North East"&globalScope="Everywhere"'
    ])

    await screen.findByTestId('dataset-vizData')

    expect(readDatasetProbe('dataset-vizData')).toEqual({
      data: routeData['/viz.json'],
      runtimeDataUrl:
        'https://data.test/viz.json?$limit=5000&stale="old"&region="North East"&globalScope="Everywhere"&year=2024&footnoteType="detail"'
    })
    expect(readDatasetProbe('dataset-filenameData')).toEqual({
      data: routeData['/files/Weekly_New_York_City_Report.json'],
      runtimeDataUrl:
        'https://data.test/files/Weekly_New_York_City_Report.json?region="North East"&globalScope="Everywhere"'
    })
    expect(readDatasetProbe('dataset-filenameBiteData')).toEqual({
      data: routeData['/files/Weekly_New_York_City_Report_Data_Bite.json'],
      runtimeDataUrl:
        'https://data.test/files/Weekly_New_York_City_Report_Data_Bite.json?region="North East"&globalScope="Everywhere"'
    })
    expect(readDatasetProbe('dataset-filenameUntargetedData')).toEqual({
      data: routeData['/files/static.json'],
      runtimeDataUrl: 'https://data.test/files/static.json?region="North East"&globalScope="Everywhere"'
    })

    const datasets = readDatasetsProbe()
    expect(datasets.rowData).toEqual({
      dataUrl: 'https://data.test/row.json',
      data: routeData['/row.json'],
      runtimeDataUrl: 'https://data.test/row.json?region="North East"&globalScope="Everywhere"&audience="Adults"',
      dataMetadata: {}
    })
    expect(datasets.footnoteData).toEqual({
      dataUrl: 'https://data.test/footnote.json',
      data: routeData['/footnote.json'],
      runtimeDataUrl:
        'https://data.test/footnote.json?region="North East"&globalScope="Everywhere"&year=2024&footnoteType="detail"',
      dataMetadata: {}
    })
    expect(datasets.conditionData).toEqual({
      dataUrl: 'https://data.test/condition.json',
      data: routeData['/condition.json'],
      runtimeDataUrl: 'https://data.test/condition.json?region="North East"&globalScope="Everywhere"&audience="Adults"',
      dataMetadata: {}
    })
  })

  it('loads API-backed URL-filter options, waits for Apply Button, and reloads with apiFilter.valueSelector', async () => {
    render(
      <CdcDashboardComponent
        initialState={createMinimalUrlFilterState({
          dataUrl: 'https://data.test/api-data.json?existing=1',
          sharedFilterIndexes: [0],
          sharedFilters: [
            createApiFilter(),
            createApiFilter({
              key: 'Reset API Region',
              showDropdown: false,
              active: '- All Regions -',
              resetLabel: '- All Regions -',
              apiFilter: { valueSelector: 'reset_region_id' },
              usedBy: ['apiViz']
            })
          ]
        })}
        interactionLabel='legacy-api-url-filter-test'
        isEditor={false}
      />
    )

    await waitFor(() => expect(decodedRequestedUrls()).toEqual(['https://api.test/api/regions.json']))

    fireEvent.change(screen.getByLabelText('API Region'), { target: { value: 'NE' } })

    expect(decodedRequestedUrls()).toEqual(['https://api.test/api/regions.json'])

    fireEvent.click(screen.getByRole('button', { name: 'GO!' }))

    await waitFor(() =>
      expect(decodedRequestedUrls()).toEqual([
        'https://api.test/api/regions.json',
        'https://data.test/api-data.json?existing=1&region_id="NE"'
      ])
    )

    expect(readDatasetProbe('dataset-apiData')).toEqual({
      data: routeData['/api-data.json'],
      runtimeDataUrl: 'https://data.test/api-data.json?existing=1&region_id="NE"'
    })
  })

  it.each([
    ['omitted', undefined],
    ['blank', '']
  ])('treats %s filterBy as Query String for apiFilter.valueSelector URL params', async (_label, filterBy) => {
    const apiFilter: any = createApiFilter({ filterBy })
    if (filterBy === undefined) delete apiFilter.filterBy

    render(
      <CdcDashboardComponent
        initialState={createMinimalUrlFilterState({
          dataUrl: 'https://data.test/api-data.json?existing=1',
          sharedFilterIndexes: [0],
          sharedFilters: [apiFilter]
        })}
        interactionLabel='legacy-implicit-query-url-filter-test'
        isEditor={false}
      />
    )

    await waitFor(() => expect(decodedRequestedUrls()).toEqual(['https://api.test/api/regions.json']))

    fireEvent.change(screen.getByLabelText('API Region'), { target: { value: 'NE' } })
    fireEvent.click(screen.getByRole('button', { name: 'GO!' }))

    await waitFor(() =>
      expect(decodedRequestedUrls()).toEqual([
        'https://api.test/api/regions.json',
        'https://data.test/api-data.json?existing=1&region_id="NE"'
      ])
    )
  })

  it('does not add apiFilter query params for File Name URL filters', async () => {
    render(
      <CdcDashboardComponent
        initialState={createMinimalUrlFilterState({
          filterBehavior: 'Filter Change',
          dataUrl: 'https://data.test/files/current.json',
          sharedFilterIndexes: [0],
          sharedFilters: [
            {
              key: 'State File',
              type: 'urlfilter',
              filterBy: 'File Name',
              filterStyle: 'dropdown',
              showDropdown: true,
              values: [],
              active: 'NE',
              fileNameTargets: [{ datasetKey: 'apiData', fileName: '${value}' }],
              apiFilter: {
                apiEndpoint: 'https://api.test/api/regions.json',
                textSelector: 'region_name',
                valueSelector: 'region_id'
              },
              usedBy: ['apiViz']
            }
          ]
        })}
        interactionLabel='file-name-api-url-filter-test'
        isEditor={false}
      />
    )

    await waitFor(() =>
      expect(decodedRequestedUrls()).toEqual(['https://api.test/api/regions.json', 'https://data.test/files/NE.json'])
    )
    requestedUrls.length = 0

    fireEvent.change(screen.getByLabelText('State File'), { target: { value: 'SW' } })

    await waitFor(() => expect(decodedRequestedUrls()).toEqual(['https://data.test/files/SW.json']))

    expect(readDatasetProbe('dataset-apiData')).toEqual({
      data: routeData['/files/SW.json'],
      runtimeDataUrl: 'https://data.test/files/SW.json'
    })
  })

  it('uses freshly loaded API option file-name values for row-field File Name filters on initial load', async () => {
    render(
      <CdcDashboardComponent
        initialState={createMinimalUrlFilterState({
          filterBehavior: 'Filter Change',
          dataUrl: 'https://data.test/files/current.json',
          sharedFilterIndexes: [0],
          sharedFilters: [
            {
              key: 'State File',
              type: 'urlfilter',
              filterBy: 'File Name',
              filterStyle: 'dropdown',
              showDropdown: true,
              values: [],
              active: '',
              fileNameTargets: [{ datasetKey: 'apiData', fileName: '${value}' }],
              apiFilter: {
                apiEndpoint: 'https://api.test/api/regions.json',
                textSelector: 'region_name',
                valueSelector: 'region_id',
                filterSelector: 'region_name'
              },
              usedBy: ['apiViz']
            }
          ]
        })}
        interactionLabel='row-field-file-name-initial-load-test'
        isEditor={false}
      />
    )

    await waitFor(() =>
      expect(decodedRequestedUrls()).toEqual(['https://api.test/api/regions.json', 'https://data.test/files/NE.json'])
    )

    expect(screen.getByLabelText('State File')).toHaveValue('Northeast')
    expect(readDatasetProbe('dataset-apiData')).toEqual({
      data: routeData['/files/NE.json'],
      runtimeDataUrl: 'https://data.test/files/NE.json'
    })
  })

  it('does not add setByQueryParameter values as query params for File Name URL filters', async () => {
    window.history.pushState({}, '', '/dashboard?region=SW')

    render(
      <CdcDashboardComponent
        initialState={createMinimalUrlFilterState({
          filterBehavior: 'Filter Change',
          dataUrl: 'https://data.test/files/current.json',
          sharedFilterIndexes: [0],
          sharedFilters: [
            {
              key: 'State File',
              type: 'urlfilter',
              filterBy: 'File Name',
              filterStyle: 'dropdown',
              showDropdown: true,
              values: [],
              active: '',
              setByQueryParameter: 'region',
              fileNameTargets: [{ datasetKey: 'apiData', fileName: '${value}' }],
              apiFilter: {
                apiEndpoint: 'https://api.test/api/regions.json',
                textSelector: 'region_name',
                valueSelector: 'region_id'
              },
              usedBy: ['apiViz']
            }
          ]
        })}
        interactionLabel='file-name-deep-link-url-filter-test'
        isEditor={false}
      />
    )

    await waitFor(() =>
      expect(decodedRequestedUrls()).toEqual(['https://api.test/api/regions.json', 'https://data.test/files/SW.json'])
    )

    expect(readDatasetProbe('dataset-apiData')).toEqual({
      data: routeData['/files/SW.json'],
      runtimeDataUrl: 'https://data.test/files/SW.json'
    })
  })

  it('rewrites dynamic File Name datasets and filters targeted data by apiFilter.valueSelector', async () => {
    render(
      <CdcDashboardComponent
        initialState={createHybridFileNameUrlFilterState()}
        interactionLabel='hybrid-file-name-url-filter-test'
        isEditor={false}
      />
    )

    await waitFor(() => expect(decodedRequestedUrls()).toEqual(['https://data.test/files/state-CA.json']))

    // A completed request does not guarantee the lazy child renderers have committed.
    await waitFor(() => {
      expect(readDatasetProbe('dataset-dynamicStateData')).toEqual({
        data: routeData['/files/state-CA.json'],
        runtimeDataUrl: 'https://data.test/files/state-CA.json'
      })
      expect(readDataBiteProbe('data-bite-dynamicStateBite').data).toEqual([
        { dataset: 'dynamic-ca', state_code: 'CA', dynamicValue: 1 }
      ])
      expect(readDataBiteProbe('data-bite-staticStateBite').data).toEqual([
        { state_code: 'CA', label: 'California static bite', value: 100 }
      ])
    })

    requestedUrls.length = 0
    fireEvent.change(screen.getByLabelText('State File'), { target: { value: 'NY' } })

    await waitFor(() => expect(decodedRequestedUrls()).toEqual(['https://data.test/files/state-NY.json']))

    await waitFor(() => {
      expect(readDatasetProbe('dataset-dynamicStateData')).toEqual({
        data: routeData['/files/state-NY.json'],
        runtimeDataUrl: 'https://data.test/files/state-NY.json'
      })
      expect(readDataBiteProbe('data-bite-dynamicStateBite').data).toEqual([
        { dataset: 'dynamic-ny', state_code: 'NY', dynamicValue: 2 }
      ])
      expect(readDataBiteProbe('data-bite-staticStateBite').data).toEqual([
        { state_code: 'NY', label: 'New York static bite', value: 200 }
      ])
    })
  })

  it('keeps an opted-in File Name combobox empty until selection and shows filtersIncomplete content', async () => {
    const initialState = createMinimalUrlFilterState({
      filterBehavior: 'Filter Change',
      filtersApplied: true,
      dataUrl: 'https://data.test/files/current.json',
      sharedFilterIndexes: [0],
      sharedFilters: [
        {
          key: 'Disease',
          type: 'urlfilter',
          filterBy: 'File Name',
          filterStyle: 'combobox',
          showDropdown: true,
          values: [],
          active: '',
          resetLabel: 'Type to search for a disease',
          allowEmptyInitialState: true,
          fileNameTargets: [{ datasetKey: 'apiData', fileName: 'disease-${value}' }],
          apiFilter: {
            apiEndpoint: 'https://api.test/api/diseases.json',
            textSelector: 'disease_name',
            valueSelector: 'disease_id'
          }
        }
      ]
    })

    initialState.config.visualizations.filtersIncompleteMarkup = {
      uid: 'filtersIncompleteMarkup',
      type: 'markup-include',
      contentEditor: { inlineHTML: '<p>Select a disease first</p>', useInlineHTML: true }
    } as any
    initialState.config.rows = [
      { columns: [{ width: 12, widgets: [{ widget: 'filters' }] }], expandCollapseAllButtons: false },
      {
        columns: [
          {
            width: 12,
            widgets: [
              {
                widget: 'filtersIncompleteMarkup',
                dashboardCondition: {
                  id: 'filters-incomplete-condition',
                  operator: 'filtersIncomplete'
                }
              }
            ]
          }
        ],
        expandCollapseAllButtons: false
      },
      { columns: [{ width: 12, widgets: [{ widget: 'apiViz' }] }], expandCollapseAllButtons: false }
    ] as any

    render(
      <CdcDashboardComponent
        initialState={initialState}
        interactionLabel='file-name-empty-initial-state-test'
        isEditor={false}
      />
    )

    await waitFor(() => expect(decodedRequestedUrls()).toEqual(['https://api.test/api/diseases.json']))
    const diseaseInput = await screen.findByPlaceholderText('Type to search for a disease')

    expect(diseaseInput).toHaveValue('')
    expect(screen.getByTestId('dataset-filtersIncompleteMarkup')).toBeInTheDocument()
    expect(screen.queryByTestId('dataset-apiData')).not.toBeInTheDocument()

    fireEvent.focus(diseaseInput)
    fireEvent.mouseDown(await screen.findByRole('option', { name: 'Asthma' }))

    await waitFor(() =>
      expect(decodedRequestedUrls()).toEqual([
        'https://api.test/api/diseases.json',
        'https://data.test/files/disease-asthma.json'
      ])
    )

    expect(screen.queryByTestId('dataset-filtersIncompleteMarkup')).not.toBeInTheDocument()
    expect(readDatasetProbe('dataset-apiData')).toEqual({
      data: routeData['/files/disease-asthma.json'],
      runtimeDataUrl: 'https://data.test/files/disease-asthma.json'
    })
  })

  it('uses query values for opted-in File Name comboboxes on initial load', async () => {
    window.history.pushState({}, '', '/dashboard?disease=asthma')

    const initialState = createMinimalUrlFilterState({
      filterBehavior: 'Filter Change',
      filtersApplied: true,
      dataUrl: 'https://data.test/files/current.json',
      sharedFilterIndexes: [0],
      sharedFilters: [
        {
          key: 'Disease',
          type: 'urlfilter',
          filterBy: 'File Name',
          filterStyle: 'combobox',
          showDropdown: true,
          values: [],
          active: '',
          resetLabel: 'Type to search for a disease',
          allowEmptyInitialState: true,
          setByQueryParameter: 'disease',
          fileNameTargets: [{ datasetKey: 'apiData', fileName: 'disease-${value}' }],
          apiFilter: {
            apiEndpoint: 'https://api.test/api/diseases.json',
            textSelector: 'disease_name',
            valueSelector: 'disease_id'
          }
        }
      ]
    })

    render(
      <CdcDashboardComponent
        initialState={initialState}
        interactionLabel='file-name-empty-initial-state-query-test'
        isEditor={false}
      />
    )

    await waitFor(() =>
      expect(decodedRequestedUrls()).toEqual([
        'https://api.test/api/diseases.json',
        'https://data.test/files/disease-asthma.json'
      ])
    )

    expect(readDatasetProbe('dataset-apiData')).toEqual({
      data: routeData['/files/disease-asthma.json'],
      runtimeDataUrl: 'https://data.test/files/disease-asthma.json'
    })
  })

  it('loads unrelated URL data while an opted-in File Name combobox remains empty', async () => {
    const initialState = createMinimalUrlFilterState({
      filterBehavior: 'Filter Change',
      filtersApplied: true,
      dataUrl: 'https://data.test/files/current.json',
      sharedFilterIndexes: [0],
      sharedFilters: [
        {
          key: 'Disease',
          type: 'urlfilter',
          filterBy: 'File Name',
          filterStyle: 'combobox',
          showDropdown: true,
          values: [],
          active: '',
          resetLabel: 'Type to search for a disease',
          allowEmptyInitialState: true,
          fileNameTargets: [{ datasetKey: 'apiData', fileName: 'disease-${value}' }],
          apiFilter: {
            apiEndpoint: 'https://api.test/api/diseases.json',
            textSelector: 'disease_name',
            valueSelector: 'disease_id'
          }
        }
      ]
    })
    initialState.config.visualizations.filtersIncompleteMarkup = {
      uid: 'filtersIncompleteMarkup',
      type: 'markup-include',
      contentEditor: { inlineHTML: '<p>Select a disease first</p>', useInlineHTML: true }
    } as any
    initialState.config.visualizations.metadataViz = {
      uid: 'metadataViz',
      type: 'markup-include',
      dataKey: 'metadataData',
      contentEditor: { inlineHTML: '<p>Metadata</p>', useInlineHTML: true }
    } as any
    initialState.config.rows = [
      { columns: [{ width: 12, widgets: [{ widget: 'filters' }] }], expandCollapseAllButtons: false },
      {
        columns: [
          {
            width: 12,
            widgets: [
              {
                widget: 'filtersIncompleteMarkup',
                dashboardCondition: {
                  id: 'filters-incomplete-condition',
                  operator: 'filtersIncomplete'
                }
              }
            ]
          }
        ],
        expandCollapseAllButtons: false
      },
      { columns: [{ width: 12, widgets: [{ widget: 'metadataViz' }] }], expandCollapseAllButtons: false },
      { columns: [{ width: 12, widgets: [{ widget: 'apiViz' }] }], expandCollapseAllButtons: false }
    ] as any
    initialState.config.datasets.metadataData = { dataUrl: 'https://data.test/metadata.json' }

    render(
      <CdcDashboardComponent
        initialState={initialState}
        interactionLabel='file-name-empty-initial-state-unrelated-data-test'
        isEditor={false}
      />
    )

    await waitFor(() =>
      expect(decodedRequestedUrls()).toEqual(['https://api.test/api/diseases.json', 'https://data.test/metadata.json'])
    )

    const diseaseInput = await screen.findByPlaceholderText('Type to search for a disease')
    expect(diseaseInput).toHaveValue('')
    expect(screen.getByTestId('dataset-filtersIncompleteMarkup')).toBeInTheDocument()
    expect(readDatasetsProbe().metadataData).toMatchObject({
      data: routeData['/metadata.json'],
      runtimeDataUrl: 'https://data.test/metadata.json'
    })
    expect(screen.queryByTestId('dataset-apiData')).not.toBeInTheDocument()
  })

  it('uses setByQueryParameter deep-link values and maps them through apiFilter.valueSelector', async () => {
    window.history.pushState({}, '', '/dashboard?region=SW')

    render(
      <CdcDashboardComponent
        initialState={createMinimalUrlFilterState({
          dataUrl: 'https://data.test/deep-link.json',
          sharedFilterIndexes: [0],
          sharedFilters: [
            createApiFilter({
              active: '',
              setByQueryParameter: 'region',
              apiFilter: {
                apiEndpoint: 'https://api.test/api/regions.json',
                textSelector: 'region_name',
                valueSelector: 'region_id'
              }
            })
          ]
        })}
        interactionLabel='legacy-deep-link-url-filter-test'
        isEditor={false}
      />
    )

    await waitFor(() => expect(decodedRequestedUrls()).toEqual(['https://api.test/api/regions.json']))
    fireEvent.click(screen.getByRole('button', { name: 'GO!' }))

    await waitFor(() =>
      expect(decodedRequestedUrls()).toEqual([
        'https://api.test/api/regions.json',
        'https://data.test/deep-link.json?region_id="SW"'
      ])
    )

    expect(readDatasetProbe('dataset-apiData')).toEqual({
      data: routeData['/deep-link.json'],
      runtimeDataUrl: 'https://data.test/deep-link.json?region_id="SW"'
    })
  })

  it.each([
    ['omitted', undefined],
    ['blank', '']
  ])('treats %s filterBy as Query String for setByQueryParameter deep links', async (_label, filterBy) => {
    window.history.pushState({}, '', '/dashboard?region=SW')
    const apiFilter: any = createApiFilter({
      active: '',
      filterBy,
      setByQueryParameter: 'region',
      apiFilter: {
        apiEndpoint: 'https://api.test/api/regions.json',
        textSelector: 'region_name',
        valueSelector: 'region_id'
      }
    })
    if (filterBy === undefined) delete apiFilter.filterBy

    render(
      <CdcDashboardComponent
        initialState={createMinimalUrlFilterState({
          dataUrl: 'https://data.test/deep-link.json',
          sharedFilterIndexes: [0],
          sharedFilters: [apiFilter]
        })}
        interactionLabel='legacy-implicit-query-deep-link-test'
        isEditor={false}
      />
    )

    await waitFor(() => expect(decodedRequestedUrls()).toEqual(['https://api.test/api/regions.json']))
    fireEvent.click(screen.getByRole('button', { name: 'GO!' }))

    await waitFor(() =>
      expect(decodedRequestedUrls()).toEqual([
        'https://api.test/api/regions.json',
        'https://data.test/deep-link.json?region_id="SW"'
      ])
    )
  })

  it('autoloads API-backed URL-filter defaults and reloads data without the Apply Button', async () => {
    render(
      <CdcDashboardComponent
        initialState={createMinimalUrlFilterState({
          autoLoad: true,
          filtersApplied: true,
          dataUrl: 'https://data.test/autoload-data.json',
          sharedFilters: [
            createApiFilter({
              apiFilter: {
                apiEndpoint: 'https://api.test/api/autoload-regions.json',
                textSelector: 'region_name',
                valueSelector: 'region_id'
              }
            })
          ]
        })}
        interactionLabel='legacy-autoload-url-filter-test'
        isEditor={false}
      />
    )

    await waitFor(() =>
      expect(decodedRequestedUrls()).toEqual([
        'https://api.test/api/autoload-regions.json',
        'https://data.test/autoload-data.json?region_id="NE-default"'
      ])
    )

    expect(readDatasetProbe('dataset-apiData')).toEqual({
      data: routeData['/autoload-data.json'],
      runtimeDataUrl: 'https://data.test/autoload-data.json?region_id="NE-default"'
    })
  })

  it('proves scoped URL filters can touch multiple datasets and compose with other URL filters on one dataset', async () => {
    render(
      <CdcDashboardComponent
        initialState={createLegacyUrlFilterState()}
        interactionLabel='legacy-url-filter-composition-test'
        isEditor={false}
      />
    )

    await waitFor(() => expect(requestedUrls).toHaveLength(7))
    requestedUrls.length = 0

    fireEvent.change(screen.getByLabelText('Region'), { target: { value: 'North East' } })
    fireEvent.click(screen.getByRole('button', { name: 'GO!' }))

    await waitFor(() => expect(requestedUrls).toHaveLength(7))

    const [vizUrl, rowUrl, footnoteUrl, conditionUrl, filenameUrl, filenameBiteUrl, filenameUntargetedUrl] =
      decodedRequestedUrls()

    expect(rowUrl).toBe('https://data.test/row.json?region="North East"&globalScope="Everywhere"&audience="Adults"')
    expect(conditionUrl).toBe(
      'https://data.test/condition.json?region="North East"&globalScope="Everywhere"&audience="Adults"'
    )
    expect(vizUrl).not.toContain('audience=')
    expect(filenameUrl).not.toContain('audience=')
    expect(filenameBiteUrl).not.toContain('audience=')
    expect(filenameBiteUrl).toContain('/Weekly_New_York_City_Report_Data_Bite.json')
    expect(filenameUntargetedUrl).toBe(
      'https://data.test/files/static.json?region="North East"&globalScope="Everywhere"'
    )
    expect(footnoteUrl).toBe(
      'https://data.test/footnote.json?region="North East"&globalScope="Everywhere"&year=2024&footnoteType="detail"'
    )
  })

  it('keeps gatherQueryParams formatting for quoted strings, numeric values, and $ params', () => {
    expect(
      getDataURL(
        {
          $limit: '5000',
          year: '2024',
          location: 'North East',
          alreadyQuoted: '"value with quotes"',
          empty: '',
          missing: undefined
        },
        new URL('https://data.test/report.json'),
        ''
      )
    ).toBe(
      'https://data.test/report.json?$limit=5000&year=2024&location="North East"&alreadyQuoted="value with quotes"'
    )
  })

  it('keeps legacy File Name casing, whitespace replacement, fallback, and extension preservation', () => {
    const baseFilter = {
      fileNameTargets: [{ datasetKey: 'fileData', fileName: 'weekly ${value} report' }],
      active: 'new york city',
      forceFileNameCapitalization: true
    }

    expect(getNewFileName('', { ...baseFilter, whitespaceReplacement: 'Keep Spaces' } as any, 'fileData')).toBe(
      'Weekly New York City Report'
    )
    expect(getNewFileName('', { ...baseFilter, whitespaceReplacement: 'Remove Spaces' } as any, 'fileData')).toBe(
      'WeeklyNewYorkCityReport'
    )
    expect(
      getNewFileName('', { ...baseFilter, whitespaceReplacement: 'Replace With Underscore' } as any, 'fileData')
    ).toBe('Weekly_New_York_City_Report')
    expect(
      getNewFileName(
        '',
        {
          fileNameTargets: [{ datasetKey: 'fileData', fileName: '${value}' }],
          active: 'raw active name',
          forceFileNameCapitalization: true
        } as any,
        'fileData'
      )
    ).toBe('Raw Active Name')
    expect(getDataURL({}, new URL('https://data.test/files/current.csv'), 'Weekly_New_York_City_Report')).toBe(
      'https://data.test/files/Weekly_New_York_City_Report.csv'
    )
  })

  it('keeps nested API dropdown parent params, grouped options, defaults, and subgroup query params', () => {
    const nestedOptions = getFilterValues(
      [
        { year_label: 'Year 2024', year_value: '2024', quarter_label: 'Quarter 1', quarter_value: 'Q1' },
        { year_label: 'Year 2024', year_value: '2024', quarter_label: 'Quarter 2', quarter_value: 'Q2' },
        { year_label: 'Year 2025', year_value: '2025', quarter_label: 'Quarter 1', quarter_value: 'Q1' }
      ],
      {
        textSelector: 'year_label',
        valueSelector: 'year_value',
        subgroupTextSelector: 'quarter_label',
        subgroupValueSelector: 'quarter_value'
      } as any
    )

    expect(nestedOptions).toEqual([
      {
        text: 'Year 2024',
        value: '2024',
        subOptions: [
          { text: 'Quarter 1', value: 'Q1' },
          { text: 'Quarter 2', value: 'Q2' }
        ]
      },
      {
        text: 'Year 2025',
        value: '2025',
        subOptions: [{ text: 'Quarter 1', value: 'Q1' }]
      }
    ])

    const nestedParent = {
      key: 'Year and Quarter',
      type: 'urlfilter',
      filterBy: 'Query String',
      filterStyle: FILTER_STYLE.nestedDropdown,
      active: '2024',
      apiFilter: {
        valueSelector: 'year',
        subgroupValueSelector: 'quarter'
      },
      subGrouping: { active: 'Q2' }
    }
    const child = {
      key: 'Child',
      type: 'urlfilter',
      filterBy: 'Query String',
      apiFilter: { apiEndpoint: 'https://api.test/api/child.json' },
      parents: ['Year and Quarter']
    }

    expect(getParentParams(child as any, [nestedParent, child] as any)).toEqual([
      { key: 'year', value: '2024' },
      { key: 'quarter', value: 'Q2' }
    ])

    window.history.pushState({}, '', '/dashboard?year=2025&quarter=Q1')
    const deepLinkedNestedFilter = {
      ...nestedParent,
      active: '',
      setByQueryParameter: 'year',
      subGrouping: { active: '', setByQueryParameter: 'quarter' }
    }

    setActiveNestedDropdown(nestedOptions, deepLinkedNestedFilter as any)

    expect(deepLinkedNestedFilter.active).toBe('2025')
    expect(deepLinkedNestedFilter.subGrouping.active).toBe('Q1')
  })
})
