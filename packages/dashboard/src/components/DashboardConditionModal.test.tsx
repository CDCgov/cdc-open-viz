import React from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { DashboardContext, DashboardDispatchContext, initialState } from '../DashboardContext'
import { GlobalContext } from '@cdc/core/components/GlobalContext'
import { DashboardConditionModal } from './DashboardConditionModal'
import { DashboardConditionSummary } from './DashboardConditionSummary'
import { DashboardCondition } from '../types/ConfigRow'

vi.mock('@cdc/core/components/ui/Icon', () => ({
  default: props => <span data-testid='mock-icon' {...props} />
}))

vi.mock('@cdc/core/components/ui/Tooltip', () => {
  const Tooltip = ({ children }) => <div data-testid='tooltip'>{children}</div>
  Tooltip.Target = ({ children }) => <>{children}</>
  Tooltip.Content = ({ children }) => <>{children}</>
  return { default: Tooltip }
})

const buildConfig = () =>
  ({
    type: 'dashboard',
    dashboard: {
      sharedFilters: []
    },
    datasets: {
      'condition-data': {
        label: 'Condition data',
        data: [
          { region: 'North', status: 'visible' },
          { region: 'South', status: 'hidden' }
        ]
      }
    },
    rows: [
      {
        columns: [{ width: 12, widgets: [{ widget: 'markup-1' }] }],
        expandCollapseAllButtons: false
      }
    ],
    visualizations: {
      'markup-1': {
        uid: 'markup-1',
        type: 'markup-include',
        visualizationType: 'markup-include',
        contentEditor: {
          inlineHTML: '<p>Example</p>',
          showHeader: true,
          srcUrl: '',
          title: 'Example',
          useInlineHTML: true
        }
      }
    }
  } as any)

const buildConditionalConfig = (dashboardCondition?: DashboardCondition) =>
  ({
    ...buildConfig(),
    rows: [
      {
        columns: [
          {
            width: 12,
            widgets: [{ widget: 'markup-1', dashboardCondition }]
          }
        ],
        expandCollapseAllButtons: false
      }
    ]
  } as any)

const renderModal = () => {
  const dispatch = vi.fn()
  const toggleOverlay = vi.fn()

  render(
    <GlobalContext.Provider
      value={{
        overlay: {
          object: null,
          show: true,
          disableBgClose: false,
          actions: {
            openOverlay: vi.fn(),
            toggleOverlay
          }
        }
      }}
    >
      <DashboardContext.Provider
        value={{
          ...initialState,
          config: buildConfig(),
          outerContainerRef: vi.fn(),
          setParentConfig: vi.fn(),
          isDebug: false,
          isEditor: true,
          reloadURLData: vi.fn(),
          loadAPIFilters: vi.fn(),
          setAPIFilterDropdowns: vi.fn(),
          setAPILoading: vi.fn()
        }}
      >
        <DashboardDispatchContext.Provider value={dispatch}>
          <DashboardConditionModal rowIndex={0} columnIndex={0} />
        </DashboardDispatchContext.Provider>
      </DashboardContext.Provider>
    </GlobalContext.Provider>
  )

  return { dispatch, toggleOverlay }
}

const renderRowModal = (dashboardCondition?: DashboardCondition) => {
  const dispatch = vi.fn()
  const toggleOverlay = vi.fn()

  const { unmount } = render(
    <GlobalContext.Provider
      value={{
        overlay: {
          object: null,
          show: true,
          disableBgClose: false,
          actions: {
            openOverlay: vi.fn(),
            toggleOverlay
          }
        }
      }}
    >
      <DashboardContext.Provider
        value={{
          ...initialState,
          config: {
            ...buildConfig(),
            rows: [
              {
                columns: [{ width: 12, widgets: [{ widget: 'markup-1' }] }],
                dashboardCondition,
                expandCollapseAllButtons: false
              }
            ]
          },
          outerContainerRef: vi.fn(),
          setParentConfig: vi.fn(),
          isDebug: false,
          isEditor: true,
          reloadURLData: vi.fn(),
          loadAPIFilters: vi.fn(),
          setAPIFilterDropdowns: vi.fn(),
          setAPILoading: vi.fn()
        }}
      >
        <DashboardDispatchContext.Provider value={dispatch}>
          <DashboardConditionModal rowIndex={0} />
        </DashboardDispatchContext.Provider>
      </DashboardContext.Provider>
    </GlobalContext.Provider>
  )

  return { dispatch, toggleOverlay, unmount }
}

