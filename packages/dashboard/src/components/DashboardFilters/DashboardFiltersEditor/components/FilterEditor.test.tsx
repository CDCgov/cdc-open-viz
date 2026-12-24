import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import fetchRemoteData from '@cdc/core/helpers/fetchRemoteData'
import FilterEditor from './FilterEditor'

vi.mock('@cdc/core/components/ui/Icon', () => ({
  default: props => <span data-testid='mock-icon' {...props} />
}))

vi.mock('@cdc/core/helpers/fetchRemoteData', () => ({
  default: vi.fn()
}))

const mockedFetchRemoteData = vi.mocked(fetchRemoteData)

beforeEach(() => {
  mockedFetchRemoteData.mockReset()
  mockedFetchRemoteData.mockResolvedValue({
    data: [
      { state: 'AK', stateName: 'Alaska' },
      { state: 'NY', stateName: 'New York' }
    ],
    dataMetadata: {}
  })
})

const baseConfig = {
  dashboard: {
    sharedFilters: []
  },
  datasets: {
    'nested-data.json': {
      data: [
        { region: 'North', year: '2023', quarter: 'Q1' },
        { region: 'North', year: '2023', quarter: 'Q2' }
      ]
    },
    'line-data.json': {
      dataUrl: 'https://data.test/current-line.json',
      data: [{ state: 'Alaska' }]
    },
    'bite-data.json': {
      dataUrl: 'https://data.test/current-bite.json',
      data: [{ state: 'Alaska' }]
    }
  },
  rows: [
    {
      columns: [
        {
          width: 12,
          conditionalWidgets: [
            {
              widget: 'viz-1',
              dashboardCondition: {
                id: 'row-1-col-1-condition',
                datasetKey: 'nested-data.json',
                operator: 'hasData'
              }
            }
          ]
        }
      ],
      dashboardCondition: {
        id: 'row-1-condition',
        datasetKey: 'nested-data.json',
        operator: 'hasData'
      },
      expandCollapseAllButtons: false
    },
    {
      columns: [
        {
          width: 12,
          widget: 'viz-2',
          dashboardCondition: {
            id: 'row-2-col-1-condition',
            datasetKey: 'nested-data.json',
            operator: 'hasData'
          }
        }
      ],
      dashboardCondition: {
        id: 'row-2-condition',
        datasetKey: 'nested-data.json',
        operator: 'hasData'
      },
      expandCollapseAllButtons: false,
      toggle: true
    }
  ],
  visualizations: {
    'viz-1': {
      uid: 'viz-1',
      type: 'markup-include',
      contentEditor: {
        title: 'First Markup'
      }
    },
    'viz-2': {
      uid: 'viz-2',
      type: 'markup-include',
      contentEditor: {
        title: 'Toggle Markup'
      }
    }
  }
} as any

const createNestedFilter = (type: 'datafilter' | 'urlfilter') =>
  ({
    key: 'Year and Quarter',
    type,
    filterStyle: 'nested-dropdown',
    showDropdown: true,
    values: ['2023', '2024'],
    columnName: 'year',
    id: 0,
    parents: [],
    order: 'asc',
    subGrouping: {
      columnName: 'quarter',
      valuesLookup: {
        '2023': { values: ['Q1', 'Q2'] },
        '2024': { values: ['Q3', 'Q4'] }
      }
    },
    ...(type === 'urlfilter'
      ? {
          apiFilter: {
            apiEndpoint: '/api/nested-options',
            valueSelector: 'year',
            subgroupValueSelector: 'quarter'
          }
        }
      : {})
  } as any)

const createFileNameFilter = (overrides = {}) =>
  ({
    key: 'State',
    type: 'urlfilter',
    filterStyle: 'dropdown',
    showDropdown: true,
    values: ['Alaska'],
    active: 'Alaska',
    filterBy: 'File Name',
    apiFilter: {
      apiEndpoint: '/api/states',
      valueSelector: 'state',
      textSelector: 'stateName'
    },
    fileNameTargets: [{ datasetKey: 'line-data.json', fileName: 'state_${value}' }],
    whitespaceReplacement: 'Replace With Underscore',
    ...overrides
  } as any)

const createQueryStringFilter = (overrides = {}) =>
  ({
    key: 'Region',
    type: 'urlfilter',
    filterStyle: 'dropdown',
    showDropdown: true,
    values: ['Northeast'],
    active: 'NE',
    apiFilter: {
      apiEndpoint: '/api/regions',
      valueSelector: 'region_id',
      textSelector: 'region_name'
    },
    queryParameter: 'region_id',
    usedBy: ['viz-1'],
    ...overrides
  } as any)

describe('FilterEditor API filter subgroup text selector', () => {
  it('displays subgroupTextSelector value from apiFilter', () => {
    const filter = {
      ...createNestedFilter('urlfilter'),
      apiFilter: {
        apiEndpoint: '/api/nested-options',
        valueSelector: 'year',
        subgroupValueSelector: 'quarter',
        subgroupTextSelector: 'quarterName'
      }
    } as any

    render(
      <FilterEditor
        config={{
          ...baseConfig,
          dashboard: { sharedFilters: [filter] }
        }}
        filter={filter}
        filterIndex={0}
        onNestedDragAreaHover={vi.fn()}
        toggleNestedQueryParameters={vi.fn()}
        updateFilterProp={vi.fn()}
      />
    )

    expect(screen.getByDisplayValue('quarterName')).toBeInTheDocument()
  })

  it('shows empty string when subgroupTextSelector is absent', () => {
    const filter = createNestedFilter('urlfilter') as any

    render(
      <FilterEditor
        config={{
          ...baseConfig,
          dashboard: { sharedFilters: [filter] }
        }}
        filter={filter}
        filterIndex={0}
        onNestedDragAreaHover={vi.fn()}
        toggleNestedQueryParameters={vi.fn()}
        updateFilterProp={vi.fn()}
      />
    )

    expect(screen.getByText('Subgroup Value Selector (Required)')).toBeInTheDocument()
    expect(screen.getByText('Subgroup Display Text Selector')).toBeInTheDocument()
    expect(screen.queryByText('Subgroup Value Selector:')).not.toBeInTheDocument()
    expect(screen.queryByText('Subgroup Display Text Selector:')).not.toBeInTheDocument()

    const inputs = screen.getAllByRole('textbox')
    const subgroupTextInput = inputs.find(el =>
      el.closest('label')?.textContent?.includes('Subgroup Display Text Selector')
    )
    expect(subgroupTextInput).toHaveValue('')
  })
})