const renderConditionalEntryModal = (dashboardCondition?: DashboardCondition, entryIndex = 0) => {
  const dispatch = vi.fn()
  const config = buildConditionalConfig(dashboardCondition)
  if (entryIndex === 1) config.rows[0].columns[0].widgets.unshift({ widget: 'sibling' })

  const { unmount } = render(
    <GlobalContext.Provider
      value={{
        overlay: {
          object: null,
          show: true,
          disableBgClose: false,
          actions: {
            openOverlay: vi.fn(),
            toggleOverlay: vi.fn()
          }
        }
      }}
    >
      <DashboardContext.Provider
        value={{
          ...initialState,
          config,
          outerContainerRef: vi.fn(),
          setParentConfig: vi.fn(),
          isDebug: false,
          isEditor: true,
          reloadURLData: vi.fn(),
          loadAPIFilters: vi.fn(),
          setAPIFilterDropdowns: vi.fn(),
          setAPILoading: vi.fn()
        }}
      >
        <DashboardDispatchContext.Provider value={dispatch}>
          <DashboardConditionModal rowIndex={0} columnIndex={0} entryIndex={entryIndex} />
        </DashboardDispatchContext.Provider>
      </DashboardContext.Provider>
    </GlobalContext.Provider>
  )

  return { dispatch, unmount }
}

describe('DashboardConditionModal', () => {
  it('shows component-specific condition type tooltip copy and delayed field guidance', () => {
    renderModal()

    expect(screen.getByRole('combobox', { name: /Condition Type/i })).toBeInTheDocument()
    expect(screen.getByText(/Choose whether this component should appear/)).toBeInTheDocument()

    fireEvent.change(screen.getByRole('combobox', { name: /Condition Type/i }), {
      target: { value: 'columnHasAnyValue' }
    })

    expect(screen.getByRole('option', { name: 'Condition data' })).toHaveValue('condition-data')

    expect(screen.queryByText(/Select the dataset column to inspect for this condition/)).not.toBeInTheDocument()
    expect(screen.queryByText(/Choose one or more matching values from the selected column/)).not.toBeInTheDocument()
    expect(screen.queryByText('Column Values')).not.toBeInTheDocument()

    fireEvent.change(screen.getAllByRole('combobox')[1], {
      target: { value: 'condition-data' }
    })

    expect(screen.getByText(/Select the dataset column to inspect for this condition/)).toBeInTheDocument()
    expect(screen.queryByText(/Choose one or more matching values from the selected column/)).not.toBeInTheDocument()

    fireEvent.change(screen.getAllByRole('combobox')[2], { target: { value: 'region' } })

    expect(screen.getByText('Column Values')).toBeInTheDocument()
    expect(screen.getByText(/Choose one or more matching values from the selected column/)).toBeInTheDocument()
  })

  it('shows row-specific condition type tooltip copy for row editing', () => {
    renderRowModal()

    expect(screen.getByText(/Choose whether this row should appear/)).toBeInTheDocument()
    expect(screen.queryByText(/Choose whether this component should appear/)).not.toBeInTheDocument()
  })

  it('saves a hasData condition', () => {
    const { dispatch, toggleOverlay } = renderModal()

    fireEvent.change(screen.getByRole('combobox', { name: /Condition Type/i }), { target: { value: 'hasData' } })
    fireEvent.change(screen.getAllByRole('combobox')[1], {
      target: { value: 'condition-data' }
    })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    expect(dispatch).toHaveBeenCalledWith({
      type: 'UPDATE_ROW',
      payload: {
        rowIndex: 0,
        rowData: {
          columns: [
            expect.objectContaining({
              widgets: [
                expect.objectContaining({
                  widget: 'markup-1',
                  dashboardCondition: expect.objectContaining({
                    datasetKey: 'condition-data',
                    operator: 'hasData'
                  })
                })
              ]
            })
          ]
        }
      }
    })
    expect(toggleOverlay).toHaveBeenCalledWith(false)
  })

  it('saves a condition on a single visualization', () => {
    const { dispatch } = renderModal()

    fireEvent.change(screen.getByRole('combobox', { name: /Condition Type/i }), { target: { value: 'hasData' } })
    fireEvent.change(screen.getAllByRole('combobox')[1], {
      target: { value: 'condition-data' }
    })

    expect(dispatch).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    expect(dispatch).toHaveBeenCalledWith({
      type: 'UPDATE_ROW',
      payload: {
        rowIndex: 0,
        rowData: {
          columns: [
            expect.objectContaining({
              widgets: [
                expect.objectContaining({
                  widget: 'markup-1',
                  dashboardCondition: expect.objectContaining({
                    datasetKey: 'condition-data',
                    operator: 'hasData'
                  })
                })
              ]
            })
          ]
        }
      }
    })
  })

  it('keeps a single item in the array when its condition is removed', () => {
    const { dispatch } = renderConditionalEntryModal({
      id: 'existing-condition',
      datasetKey: 'condition-data',
      operator: 'hasData'
    })

    fireEvent.change(screen.getByRole('combobox', { name: /Condition Type/i }), { target: { value: '' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    expect(dispatch).toHaveBeenCalledWith({
      type: 'UPDATE_ROW',
      payload: {
        rowIndex: 0,
        rowData: {
          columns: [
            expect.objectContaining({
              widgets: [{ widget: 'markup-1' }]
            })
          ]
        }
      }
    })
  })

  it.each(['hasData', ''])('saves condition type %j on the second item without changing stack order', operator => {
    const condition: DashboardCondition = { id: 'saved-condition', datasetKey: 'condition-data', operator: 'hasNoData' }
    const { dispatch } = renderConditionalEntryModal(condition, 1)

    fireEvent.change(screen.getByRole('combobox', { name: /Condition Type/i }), { target: { value: operator } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    expect(dispatch.mock.calls[0][0].payload.rowData.columns[0].widgets).toEqual([
      { widget: 'sibling' },
      operator ? { widget: 'markup-1', dashboardCondition: { ...condition, operator } } : { widget: 'markup-1' }
    ])
  })

  it.each(['columnHasAnyValue', 'columnHasNoneOfValues'])('requires dataset, column, and values for %s', operator => {
    renderModal()

    fireEvent.change(screen.getByRole('combobox', { name: /Condition Type/i }), {
      target: { value: operator }
    })

    const saveButton = screen.getByRole('button', { name: 'Save' })
    expect(saveButton).toBeDisabled()

    fireEvent.change(screen.getAllByRole('combobox')[1], {
      target: { value: 'condition-data' }
    })
    expect(saveButton).toBeDisabled()

    fireEvent.change(screen.getAllByRole('combobox')[2], { target: { value: 'region' } })
    expect(saveButton).toBeDisabled()

    fireEvent.click(screen.getByLabelText('Expand'))
    fireEvent.click(screen.getByText('North'))

    expect(saveButton).not.toBeDisabled()
  })

  it.each(['row', 'stack item'])(
    'preserves column value settings when switching and reopening a %s condition',
    target => {
      const condition: DashboardCondition = {
        id: 'saved-condition',
        datasetKey: 'condition-data',
        operator: 'columnHasAnyValue',
        columnName: 'region',
        values: ['North']
      }
      const renderTarget = (condition: DashboardCondition) =>
        target === 'row' ? renderRowModal(condition) : renderConditionalEntryModal(condition, 1)
      const { dispatch, unmount } = renderTarget(condition)

      const conditionType = screen.getByRole('combobox', { name: /Condition Type/i })
      expect(screen.getByRole('option', { name: 'Show when column has any of these values' })).toHaveValue(
        'columnHasAnyValue'
      )
      expect(screen.getByRole('option', { name: 'Show when column has none of these values' })).toHaveValue(
        'columnHasNoneOfValues'
      )

      fireEvent.click(screen.getByLabelText('Expand'))
      fireEvent.click(screen.getByRole('option', { name: 'South' }))
      for (const operator of ['columnHasNoneOfValues', 'columnHasAnyValue', 'columnHasNoneOfValues']) {
        fireEvent.change(conditionType, { target: { value: operator } })
        expect(screen.getAllByRole('combobox')[1]).toHaveValue('condition-data')
        expect(screen.getAllByRole('combobox')[2]).toHaveValue('region')
        expect(screen.getAllByRole('button', { name: 'Remove' })).toHaveLength(2)
      }
      expect(screen.getByText(/This condition passes when no filtered row contains/)).toBeInTheDocument()

      fireEvent.click(screen.getByRole('button', { name: 'Save' }))
      const { rowData } = dispatch.mock.calls[0][0].payload
      const savedCondition =
        target === 'row' ? rowData.dashboardCondition : rowData.columns[0].widgets[1].dashboardCondition
      expect(savedCondition).toEqual({ ...condition, operator: 'columnHasNoneOfValues', values: ['North', 'South'] })

      unmount()
      renderTarget(savedCondition)
      expect(screen.getByRole('combobox', { name: /Condition Type/i })).toHaveValue('columnHasNoneOfValues')
      expect(screen.getAllByRole('combobox')[1]).toHaveValue('condition-data')
      expect(screen.getAllByRole('combobox')[2]).toHaveValue('region')
      expect(screen.getByText('North')).toBeVisible()
      expect(screen.getByText('South')).toBeVisible()
    }
  )

  it.each([
    ['columnHasAnyValue', 'any'],
    ['columnHasNoneOfValues', 'none']
  ] as const)('renders the %s comparison in the visible and accessible summary', (operator, comparison) => {
    render(
      <DashboardConditionSummary
        dashboardCondition={{ operator, columnName: 'geography', values: ['National'] }}
        rowIndex={0}
      />
    )

    const summary = `Show when geography has ${comparison} of: National`
    const button = screen.getByRole('button', { name: `Configure Dashboard Condition: ${summary}` })
    expect(button).toHaveTextContent(summary)
    expect(screen.getByText('National', { selector: 'strong' })).toBeVisible()
  })

  it('summarizes longer lists with the first three values and the remaining count', () => {
    render(
      <DashboardConditionSummary
        dashboardCondition={{
          operator: 'columnHasAnyValue',
          columnName: 'geography',
          values: ['Alabama', 'Alaska', 'Arizona', 'Arkansas', 'California']
        }}
        rowIndex={0}
      />
    )

    const summary = 'Show when geography has any of: Alabama, Alaska, Arizona +2 more'
    const button = screen.getByRole('button', { name: `Configure Dashboard Condition: ${summary}` })
    expect(button).toHaveTextContent(summary)
    expect(button).toHaveAttribute('title', summary)
    expect(screen.getByText('Alabama, Alaska, Arizona', { selector: 'strong' })).toBeVisible()
    expect(screen.queryByText(/\+2 more/, { selector: 'strong' })).not.toBeInTheDocument()
  })

  it.each([
    ['hasData', 'has data'],
    ['hasNoData', 'has no data']
  ] as const)('shows the condition dataset in the %s summary', (operator, comparison) => {
    const Wrapper = ({ children }: React.PropsWithChildren) => {
      const context = React.useContext(DashboardContext)
      return (
        <DashboardContext.Provider value={{ ...context, config: buildConfig() }}>{children}</DashboardContext.Provider>
      )
    }
    render(<DashboardConditionSummary dashboardCondition={{ operator, datasetKey: 'condition-data' }} rowIndex={0} />, {
      wrapper: Wrapper
    })

    const summary = `Show when Condition data ${comparison}`
    expect(screen.getByRole('button', { name: `Configure Dashboard Condition: ${summary}` })).toHaveTextContent(summary)
  })

  it('allows filtersIncomplete without dataset, column, or values', () => {
    const { dispatch } = renderModal()

    fireEvent.change(screen.getByRole('combobox', { name: /Condition Type/i }), {
      target: { value: 'filtersIncomplete' }
    })

    expect(screen.getByRole('option', { name: 'Show when filters are incomplete' })).toBeInTheDocument()
    expect(screen.getAllByRole('combobox')).toHaveLength(1)
    expect(screen.queryByText('Column Values')).not.toBeInTheDocument()

    const saveButton = screen.getByRole('button', { name: 'Save' })
    expect(saveButton).not.toBeDisabled()

    fireEvent.click(saveButton)

    expect(dispatch).toHaveBeenCalledWith({
      type: 'UPDATE_ROW',
      payload: {
        rowIndex: 0,
        rowData: {
          columns: [
            expect.objectContaining({
              widgets: [
                expect.objectContaining({
                  widget: 'markup-1',
                  dashboardCondition: expect.objectContaining({
                    operator: 'filtersIncomplete'
                  })
                })
              ]
            })
          ]
        }
      }
    })
    expect(dispatch.mock.calls[0][0].payload.rowData.columns[0].widgets[0].dashboardCondition).not.toHaveProperty(
      'datasetKey'
    )
  })
})