describe('FilterEditor nested dropdown display toggle', () => {
  it.each([
    ['data-backed nested filters', createNestedFilter('datafilter')],
    ['api-backed nested filters', createNestedFilter('urlfilter')]
  ])('renders the checkbox below Create query parameters for %s', (_label, filter) => {
    const updateFilterProp = vi.fn()

    render(
      <FilterEditor
        config={{
          ...baseConfig,
          dashboard: { sharedFilters: [filter] }
        }}
        filter={filter}
        filterIndex={0}
        onNestedDragAreaHover={vi.fn()}
        toggleNestedQueryParameters={vi.fn()}
        updateFilterProp={updateFilterProp}
      />
    )

    const queryParameters = screen.getByLabelText('Create query parameters')
    const displaySubgroupingOnly = screen.getByLabelText('Display subgrouping only')

    expect(displaySubgroupingOnly).not.toBeChecked()

    const queryParametersLabel = queryParameters.closest('label')
    const displaySubgroupingOnlyLabel = displaySubgroupingOnly.closest('label')
    const isBelowQueryParameters = !!(
      queryParametersLabel &&
      displaySubgroupingOnlyLabel &&
      queryParametersLabel.compareDocumentPosition(displaySubgroupingOnlyLabel) & Node.DOCUMENT_POSITION_FOLLOWING
    )

    expect(isBelowQueryParameters).toBe(true)

    fireEvent.click(displaySubgroupingOnly)

    expect(updateFilterProp).toHaveBeenCalledWith('displaySubgroupingOnly', true)
  })

  it('does not create data subgroup config from subgroup description alone', () => {
    const updateFilterProp = vi.fn()
    const filter = {
      ...createNestedFilter('datafilter'),
      subGrouping: undefined
    }

    render(
      <FilterEditor
        config={{
          ...baseConfig,
          dashboard: { sharedFilters: [filter] }
        }}
        filter={filter}
        filterIndex={0}
        onNestedDragAreaHover={vi.fn()}
        toggleNestedQueryParameters={vi.fn()}
        updateFilterProp={updateFilterProp}
      />
    )

    const descriptionFields = screen.getAllByLabelText('Subgroup Description Field')

    descriptionFields.forEach(descriptionField => {
      expect(descriptionField).toBeDisabled()

      fireEvent.change(descriptionField, { target: { value: 'region' } })
    })

    expect(updateFilterProp).not.toHaveBeenCalledWith(
      'subGrouping',
      expect.objectContaining({ subgroupDescriptionSelector: 'region' })
    )
  })

  it.each([
    [
      'data-backed non-nested filters',
      {
        ...createNestedFilter('datafilter'),
        filterStyle: 'dropdown'
      }
    ],
    [
      'api-backed non-nested filters',
      {
        ...createNestedFilter('urlfilter'),
        filterStyle: 'dropdown'
      }
    ]
  ])('does not render the checkbox for %s', (_label, filter) => {
    render(
      <FilterEditor
        config={{
          ...baseConfig,
          dashboard: { sharedFilters: [filter] }
        }}
        filter={filter}
        filterIndex={0}
        onNestedDragAreaHover={vi.fn()}
        toggleNestedQueryParameters={vi.fn()}
        updateFilterProp={vi.fn()}
      />
    )

    expect(screen.queryByLabelText('Display subgrouping only')).not.toBeInTheDocument()
  })

  it('uses row targets for row conditions and does not expose dashboard condition ids in Used By options', () => {
    render(
      <FilterEditor
        config={{
          ...baseConfig,
          dashboard: {
            sharedFilters: [
              {
                ...createNestedFilter('datafilter'),
                filterStyle: 'dropdown'
              }
            ]
          }
        }}
        filter={{
          ...createNestedFilter('datafilter'),
          filterStyle: 'dropdown'
        }}
        filterIndex={0}
        onNestedDragAreaHover={vi.fn()}
        toggleNestedQueryParameters={vi.fn()}
        updateFilterProp={vi.fn()}
      />
    )

    fireEvent.click(screen.getByText('Filter scope'))

    expect(screen.getByText('Row 1')).toBeInTheDocument()
    expect(screen.queryByText('Row 1 Dashboard Condition')).not.toBeInTheDocument()
    expect(screen.queryByText('Row 1 Column 1 Component 1 Dashboard Condition')).not.toBeInTheDocument()
    expect(screen.queryByText('Row 2 Dashboard Condition')).not.toBeInTheDocument()
    expect(screen.queryByText('Row 2 Column 1 Dashboard Condition')).not.toBeInTheDocument()
  })

  it('places filter scope after the query-string default and writes the existing usedBy field', () => {
    const filter = { ...createNestedFilter('datafilter'), filterStyle: 'dropdown' }
    const updateFilterProp = vi.fn()
    render(
      <FilterEditor
        config={{ ...baseConfig, dashboard: { sharedFilters: [filter] } }}
        filter={filter}
        filterIndex={0}
        toggleNestedQueryParameters={vi.fn()}
        updateFilterProp={updateFilterProp}
      />
    )
    const summary = screen.getByText('Filter scope')
    const queryLabel = screen.getByText('Default Value Set By Query String Parameter:')
    expect(queryLabel.compareDocumentPosition(summary) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    fireEvent.click(summary)
    expect(updateFilterProp).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('checkbox', { name: 'First Markup' }))
    expect(updateFilterProp).toHaveBeenLastCalledWith('usedBy', ['viz-2', 0])
  })

  it('uses the same scope selector for filename filters without changing dataset rewrite targets', () => {
    const filter = createFileNameFilter()
    const updateFilterProp = vi.fn()
    render(
      <FilterEditor
        config={{ ...baseConfig, dashboard: { sharedFilters: [filter] } }}
        filter={filter}
        filterIndex={0}
        toggleNestedQueryParameters={vi.fn()}
        updateFilterProp={updateFilterProp}
      />
    )
    fireEvent.click(screen.getByText('Filter scope'))
    fireEvent.click(screen.getByRole('checkbox', { name: 'First Markup' }))
    expect(updateFilterProp).toHaveBeenLastCalledWith('usedBy', ['viz-2', 0])
  })

  it('updates dashboard shared filter note text', async () => {
    const filter = {
      ...createNestedFilter('datafilter'),
      filterStyle: 'dropdown',
      note: 'Existing note'
    }
    const updateFilterProp = vi.fn()

    render(
      <FilterEditor
        config={{
          ...baseConfig,
          dashboard: { sharedFilters: [filter] }
        }}
        filter={filter}
        filterIndex={0}
        onNestedDragAreaHover={vi.fn()}
        toggleNestedQueryParameters={vi.fn()}
        updateFilterProp={updateFilterProp}
      />
    )

    fireEvent.change(screen.getByLabelText('Note'), { target: { value: 'Helpful note' } })

    await waitFor(() => {
      expect(updateFilterProp).toHaveBeenCalledWith('note', 'Helpful note')
    })
  })
})

describe('FilterEditor File Name URL targets', () => {
  it('adds a fileNameTargets row without writing legacy datasetKey or fileName', () => {
    const updateFilterProp = vi.fn()
    const filter = createFileNameFilter({ fileNameTargets: [] })

    render(
      <FilterEditor
        config={{
          ...baseConfig,
          dashboard: { sharedFilters: [filter] }
        }}
        filter={filter}
        filterIndex={0}
        onNestedDragAreaHover={vi.fn()}
        toggleNestedQueryParameters={vi.fn()}
        updateFilterProp={updateFilterProp}
      />
    )

    fireEvent.click(screen.getByRole('button', { name: 'Add Target' }))

    expect(updateFilterProp).toHaveBeenCalledWith('fileNameTargets', [
      { datasetKey: 'line-data.json', fileName: '${value}.json' }
    ])
    expect(updateFilterProp).not.toHaveBeenCalledWith('datasetKey', expect.anything())
    expect(updateFilterProp).not.toHaveBeenCalledWith('fileName', expect.anything())
  })

  it('infers a File Name target template from one matching loaded option value', async () => {
    mockedFetchRemoteData.mockResolvedValue({
      data: [{ condition_identifier: 'brucella', condition_name: 'Brucella' }],
      dataMetadata: {}
    })
    const updateFilterProp = vi.fn()
    const filter = createFileNameFilter({
      apiFilter: {
        apiEndpoint: '/api/conditions',
        valueSelector: 'condition_identifier',
        textSelector: 'condition_name'
      },
      fileNameTargets: []
    })

    render(
      <FilterEditor
        config={{
          ...baseConfig,
          datasets: {
            weekly: {
              dataUrl: 'https://data.test/brucella_weekly_epicurve.json'
            }
          },
          dashboard: { sharedFilters: [filter] }
        }}
        filter={filter}
        filterIndex={0}
        onNestedDragAreaHover={vi.fn()}
        toggleNestedQueryParameters={vi.fn()}
        updateFilterProp={updateFilterProp}
      />
    )

    await screen.findByText('Options file loaded. Choose fields below.')
    fireEvent.click(screen.getByRole('button', { name: 'Add Target' }))

    expect(updateFilterProp).toHaveBeenCalledWith('fileNameTargets', [
      { datasetKey: 'weekly', fileName: '${value}_weekly_epicurve.json' }
    ])
  })

  it('infers a File Name target template using whitespace replacement', async () => {
    mockedFetchRemoteData.mockResolvedValue({
      data: [{ condition_identifier: 'Rocky Mountain spotted fever' }],
      dataMetadata: {}
    })
    const updateFilterProp = vi.fn()
    const filter = createFileNameFilter({
      apiFilter: {
        apiEndpoint: '/api/conditions',
        valueSelector: 'condition_identifier'
      },
      fileNameTargets: [],
      whitespaceReplacement: 'Replace With Underscore'
    })

    render(
      <FilterEditor
        config={{
          ...baseConfig,
          datasets: {
            weekly: {
              dataUrl: 'https://data.test/Rocky_Mountain_spotted_fever_weekly.json'
            }
          },
          dashboard: { sharedFilters: [filter] }
        }}
        filter={filter}
        filterIndex={0}
        onNestedDragAreaHover={vi.fn()}
        toggleNestedQueryParameters={vi.fn()}
        updateFilterProp={updateFilterProp}
      />
    )

    await screen.findByText('Options file loaded. Choose fields below.')
    fireEvent.click(screen.getByRole('button', { name: 'Add Target' }))

    expect(updateFilterProp).toHaveBeenCalledWith('fileNameTargets', [
      { datasetKey: 'weekly', fileName: '${value}_weekly.json' }
    ])
  })

  it('sets underscore whitespace replacement when it is the only matching File Name target template strategy', async () => {
    mockedFetchRemoteData.mockResolvedValue({
      data: [{ stateName: 'United States' }, { stateName: 'Alaska' }],
      dataMetadata: {}
    })
    const updateFilterProp = vi.fn()
    const filter = createFileNameFilter({
      apiFilter: {
        apiEndpoint: '/api/states',
        valueSelector: 'stateName'
      },
      fileNameTargets: [],
      whitespaceReplacement: undefined
    })

    render(
      <FilterEditor
        config={{
          ...baseConfig,
          datasets: {
            weekly: {
              dataUrl: 'https://data.test/State_United_States.json'
            }
          },
          dashboard: { sharedFilters: [filter] }
        }}
        filter={filter}
        filterIndex={0}
        onNestedDragAreaHover={vi.fn()}
        toggleNestedQueryParameters={vi.fn()}
        updateFilterProp={updateFilterProp}
      />
    )

    await screen.findByText('Options file loaded. Choose fields below.')
    fireEvent.click(screen.getByRole('button', { name: 'Add Target' }))

    expect(updateFilterProp).toHaveBeenCalledWith(
      'fileNameTargets',
      [{ datasetKey: 'weekly', fileName: 'State_${value}.json' }],
      { whitespaceReplacement: 'Replace With Underscore' }
    )
  })

  it('sets remove-spaces whitespace replacement when it is the only matching File Name target template strategy', async () => {
    mockedFetchRemoteData.mockResolvedValue({
      data: [{ stateName: 'United States' }, { stateName: 'Alaska' }],
      dataMetadata: {}
    })
    const updateFilterProp = vi.fn()
    const filter = createFileNameFilter({
      apiFilter: {
        apiEndpoint: '/api/states',
        valueSelector: 'stateName'
      },
      fileNameTargets: [{ datasetKey: '', fileName: '' }]
    })

    render(
      <FilterEditor
        config={{
          ...baseConfig,
          datasets: {
            weekly: {
              dataUrl: 'https://data.test/StateUnitedStates.json'
            }
          },
          dashboard: { sharedFilters: [filter] }
        }}
        filter={filter}
        filterIndex={0}
        onNestedDragAreaHover={vi.fn()}
        toggleNestedQueryParameters={vi.fn()}
        updateFilterProp={updateFilterProp}
      />
    )

    await screen.findByText('Options file loaded. Choose fields below.')
    fireEvent.change(screen.getByLabelText('Dataset URL'), { target: { value: 'weekly' } })

    expect(updateFilterProp).toHaveBeenCalledWith(
      'fileNameTargets',
      [{ datasetKey: 'weekly', fileName: 'State${value}.json' }],
      { whitespaceReplacement: 'Remove Spaces' }
    )
  })

  it('infers a File Name target template using force capitalization', async () => {
    mockedFetchRemoteData.mockResolvedValue({
      data: [{ condition_identifier: 'rocky mountain spotted fever' }],
      dataMetadata: {}
    })
    const updateFilterProp = vi.fn()
    const filter = createFileNameFilter({
      apiFilter: {
        apiEndpoint: '/api/conditions',
        valueSelector: 'condition_identifier'
      },
      fileNameTargets: [],
      forceFileNameCapitalization: true,
      whitespaceReplacement: 'Replace With Underscore'
    })

    render(
      <FilterEditor
        config={{
          ...baseConfig,
          datasets: {
            weekly: {
              dataUrl: 'https://data.test/Rocky_Mountain_Spotted_Fever_weekly.json'
            }
          },
          dashboard: { sharedFilters: [filter] }
        }}
        filter={filter}
        filterIndex={0}
        onNestedDragAreaHover={vi.fn()}
        toggleNestedQueryParameters={vi.fn()}
        updateFilterProp={updateFilterProp}
      />
    )

    await screen.findByText('Options file loaded. Choose fields below.')
    fireEvent.click(screen.getByRole('button', { name: 'Add Target' }))

    expect(updateFilterProp).toHaveBeenCalledWith('fileNameTargets', [
      { datasetKey: 'weekly', fileName: '${value}_weekly.json' }
    ])
  })

  it('falls back to a JSON target template when the selected dataset URL has no extension', async () => {
    mockedFetchRemoteData.mockResolvedValue({
      data: [{ condition_identifier: 'brucella' }],
      dataMetadata: {}
    })
    const updateFilterProp = vi.fn()
    const filter = createFileNameFilter({
      apiFilter: {
        apiEndpoint: '/api/conditions',
        valueSelector: 'condition_identifier'
      },
      fileNameTargets: []
    })

    render(
      <FilterEditor
        config={{
          ...baseConfig,
          datasets: {
            extensionless: {
              dataUrl: 'https://data.test/current-line'
            }
          },
          dashboard: { sharedFilters: [filter] }
        }}
        filter={filter}
        filterIndex={0}
        onNestedDragAreaHover={vi.fn()}
        toggleNestedQueryParameters={vi.fn()}
        updateFilterProp={updateFilterProp}
      />
    )

    await screen.findByText('Options file loaded. Choose fields below.')
    fireEvent.click(screen.getByRole('button', { name: 'Add Target' }))

    expect(updateFilterProp).toHaveBeenCalledWith('fileNameTargets', [
      { datasetKey: 'extensionless', fileName: '${value}.json' }
    ])
  })

  it('falls back when loaded options are missing the required value selector', async () => {
    mockedFetchRemoteData.mockResolvedValue({
      data: [{ condition_identifier: 'brucella' }],
      dataMetadata: {}
    })
    const updateFilterProp = vi.fn()
    const filter = createFileNameFilter({
      apiFilter: {
        apiEndpoint: '/api/conditions',
        valueSelector: ''
      },
      fileNameTargets: []
    })

    render(
      <FilterEditor
        config={{
          ...baseConfig,
          datasets: {
            weekly: {
              dataUrl: 'https://data.test/brucella_weekly_epicurve.json'
            }
          },
          dashboard: { sharedFilters: [filter] }
        }}
        filter={filter}
        filterIndex={0}
        onNestedDragAreaHover={vi.fn()}
        toggleNestedQueryParameters={vi.fn()}
        updateFilterProp={updateFilterProp}
      />
    )

    await screen.findByText('Options file loaded. Choose fields below.')
    fireEvent.click(screen.getByRole('button', { name: 'Add Target' }))

    expect(updateFilterProp).toHaveBeenCalledWith('fileNameTargets', [
      { datasetKey: 'weekly', fileName: '${value}.json' }
    ])
  })

  it('falls back when multiple distinct formatted option values match', async () => {
    mockedFetchRemoteData.mockResolvedValue({
      data: [{ condition_identifier: 'rocky' }, { condition_identifier: 'rocky mountain' }],
      dataMetadata: {}
    })
    const updateFilterProp = vi.fn()
    const filter = createFileNameFilter({
      apiFilter: {
        apiEndpoint: '/api/conditions',
        valueSelector: 'condition_identifier'
      },
      fileNameTargets: [],
      whitespaceReplacement: 'Replace With Underscore'
    })

    render(
      <FilterEditor
        config={{
          ...baseConfig,
          datasets: {
            weekly: {
              dataUrl: 'https://data.test/rocky_mountain_weekly.json'
            }
          },
          dashboard: { sharedFilters: [filter] }
        }}
        filter={filter}
        filterIndex={0}
        onNestedDragAreaHover={vi.fn()}
        toggleNestedQueryParameters={vi.fn()}
        updateFilterProp={updateFilterProp}
      />
    )

    await screen.findByText('Options file loaded. Choose fields below.')
    fireEvent.click(screen.getByRole('button', { name: 'Add Target' }))

    expect(updateFilterProp).toHaveBeenCalledWith('fileNameTargets', [
      { datasetKey: 'weekly', fileName: '${value}.json' }
    ])
  })

  it('infers nested File Name target templates from the subgroup value selector', async () => {
    mockedFetchRemoteData.mockResolvedValue({
      data: [{ category: 'Disease', condition_identifier: 'brucella' }],
      dataMetadata: {}
    })
    const updateFilterProp = vi.fn()
    const filter = createFileNameFilter({
      filterStyle: 'nested-dropdown',
      apiFilter: {
        apiEndpoint: '/api/conditions',
        valueSelector: 'category',
        subgroupValueSelector: 'condition_identifier'
      },
      fileNameTargets: [],
      subGrouping: {
        active: '',
        columnName: 'condition_identifier',
        valuesLookup: {}
      }
    })

    render(
      <FilterEditor
        config={{
          ...baseConfig,
          datasets: {
            weekly: {
              dataUrl: 'https://data.test/brucella_weekly_epicurve.json'
            }
          },
          dashboard: { sharedFilters: [filter] }
        }}
        filter={filter}
        filterIndex={0}
        onNestedDragAreaHover={vi.fn()}
        toggleNestedQueryParameters={vi.fn()}
        updateFilterProp={updateFilterProp}
      />
    )

    await screen.findByText('Options file loaded. Choose fields below.')
    fireEvent.click(screen.getByRole('button', { name: 'Add Target' }))

    expect(updateFilterProp).toHaveBeenCalledWith('fileNameTargets', [
      { datasetKey: 'weekly', fileName: '${value}_weekly_epicurve.json' }
    ])
  })

  it('infers a template when changing Dataset URL', async () => {
    mockedFetchRemoteData.mockResolvedValue({
      data: [{ condition_identifier: 'brucella' }],
      dataMetadata: {}
    })
    const updateFilterProp = vi.fn()
    const filter = createFileNameFilter({
      apiFilter: {
        apiEndpoint: '/api/conditions',
        valueSelector: 'condition_identifier'
      },
      fileNameTargets: [{ datasetKey: '', fileName: '' }]
    })

    render(
      <FilterEditor
        config={{
          ...baseConfig,
          datasets: {
            weekly: {
              dataUrl: 'https://data.test/brucella_weekly_epicurve.json'
            }
          },
          dashboard: { sharedFilters: [filter] }
        }}
        filter={filter}
        filterIndex={0}
        onNestedDragAreaHover={vi.fn()}
        toggleNestedQueryParameters={vi.fn()}
        updateFilterProp={updateFilterProp}
      />
    )

    await screen.findByText('Options file loaded. Choose fields below.')
    fireEvent.change(screen.getByLabelText('Dataset URL'), { target: { value: 'weekly' } })

    expect(updateFilterProp).toHaveBeenCalledWith('fileNameTargets', [
      { datasetKey: 'weekly', fileName: '${value}_weekly_epicurve.json' }
    ])
  })

  it('replaces the current template when changing Dataset URL', async () => {
    mockedFetchRemoteData.mockResolvedValue({
      data: [{ condition_identifier: 'brucella' }],
      dataMetadata: {}
    })
    const updateFilterProp = vi.fn()
    const filter = createFileNameFilter({
      apiFilter: {
        apiEndpoint: '/api/conditions',
        valueSelector: 'condition_identifier'
      },
      fileNameTargets: [{ datasetKey: '', fileName: 'custom_${value}.json' }]
    })

    render(
      <FilterEditor
        config={{
          ...baseConfig,
          datasets: {
            weekly: {
              dataUrl: 'https://data.test/brucella_weekly_epicurve.json'
            }
          },
          dashboard: { sharedFilters: [filter] }
        }}
        filter={filter}
        filterIndex={0}
        onNestedDragAreaHover={vi.fn()}
        toggleNestedQueryParameters={vi.fn()}
        updateFilterProp={updateFilterProp}
      />
    )

    await screen.findByText('Options file loaded. Choose fields below.')
    fireEvent.change(screen.getByLabelText('Dataset URL'), { target: { value: 'weekly' } })

    expect(updateFilterProp).toHaveBeenCalledWith('fileNameTargets', [
      { datasetKey: 'weekly', fileName: '${value}_weekly_epicurve.json' }
    ])
  })

  it('updates only the edited target template', async () => {
    const updateFilterProp = vi.fn()
    const filter = createFileNameFilter({
      fileNameTargets: [
        { datasetKey: 'line-data.json', fileName: 'state_${value}' },
        { datasetKey: 'bite-data.json', fileName: 'state_${value}_data_bite' }
      ]
    })

    render(
      <FilterEditor
        config={{
          ...baseConfig,
          dashboard: { sharedFilters: [filter] }
        }}
        filter={filter}
        filterIndex={0}
        onNestedDragAreaHover={vi.fn()}
        toggleNestedQueryParameters={vi.fn()}
        updateFilterProp={updateFilterProp}
      />
    )

    fireEvent.change(screen.getAllByLabelText('File Name Template')[1], {
      target: { value: 'rate_${value}_bite' }
    })

    await waitFor(() =>
      expect(updateFilterProp).toHaveBeenCalledWith('fileNameTargets', [
        { datasetKey: 'line-data.json', fileName: 'state_${value}' },
        { datasetKey: 'bite-data.json', fileName: 'rate_${value}_bite' }
      ])
    )
    expect(updateFilterProp).not.toHaveBeenCalledWith('fileName', expect.anything())
  })

  it('removes only the selected target', () => {
    const updateFilterProp = vi.fn()
    const filter = createFileNameFilter({
      fileNameTargets: [
        { datasetKey: 'line-data.json', fileName: 'state_${value}' },
        { datasetKey: 'bite-data.json', fileName: 'state_${value}_data_bite' }
      ]
    })

    render(
      <FilterEditor
        config={{
          ...baseConfig,
          dashboard: { sharedFilters: [filter] }
        }}
        filter={filter}
        filterIndex={0}
        onNestedDragAreaHover={vi.fn()}
        toggleNestedQueryParameters={vi.fn()}
        updateFilterProp={updateFilterProp}
      />
    )

    fireEvent.click(screen.getAllByRole('button', { name: 'Remove Target' })[0])

    expect(updateFilterProp).toHaveBeenCalledWith('fileNameTargets', [
      { datasetKey: 'bite-data.json', fileName: 'state_${value}_data_bite' }
    ])
  })

  it('does not render the legacy URL to Filter or filter-level File Name controls', () => {
    render(
      <FilterEditor
        config={{
          ...baseConfig,
          dashboard: { sharedFilters: [createFileNameFilter()] }
        }}
        filter={createFileNameFilter()}
        filterIndex={0}
        onNestedDragAreaHover={vi.fn()}
        toggleNestedQueryParameters={vi.fn()}
        updateFilterProp={vi.fn()}
      />
    )

    expect(screen.queryByLabelText('URL to Filter')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('File Name:')).not.toBeInTheDocument()
    expect(screen.getByLabelText('File Name Template')).toBeInTheDocument()
  })

  it('preserves Dataset URL dropdown casing', () => {
    render(
      <FilterEditor
        config={{
          ...baseConfig,
          dashboard: { sharedFilters: [createFileNameFilter()] }
        }}
        filter={createFileNameFilter()}
        filterIndex={0}
        onNestedDragAreaHover={vi.fn()}
        toggleNestedQueryParameters={vi.fn()}
        updateFilterProp={vi.fn()}
      />
    )

    expect(screen.getByLabelText('Dataset URL')).toHaveStyle({ textTransform: 'none' })
  })

  it('renders inline dropdown option fields and hides query parameter controls for File Name filters', async () => {
    const updateFilterProp = vi.fn()
    const filter = createFileNameFilter()

    render(
      <FilterEditor
        config={{
          ...baseConfig,
          dashboard: { sharedFilters: [filter] }
        }}
        filter={filter}
        filterIndex={0}
        onNestedDragAreaHover={vi.fn()}
        toggleNestedQueryParameters={vi.fn()}
        updateFilterProp={updateFilterProp}
      />
    )

    expect(screen.getByText('Filter Options Source')).toBeInTheDocument()
    expect(screen.getByLabelText('File or URL with options')).toHaveAttribute(
      'placeholder',
      '/path/to/filter-options.json'
    )
    expect(screen.queryByLabelText('Create query parameters')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Query string parameter')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Edit API Values' })).not.toBeInTheDocument()
    expect(screen.getByText('Filter Options Source').closest('.border')).toHaveClass('bg-light')
    expect(screen.getByText('Dataset Targets').closest('.border')).toHaveClass('bg-light')
    expect(screen.getByLabelText('File Name Template').closest('.border')).toHaveClass('bg-white')

    await screen.findByText('Options file loaded. Choose fields below.')

    fireEvent.change(screen.getByLabelText('File or URL with options'), { target: { value: '/api/new-states' } })
    fireEvent.change(screen.getByLabelText('Display Text Selector'), { target: { value: 'state' } })

    await waitFor(() => {
      expect(updateFilterProp).toHaveBeenCalledWith('apiFilter', {
        apiEndpoint: '/api/new-states',
        valueSelector: 'state',
        textSelector: 'stateName'
      })
      expect(updateFilterProp).toHaveBeenCalledWith('apiFilter', {
        apiEndpoint: '/api/new-states',
        valueSelector: 'state',
        textSelector: 'state'
      })
    })
  })

  it('stacks File Name nested dropdown field controls as dropdowns without nested borders', async () => {
    const updateFilterProp = vi.fn()
    const filter = createFileNameFilter({
      filterStyle: 'nested-dropdown',
      apiFilter: {
        apiEndpoint: '/api/states',
        valueSelector: 'category',
        textSelector: 'category',
        subgroupValueSelector: 'condition_identifier',
        subgroupTextSelector: 'combo_name'
      },
      subGrouping: {
        active: '',
        columnName: 'condition_identifier',
        valuesLookup: {}
      }
    })

    render(
      <FilterEditor
        config={{
          ...baseConfig,
          dashboard: { sharedFilters: [filter] }
        }}
        filter={filter}
        filterIndex={0}
        onNestedDragAreaHover={vi.fn()}
        toggleNestedQueryParameters={vi.fn()}
        updateFilterProp={updateFilterProp}
      />
    )

    const valueSelector = screen.getByLabelText('Value Selector')
    const displayTextSelector = screen.getByLabelText('Display Text Selector')
    const subgroupValueSelector = screen.getByLabelText('Subgroup Value Selector')
    const subgroupTextSelector = screen.getByLabelText('Subgroup Display Text Selector')

    expect(screen.getByText('Subgroup Value Field (Required)')).toBeInTheDocument()
    expect(screen.getByText('Subgroup Display Field')).toBeInTheDocument()
    expect(screen.queryByText('Subgroup Value Selector: * Required')).not.toBeInTheDocument()
    expect(screen.queryByText('Subgroup Display Text Selector: * Optional')).not.toBeInTheDocument()
    expect(subgroupValueSelector.tagName).toBe('SELECT')
    expect(subgroupTextSelector.tagName).toBe('SELECT')
    expect(subgroupValueSelector).toHaveClass('cove-form-select', 'w-100')
    expect(subgroupTextSelector).toHaveClass('cove-form-select', 'w-100')

    expect(valueSelector.compareDocumentPosition(displayTextSelector) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(
      displayTextSelector.compareDocumentPosition(subgroupValueSelector) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy()
    expect(
      subgroupValueSelector.compareDocumentPosition(subgroupTextSelector) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy()

    expect(valueSelector.closest('.border-dark')).toBeNull()
    expect(displayTextSelector.closest('.border-dark')).toBeNull()
    expect(subgroupValueSelector.closest('.border-dark')).toBeNull()
    expect(subgroupTextSelector.closest('.border-dark')).toBeNull()

    await screen.findByText('Options file loaded. Choose fields below.')

    fireEvent.change(subgroupValueSelector, { target: { value: 'state' } })
    fireEvent.change(subgroupTextSelector, { target: { value: 'stateName' } })

    expect(updateFilterProp).toHaveBeenCalledWith('apiFilter', {
      apiEndpoint: '/api/states',
      valueSelector: 'category',
      textSelector: 'category',
      subgroupValueSelector: 'state',
      subgroupTextSelector: 'combo_name'
    })
    expect(updateFilterProp).toHaveBeenCalledWith('apiFilter', {
      apiEndpoint: '/api/states',
      valueSelector: 'category',
      textSelector: 'category',
      subgroupValueSelector: 'state',
      subgroupTextSelector: 'stateName'
    })
  })

  it('populates value and display field dropdowns from the options file', async () => {
    const updateFilterProp = vi.fn()
    const filter = createFileNameFilter({
      apiFilter: {
        apiEndpoint: '/api/states',
        valueSelector: '',
        textSelector: ''
      }
    })

    render(
      <FilterEditor
        config={{
          ...baseConfig,
          dashboard: { sharedFilters: [filter] }
        }}
        filter={filter}
        filterIndex={0}
        onNestedDragAreaHover={vi.fn()}
        toggleNestedQueryParameters={vi.fn()}
        updateFilterProp={updateFilterProp}
      />
    )

    await screen.findByText('Options file loaded. Choose fields below.')

    expect(screen.getByLabelText('Value Selector')).not.toBeDisabled()
    expect(screen.getByLabelText('Display Text Selector')).not.toBeDisabled()
    expect(screen.getByLabelText('Value Selector')).toHaveClass('cove-form-select', 'w-100')
    expect(screen.getByLabelText('Display Text Selector')).toHaveClass('cove-form-select', 'w-100')
    expect(screen.getByLabelText('Value Selector')).toHaveStyle({ textTransform: 'none' })
    expect(screen.getByLabelText('Display Text Selector')).toHaveStyle({ textTransform: 'none' })
    // Value Selector, Display Text Selector, and Row Filter Selector each list every field option.
    expect(screen.getAllByRole('option', { name: 'state' })).toHaveLength(3)
    expect(screen.getAllByRole('option', { name: 'stateName' })).toHaveLength(3)

    fireEvent.change(screen.getByLabelText('Value Selector'), { target: { value: 'state' } })
    fireEvent.change(screen.getByLabelText('Display Text Selector'), { target: { value: 'stateName' } })

    expect(updateFilterProp).toHaveBeenCalledWith('apiFilter', {
      apiEndpoint: '/api/states',
      valueSelector: 'state',
      textSelector: ''
    })
    expect(updateFilterProp).toHaveBeenCalledWith('apiFilter', {
      apiEndpoint: '/api/states',
      valueSelector: 'state',
      textSelector: 'stateName'
    })
  })

  it('highlights the File Name value field when options load but no value field is selected', async () => {
    const updateFilterProp = vi.fn()
    const filter = createFileNameFilter({
      apiFilter: {
        apiEndpoint: '/api/states',
        valueSelector: '',
        textSelector: ''
      }
    })

    render(
      <FilterEditor
        config={{
          ...baseConfig,
          dashboard: { sharedFilters: [filter] }
        }}
        filter={filter}
        filterIndex={0}
        onNestedDragAreaHover={vi.fn()}
        toggleNestedQueryParameters={vi.fn()}
        updateFilterProp={updateFilterProp}
      />
    )

    await screen.findByText('Options file loaded. Choose fields below.')

    const valueSelector = screen.getByLabelText('Value Selector')
    const displayTextSelector = screen.getByLabelText('Display Text Selector')

    expect(valueSelector).toHaveClass('warning')
    expect(valueSelector).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByText('Choose the field used for option values.')).toBeInTheDocument()
    expect(displayTextSelector).not.toHaveClass('warning')
    expect(displayTextSelector).not.toHaveAttribute('aria-invalid')
  })

  it('allows the display field to remain empty so it uses the value field', async () => {
    const updateFilterProp = vi.fn()
    const filter = createFileNameFilter()

    render(
      <FilterEditor
        config={{
          ...baseConfig,
          dashboard: { sharedFilters: [filter] }
        }}
        filter={filter}
        filterIndex={0}
        onNestedDragAreaHover={vi.fn()}
        toggleNestedQueryParameters={vi.fn()}
        updateFilterProp={updateFilterProp}
      />
    )

    await screen.findByText('Options file loaded. Choose fields below.')

    // Both the Display Text Selector and the Row Filter Selector offer the "Use value field" fallback option.
    expect(screen.getAllByRole('option', { name: 'Use value field' })).toHaveLength(2)
    fireEvent.change(screen.getByLabelText('Display Text Selector'), { target: { value: '' } })

    expect(updateFilterProp).toHaveBeenCalledWith('apiFilter', {
      apiEndpoint: '/api/states',
      valueSelector: 'state',
      textSelector: ''
    })
  })

  it('highlights the File Name subgroup value field when nested options load but no subgroup value field is selected', async () => {
    const updateFilterProp = vi.fn()
    const filter = createFileNameFilter({
      filterStyle: 'nested-dropdown',
      apiFilter: {
        apiEndpoint: '/api/states',
        valueSelector: 'state',
        textSelector: 'stateName',
        subgroupValueSelector: '',
        subgroupTextSelector: ''
      },
      subGrouping: {
        active: '',
        columnName: '',
        valuesLookup: {}
      }
    })

    render(
      <FilterEditor
        config={{
          ...baseConfig,
          dashboard: { sharedFilters: [filter] }
        }}
        filter={filter}
        filterIndex={0}
        onNestedDragAreaHover={vi.fn()}
        toggleNestedQueryParameters={vi.fn()}
        updateFilterProp={updateFilterProp}
      />
    )

    await screen.findByText('Options file loaded. Choose fields below.')

    const valueSelector = screen.getByLabelText('Value Selector')
    const subgroupValueSelector = screen.getByLabelText('Subgroup Value Selector')
    const subgroupTextSelector = screen.getByLabelText('Subgroup Display Text Selector')

    expect(valueSelector).not.toHaveClass('warning')
    expect(subgroupValueSelector).toHaveClass('warning')
    expect(subgroupValueSelector).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByText('Choose the field used for subgroup option values.')).toBeInTheDocument()
    expect(subgroupTextSelector).not.toHaveClass('warning')
  })

  it('shows an error and preserves existing field selections when the options file cannot be loaded', async () => {
    mockedFetchRemoteData.mockRejectedValue(new Error('Could not load'))
    const updateFilterProp = vi.fn()
    const filter = createFileNameFilter({
      apiFilter: {
        apiEndpoint: '/missing-options.json',
        valueSelector: 'legacy_value',
        textSelector: 'legacy_label'
      }
    })

    render(
      <FilterEditor
        config={{
          ...baseConfig,
          dashboard: { sharedFilters: [filter] }
        }}
        filter={filter}
        filterIndex={0}
        onNestedDragAreaHover={vi.fn()}
        toggleNestedQueryParameters={vi.fn()}
        updateFilterProp={updateFilterProp}
      />
    )

    await screen.findByText('Fields could not be loaded. Check the file or URL and try again.')

    expect(screen.getByLabelText('Value Selector')).toHaveValue('legacy_value')
    expect(screen.getByLabelText('Display Text Selector')).toHaveValue('legacy_label')
    expect(screen.getByRole('option', { name: 'legacy_value' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'legacy_label' })).toBeInTheDocument()
    expect(updateFilterProp).not.toHaveBeenCalled()
  })

  it('preserves saved field selections and warns when the loaded options do not include them', async () => {
    mockedFetchRemoteData.mockResolvedValue({
      data: [{ otherValue: 'AK', otherText: 'Alaska' }],
      dataMetadata: {}
    })
    const updateFilterProp = vi.fn()
    const filter = createFileNameFilter({
      apiFilter: {
        apiEndpoint: '/api/states',
        valueSelector: 'legacy_value',
        textSelector: 'legacy_label'
      }
    })

    render(
      <FilterEditor
        config={{
          ...baseConfig,
          dashboard: { sharedFilters: [filter] }
        }}
        filter={filter}
        filterIndex={0}
        onNestedDragAreaHover={vi.fn()}
        toggleNestedQueryParameters={vi.fn()}
        updateFilterProp={updateFilterProp}
      />
    )

    await screen.findByText('Options file loaded. Choose fields below.')

    expect(screen.getByLabelText('Value Selector')).toHaveValue('legacy_value')
    expect(screen.getByLabelText('Display Text Selector')).toHaveValue('legacy_label')
    expect(screen.getByRole('option', { name: 'legacy_value' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'legacy_label' })).toBeInTheDocument()
    expect(
      screen.getAllByText('This saved field was not found in the options file. It has been preserved.')
    ).toHaveLength(2)
    expect(updateFilterProp).not.toHaveBeenCalled()
  })

  it.each([
    ['empty', [], 'The file loaded, but no fields were found.'],
    ['invalid', { state: 'Alaska' }, 'The file loaded, but it was not a valid options list.']
  ])('shows the source status and preserves config for a %s options response', async (_label, data, message) => {
    mockedFetchRemoteData.mockResolvedValue({
      data: data as any,
      dataMetadata: {}
    })
    const updateFilterProp = vi.fn()
    const filter = createFileNameFilter()

    render(
      <FilterEditor
        config={{
          ...baseConfig,
          dashboard: { sharedFilters: [filter] }
        }}
        filter={filter}
        filterIndex={0}
        onNestedDragAreaHover={vi.fn()}
        toggleNestedQueryParameters={vi.fn()}
        updateFilterProp={updateFilterProp}
      />
    )

    await screen.findByText(message)

    expect(screen.getByLabelText('Value Selector')).toHaveValue('state')
    expect(screen.getByLabelText('Display Text Selector')).toHaveValue('stateName')
    expect(updateFilterProp).not.toHaveBeenCalled()
  })

  it('updates the Force Capitalization compatibility toggle for File Name filters', () => {
    const updateFilterProp = vi.fn()

    render(
      <FilterEditor
        config={{
          ...baseConfig,
          dashboard: { sharedFilters: [createFileNameFilter()] }
        }}
        filter={createFileNameFilter()}
        filterIndex={0}
        onNestedDragAreaHover={vi.fn()}
        toggleNestedQueryParameters={vi.fn()}
        updateFilterProp={updateFilterProp}
      />
    )

    fireEvent.click(screen.getByLabelText('Force Capitalization'))

    expect(updateFilterProp).toHaveBeenCalledWith('forceFileNameCapitalization', true)
  })

  it('updates the Auto-select first option toggle for File Name filters', () => {
    const updateFilterProp = vi.fn()

    render(
      <FilterEditor
        config={{
          ...baseConfig,
          dashboard: { sharedFilters: [createFileNameFilter()] }
        }}
        filter={createFileNameFilter()}
        filterIndex={0}
        onNestedDragAreaHover={vi.fn()}
        toggleNestedQueryParameters={vi.fn()}
        updateFilterProp={updateFilterProp}
      />
    )

    fireEvent.click(screen.getByLabelText('Auto-select first option'))

    expect(updateFilterProp).toHaveBeenCalledWith('allowEmptyInitialState', true)
  })

  it('does not show unsupported Filter Style options for File Name filters', () => {
    const filter = createFileNameFilter()

    render(
      <FilterEditor
        config={{
          ...baseConfig,
          dashboard: { sharedFilters: [filter] }
        }}
        filter={filter}
        filterIndex={0}
        onNestedDragAreaHover={vi.fn()}
        toggleNestedQueryParameters={vi.fn()}
        updateFilterProp={vi.fn()}
      />
    )

    const filterStyleSelect = screen.getAllByLabelText('Filter Style')[0] as HTMLSelectElement
    const optionValues = Array.from(filterStyleSelect.options).map(option => option.value)

    expect(optionValues).not.toContain('multi-select')
    expect(optionValues).not.toContain('tab-simple')
  })

  it('does not show Force Capitalization for Query String filters', () => {
    const filter = {
      ...createFileNameFilter(),
      filterBy: 'Query String'
    }

    render(
      <FilterEditor
        config={{
          ...baseConfig,
          dashboard: { sharedFilters: [filter] }
        }}
        filter={filter}
        filterIndex={0}
        onNestedDragAreaHover={vi.fn()}
        toggleNestedQueryParameters={vi.fn()}
        updateFilterProp={vi.fn()}
      />
    )

    expect(screen.queryByLabelText('Force Capitalization')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Auto-select first option')).not.toBeInTheDocument()
  })

  it('shows File Name combobox description field and updates apiFilter.descriptionSelector', async () => {
    const updateFilterProp = vi.fn()
    const filter = createFileNameFilter({ filterStyle: 'combobox' })

    render(
      <FilterEditor
        config={{
          ...baseConfig,
          dashboard: { sharedFilters: [filter] }
        }}
        filter={filter}
        filterIndex={0}
        onNestedDragAreaHover={vi.fn()}
        toggleNestedQueryParameters={vi.fn()}
        updateFilterProp={updateFilterProp}
      />
    )

    await screen.findByText('Options file loaded. Choose fields below.')
    fireEvent.change(screen.getByLabelText('Description Field'), { target: { value: 'stateName' } })

    expect(updateFilterProp).toHaveBeenCalledWith(
      'apiFilter',
      expect.objectContaining({ descriptionSelector: 'stateName' })
    )
  })

  it('shows data-filter combobox description field only for combobox style', () => {
    const filter = {
      key: 'State',
      type: 'datafilter',
      filterStyle: 'combobox',
      showDropdown: true,
      values: ['AK', 'NY'],
      columnName: 'state',
      id: 0,
      parents: [],
      order: 'asc'
    }
    const { rerender } = render(
      <FilterEditor
        config={{ ...baseConfig, dashboard: { sharedFilters: [filter] } }}
        filter={filter as any}
        filterIndex={0}
        onNestedDragAreaHover={vi.fn()}
        toggleNestedQueryParameters={vi.fn()}
        updateFilterProp={vi.fn()}
      />
    )

    expect(screen.getAllByLabelText('Description Field').length).toBeGreaterThan(0)

    rerender(
      <FilterEditor
        config={{ ...baseConfig, dashboard: { sharedFilters: [{ ...filter, filterStyle: 'dropdown' }] } }}
        filter={{ ...filter, filterStyle: 'dropdown' } as any}
        filterIndex={0}
        onNestedDragAreaHover={vi.fn()}
        toggleNestedQueryParameters={vi.fn()}
        updateFilterProp={vi.fn()}
      />
    )

    expect(screen.queryAllByLabelText('Description Field')).toHaveLength(0)
  })
})

describe('FilterEditor implicit Query String URL filters', () => {
  it.each([
    ['omitted', undefined],
    ['blank', '']
  ])('renders Query String controls for %s filterBy URL filters', (_label, filterBy) => {
    const filter = createQueryStringFilter({ filterBy })
    if (filterBy === undefined) delete filter.filterBy

    render(
      <FilterEditor
        config={{
          ...baseConfig,
          dashboard: { sharedFilters: [filter] }
        }}
        filter={filter}
        filterIndex={0}
        onNestedDragAreaHover={vi.fn()}
        toggleNestedQueryParameters={vi.fn()}
        updateFilterProp={vi.fn()}
      />
    )

    expect(screen.getByLabelText('Query string parameter')).toBeInTheDocument()
    expect(screen.getAllByLabelText('Filter By')[0]).toHaveValue('Query String')
    expect(screen.getByText('Will apply to datasets used by selected targets')).toBeInTheDocument()
    expect(screen.getByLabelText('Create query parameters')).toBeInTheDocument()
    expect(screen.queryByLabelText('Force Capitalization')).not.toBeInTheDocument()
  })

  it('does not show API description fields for Query String filters', () => {
    const filter = createQueryStringFilter({
      filterStyle: 'combobox',
      apiFilter: {
        apiEndpoint: '/api/regions',
        valueSelector: 'region_id',
        textSelector: 'region_name',
        descriptionSelector: 'region_description',
        subgroupDescriptionSelector: 'region_sub_description'
      }
    })

    render(
      <FilterEditor
        config={{
          ...baseConfig,
          dashboard: { sharedFilters: [filter] }
        }}
        filter={filter}
        filterIndex={0}
        onNestedDragAreaHover={vi.fn()}
        toggleNestedQueryParameters={vi.fn()}
        updateFilterProp={vi.fn()}
      />
    )

    expect(screen.queryByLabelText('Description Field')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Subgroup Description Field')).not.toBeInTheDocument()
  })
})
