import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, userEvent, waitFor, within } from 'storybook/test'
import { openAccordion, performAndAssert, waitForEditor, waitForPresence } from '@cdc/core/helpers/testing'
import CdcEditor from '@cdc/editor/src/CdcEditor'
import SharedFilterRowDeleteConfig from '../../examples/dashboard-shared-filter-row-delete-cleanup.json'

const meta: Meta<typeof CdcEditor> = {
  title: 'Components/Pages/Dashboard/Regression Editor',
  component: CdcEditor
}

export default meta
type Story = StoryObj<typeof CdcEditor>

const modalDatasetLabel = 'Dashboard dataset with a long descriptive name for chart and table configuration'
const modalDataset = {
  Year: '2024',
  Measure: 'Cases',
  Value: 10,
  ...Object.fromEntries(Array.from({ length: 12 }, (_, index) => [`Additional data column ${index + 1}`, index]))
}

const dataConfigurationDashboard = {
  ...SharedFilterRowDeleteConfig,
  dashboard: { ...SharedFilterRowDeleteConfig.dashboard, sharedFilters: [] },
  datasets: { source: { label: modalDatasetLabel, data: [modalDataset] } },
  rows: [SharedFilterRowDeleteConfig.rows[1]],
  visualizations: {
    'chart-alpha': { ...SharedFilterRowDeleteConfig.visualizations['chart-alpha'], dataKey: undefined }
  }
}

const dashboardBite = {
  type: 'data-bite',
  biteStyle: 'tp5',
  dataKey: 'shared-filter-data',
  dataColumn: 'Value',
  dataFunction: 'Pass Through',
  biteBody: 'Cases reported',
  visual: { showTitle: true, whiteBackground: false }
}
const dashboardWaffle = {
  type: 'waffle-chart',
  dataKey: 'shared-filter-data',
  dataColumn: 'Value',
  dataFunction: 'Mean (Average)',
  dataDenom: '100',
  showTitle: true,
  visual: { whiteBackground: false }
}

export const ChildEditorMatchesDashboardFlagVisibility: Story = {
  args: {
    config: {
      ...SharedFilterRowDeleteConfig,
      dashboard: { ...SharedFilterRowDeleteConfig.dashboard, sharedFilters: [] },
      rows: [
        { columns: [{ width: 12, widget: 'single-column-bite' }] },
        { columns: [{ width: 6, widget: 'multi-column-bite' }, { width: 6 }] },
        { columns: [{ width: 6 }, { width: 6, widget: 'multi-column-waffle' }] },
        { columns: [{ width: 6 }, { width: 6, widget: 'multi-column-gauge' }] }
      ],
      visualizations: {
        'single-column-bite': { ...dashboardBite, title: 'Single-column Cases' },
        'multi-column-bite': { ...dashboardBite, title: 'Multi-column Cases' },
        'multi-column-waffle': { ...dashboardWaffle, visualizationType: 'TP5 Waffle', title: 'Waffle Cases' },
        'multi-column-gauge': { ...dashboardWaffle, visualizationType: 'TP5 Gauge', title: 'Gauge Cases' }
      }
    }
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const user = userEvent.setup()
    const openWidget = async (title: string) => {
      const widget = (await canvas.findByText(title)).closest<HTMLElement>('.widget')!
      await user.click(within(widget).getByTitle('Configure Visualization'))
      return waitForPresence('.is-editor .cdc-callout__flag', canvasElement)
    }
    const back = () => user.click(canvas.getByText(/Back to dashboard settings/i))

    const biteFlag = await openWidget('Multi-column Cases')
    expect(biteFlag).not.toBeVisible()
    expect(biteFlag.parentElement?.querySelector('.cdc-callout__heading')).toHaveStyle({ paddingRight: '0px' })
    await back()
    expect(await openWidget('Single-column Cases')).toBeVisible()
    await back()
    expect(await openWidget('Waffle Cases')).not.toBeVisible()
    await back()
    expect(await openWidget('Gauge Cases')).not.toBeVisible()
  }
}

export const ConfigureWidgetWithUnfinishedDataLayout: Story = {
  args: {
    config: {
      ...dataConfigurationDashboard,
      visualizations: {
        'chart-alpha': {
          ...dataConfigurationDashboard.visualizations['chart-alpha'],
          dataKey: 'source',
          series: [],
          dataDescription: { horizontal: true, series: true }
        }
      }
    }
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const user = userEvent.setup()
    expect(await canvas.findByTitle('Configure Visualization')).toBeVisible()
    await user.click(canvas.getByTitle('Configure Visualization'))
    await waitForEditor(canvas)
    await openAccordion(canvas, 'Data Series')
    const series = within(await canvas.findByRole('combobox', { name: /^Add Data Series/ }))
    expect(series.getByRole('option', { name: 'Value' })).toBeInTheDocument()
    await user.click(canvas.getByText(/Back to dashboard settings/i))
    const wrench = await canvas.findByTitle('Configure Visualization')
    expect(wrench).toBeVisible()
    expect(within(wrench.closest<HTMLElement>('.widget-menu')!).getByTitle('Configure Data')).toBeInTheDocument()
  }
}

export const TurnOffMultipleVisualizations: Story = {
  args: {
    config: {
      ...dataConfigurationDashboard,
      rows: [
        {
          ...dataConfigurationDashboard.rows[0],
          dataKey: 'source',
          dataDescription: { horizontal: false, series: false },
          multiVizColumn: 'Measure',
          expandCollapseAllButtons: true
        }
      ]
    }
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const user = userEvent.setup()
    const open = await waitForPresence('.btn-configure-row--data', canvasElement)
    await user.click(open)
    const dialog = await canvas.findByRole('dialog', { name: 'Configure row data' })
    const modal = within(dialog)
    const checkbox = modal.getByRole('checkbox', { name: /Configure Multiple Visualizations/ })

    expect(checkbox).toBeChecked()
    const columnSelect = modal.getByRole('combobox', { name: 'Multi-Visualization Column' })
    const expandCollapse = modal.getByRole('checkbox', { name: 'Add Expand/Collapse All buttons' })
    expect(columnSelect).toHaveValue('Measure')
    expect(expandCollapse).toBeChecked()
    expect(expandCollapse.getBoundingClientRect().bottom).toBeLessThan(columnSelect.getBoundingClientRect().top)
    expandCollapse.focus()
    await user.tab()
    expect(columnSelect).toHaveFocus()

    await user.click(checkbox)
    expect(checkbox).not.toBeChecked()
    expect(modal.queryByRole('combobox', { name: 'Multi-Visualization Column' })).not.toBeInTheDocument()
    await user.click(modal.getByRole('button', { name: 'Continue' }))
    await waitFor(() => expect(dialog).not.toBeInTheDocument())

    await user.click(await waitForPresence('.btn-configure-row--data', canvasElement))
    const reopened = within(await canvas.findByRole('dialog', { name: 'Configure row data' }))
    const reopenedCheckbox = reopened.getByRole('checkbox', { name: /Configure Multiple Visualizations/ })
    expect(reopenedCheckbox).not.toBeChecked()
    expect(reopened.getByRole('combobox', { name: 'Select a dataset' })).toHaveValue('source')
    await user.click(reopenedCheckbox)
    expect(reopened.getByRole('combobox', { name: 'Multi-Visualization Column' })).toHaveValue('')
    expect(reopened.getByRole('checkbox', { name: /Add Expand\/Collapse All buttons/ })).not.toBeChecked()
  }
}

export const DataConfigurationModalFitsViewport: Story = {
  args: { config: dataConfigurationDashboard },
  parameters: {
    viewport: { options: { shortMobile: { name: 'Short mobile', styles: { width: '390px', height: '540px' } } } }
  },
  globals: { viewport: { value: 'shortMobile' } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const user = userEvent.setup()
    for (const [selector, dialogName] of [
      ['.widget-menu [title="Configure Data"]', 'Configure widget data'],
      ['.btn-configure-row--data', 'Configure row data']
    ] as const) {
      const open = await waitForPresence(selector, canvasElement)
      await user.click(open)
      const dialog = await canvas.findByRole('dialog', { name: dialogName })
      const modal = within(dialog)
      const toggle = modal.getByRole('button', { name: 'Show preview', expanded: false })
      await waitFor(() => expect(toggle).toBeVisible())
      expect(toggle).toHaveTextContent('Show preview')
      const close = dialog.querySelector<HTMLElement>('.cove-modal--close')!
      const toggleBounds = toggle.getBoundingClientRect()
      const closeBounds = close.getBoundingClientRect()
      expect(toggleBounds.right).toBeLessThan(closeBounds.left)
      expect(toggleBounds.top + toggleBounds.height / 2).toBeCloseTo(closeBounds.top + closeBounds.height / 2)
      const datasetSelect = modal.getByRole('combobox', { name: 'Select a dataset' })
      if (dialogName === 'Configure widget data') {
        const applyToRow = modal.getByRole('checkbox', { name: 'Apply to row' })
        expect(applyToRow).toBeVisible()
        expect(applyToRow).not.toBeChecked()
        expect(applyToRow).toHaveAccessibleDescription(/every widget in this row/)
        expect(modal.getByText(/Use the same data settings for every widget/)).toBeVisible()
        datasetSelect.focus()
        await user.tab()
        expect(applyToRow).toHaveFocus()
      }
      const datasetOption = within(datasetSelect).getByRole('option', { name: modalDatasetLabel })
      const settings = dialog.querySelector<HTMLElement>('.dashboard-data-designer-modal__settings')!
      const configurePanel = within(settings)
      const datasetStatus = configurePanel.getByRole('status')
      expect(datasetStatus).toHaveTextContent('Select a dataset to show the data settings.')
      expect(configurePanel.queryByRole('heading', { name: 'Data Configuration' })).not.toBeInTheDocument()
      await user.selectOptions(datasetSelect, datasetOption)
      expect(datasetSelect).toHaveValue('source')
      const verticalDefault = configurePanel.getByRole('button', { name: /^Vertical/, pressed: true })
      expect(verticalDefault.querySelector('.cove-data-designer__choice-check')).toBeVisible()
      expect(configurePanel.getByRole('button', { name: 'One Series', pressed: true })).toBeVisible()
      const alert = configurePanel.getByRole('alert')
      expect(alert).toHaveTextContent(
        'COVE assumes your data is Vertical with One Series. If your data is arranged differently, update the settings below.'
      )
      expect(getComputedStyle(alert).backgroundColor).toBe('rgb(237, 249, 255)')
      expect(getComputedStyle(alert).color).toBe('rgb(0, 94, 170)')
      expect(modal.getByRole('button', { name: 'Continue' })).toBeEnabled()
      expect(datasetStatus).toHaveTextContent(
        dialogName === 'Configure row data'
          ? 'Data layout and row-wide settings are available below.'
          : 'Data layout settings for this widget are available below.'
      )
      expect(configurePanel.getByRole('heading', { name: 'Data Configuration' })).toBeVisible()
      await user.selectOptions(datasetSelect, '')
      expect(datasetSelect).toHaveValue('')
      expect(datasetStatus).toHaveTextContent('Select a dataset to show the data settings.')
      expect(configurePanel.queryByRole('heading', { name: 'Data Configuration' })).not.toBeInTheDocument()
      await user.selectOptions(datasetSelect, datasetOption)
      await user.click(toggle)
      expect(toggle).toHaveAccessibleName('Hide preview')
      expect(datasetSelect).not.toBeVisible()
      const preview = modal.getByRole('complementary', { name: 'Data preview panel' })
      expect(preview.getBoundingClientRect().left).toBeCloseTo(settings.getBoundingClientRect().left)
      const previewTab = within(preview).getByRole('tab', { name: 'Data Preview', selected: true })
      const comparisonTab = within(preview).getByRole('tab', { name: 'Data Comparison' })
      const descriptionTab = within(preview).getByRole('tab', { name: 'Data Description' })
      const previewPanel = within(modal.getByRole('tabpanel', { name: 'Data Preview' }))
      expect(previewPanel.getByText(/Browse and search the original data/)).toBeVisible()
      const originalRows = within(modal.getByRole('table', { name: 'Original rows' }))
      expect(originalRows.getByRole('columnheader', { name: 'Measure' })).toBeVisible()
      expect(originalRows.getByRole('cell', { name: 'Cases' })).toBeVisible()
      expect(originalRows.queryByRole('columnheader', { name: 'Cases' })).not.toBeInTheDocument()
      await user.click(descriptionTab)
      const description = within(modal.getByRole('tabpanel', { name: 'Data Description' }))
      expect(description.getByText(/Review your layout selections/)).toBeVisible()
      const summaryRegion = description.getByRole('region', { name: 'Column summary' })
      const summary = within(summaryRegion)
      expect(summary.getByRole('table', { name: 'Column summary' })).toBeVisible()
      expect(summaryRegion.scrollWidth).toBeGreaterThan(summaryRegion.clientWidth)
      const columnHeader = summary.getByRole('columnheader', { name: 'Column' })
      const lastHeader = summary.getByRole('columnheader', { name: 'Max' })
      const columnLeft = columnHeader.getBoundingClientRect().left
      summaryRegion.scrollLeft = summaryRegion.scrollWidth
      expect(summaryRegion.scrollLeft).toBeGreaterThan(0)
      expect(Math.abs(columnHeader.getBoundingClientRect().left - columnLeft)).toBeLessThanOrEqual(1)
      expect(lastHeader.getBoundingClientRect().right).toBeLessThanOrEqual(
        summaryRegion.getBoundingClientRect().right + 1
      )
      const longColumn = summary.getByRole('rowheader', { name: 'Additional data column 12' })
      expect(getComputedStyle(longColumn).whiteSpace).toBe('normal')
      expect(description.getByText(/1 row × 15 columns/)).toBeVisible()
      expect(description.getByText('Vertical')).toBeVisible()
      expect(description.getByText('One Series')).toBeVisible()

      await user.click(toggle)
      await user.click(modal.getByRole('button', { name: /^Horizontal/ }))
      expect(configurePanel.queryByRole('alert')).not.toBeInTheDocument()
      await user.click(modal.getByRole('button', { name: 'Multiple Series' }))
      await user.selectOptions(modal.getByRole('combobox', { name: 'Use Measure for' }), 'seriesKey')

      const continueButton = modal.getByRole('button', { name: 'Continue' })
      expect(settings.scrollHeight).toBeGreaterThan(settings.clientHeight)
      await waitFor(() => {
        const bounds = dialog.getBoundingClientRect()
        expect(bounds.left).toBeGreaterThan(0)
        expect(bounds.right).toBeLessThan(window.innerWidth)
        expect(bounds.top).toBeGreaterThan(0)
        expect(bounds.bottom).toBeLessThan(window.innerHeight)
      })

      const buttonTop = continueButton.getBoundingClientRect().top
      settings.scrollTop = settings.scrollHeight
      expect(settings.scrollTop).toBeGreaterThan(0)
      expect(continueButton.getBoundingClientRect().top).toBe(buttonTop)

      await user.click(toggle)
      expect(descriptionTab).toHaveAttribute('aria-selected', 'true')
      expect(description.getByText('Horizontal')).toBeVisible()
      expect(description.getByText('Multiple Series')).toBeVisible()
      await user.click(comparisonTab)
      const comparison = within(modal.getByRole('tabpanel', { name: 'Data Comparison' }))
      expect(comparison.getByText(/Compare original rows with the formatted result/)).toBeVisible()
      expect(comparison.getByRole('table', { name: 'Original rows' })).toBeVisible()
      const formattedRows = within(comparison.getByRole('table', { name: 'Formatted rows' }))
      expect(formattedRows.getByRole('columnheader', { name: 'Cases' })).toBeVisible()
      expect(
        within(formattedRows.getByRole('cell', { name: 'Value' }).closest('tr')!).getByRole('cell', { name: '10' })
      ).toBeVisible()
      expect(formattedRows.queryByRole('columnheader', { name: 'Measure' })).not.toBeInTheDocument()

      await user.keyboard('{ArrowLeft}')
      expect(previewTab).toHaveFocus()
      expect(modal.getByRole('table', { name: 'Original rows' })).toBeVisible()
      await user.keyboard('{ArrowRight}')
      expect(comparisonTab).toHaveFocus()
      await user.keyboard('{Escape}')
      expect(toggle).toHaveFocus()
      expect(toggle).toHaveAccessibleName('Show preview')
      expect(modal.getByRole('combobox', { name: 'Use Measure for' })).toHaveDisplayValue('Series')
      await user.selectOptions(modal.getByRole('combobox', { name: 'Use Year for' }), 'seriesKey')
      await user.click(toggle)
      const updatedRows = within(comparison.getByRole('table', { name: 'Formatted rows' }))
      expect(updatedRows.getByRole('columnheader', { name: '2024' })).toBeVisible()
      expect(updatedRows.queryByRole('columnheader', { name: 'Cases' })).not.toBeInTheDocument()
      await user.click(toggle)

      if (dialogName === 'Configure row data') {
        const multipleVisualizations = modal.getByRole('checkbox', { name: /Configure Multiple Visualizations/ })
        expect(multipleVisualizations).not.toBeChecked()
        multipleVisualizations.focus()
        await user.keyboard(' ')
        expect(multipleVisualizations).toBeChecked()
        const columnSelect = modal.getByRole('combobox', { name: 'Multi-Visualization Column' })
        await user.selectOptions(columnSelect, 'Measure')
        expect(columnSelect).toHaveValue('Measure')
      }
      await user.click(modal.getByRole('button', { name: 'Continue' }))
      await waitFor(() => expect(canvas.queryByRole('dialog', { name: dialogName })).not.toBeInTheDocument())
    }
  }
}

export const DataConfigurationModalSplitView: Story = {
  args: {
    config: {
      ...dataConfigurationDashboard,
      datasets: {
        source: {
          label: modalDatasetLabel,
          data: Array.from({ length: 27 }, (_, index) => ({
            Measure: `Measure ${String(index + 1).padStart(2, '0')}`,
            Value: index + 1
          }))
        }
      }
    }
  },
  parameters: {
    viewport: { options: { wide: { name: 'Wide', styles: { width: '1200px', height: '800px' } } } }
  },
  globals: { viewport: { value: 'wide' } },
  play: async ({ canvasElement }) => {
    const user = userEvent.setup()
    await user.click(await waitForPresence('.widget-menu [title="Configure Data"]', canvasElement))
    const dialog = await within(canvasElement).findByRole('dialog', { name: 'Configure widget data' })
    const modal = within(dialog)
    await user.selectOptions(modal.getByRole('combobox', { name: 'Select a dataset' }), 'source')

    const defaultsAlert = await modal.findByRole('alert')
    await waitFor(() => expect(defaultsAlert).toBeVisible())
    const alertIcon = defaultsAlert.querySelector('.cove-alert__content .cove-icon')!.getBoundingClientRect()
    const alertText = defaultsAlert.querySelector('.cove-alert__text')!.getBoundingClientRect()
    expect(alertIcon.top + alertIcon.height / 2).toBeCloseTo(alertText.top + alertText.height / 2)
    const dismissAlert = within(defaultsAlert).getByRole('button', { name: 'Dismiss alert' })
    dismissAlert.focus()
    await user.keyboard('{Enter}')
    expect(defaultsAlert).not.toBeInTheDocument()
    expect(modal.getByRole('button', { name: /^Vertical/, pressed: true })).toBeVisible()
    expect(modal.getByRole('button', { name: 'One Series', pressed: true })).toBeVisible()

    const settings = dialog.querySelector<HTMLElement>('.dashboard-data-designer-modal__settings')!
    const preview = dialog.querySelector<HTMLElement>('.dashboard-data-designer-modal__preview')!
    const fullSettingsWidth = settings.getBoundingClientRect().width
    const toggle = modal.getByRole('button', { name: 'Show preview', expanded: false })
    await user.click(toggle)
    await waitFor(() => expect(modal.getByRole('tablist', { name: 'Data preview display' })).toBeVisible())
    expect(preview.getBoundingClientRect().top).toBe(settings.getBoundingClientRect().top)
    expect(preview.getBoundingClientRect().left).toBeCloseTo(settings.getBoundingClientRect().right)
    expect(settings.getBoundingClientRect().width).toBeCloseTo(fullSettingsWidth / 2)
    await waitFor(() => expect(modal.getByRole('table', { name: 'Original rows' })).toBeVisible())
    const previewTable = modal.getByRole('table', { name: 'Original rows' })
    const originalRows = within(previewTable)
    const paginationNav = modal.getByRole('navigation', { name: 'Data preview pagination' })
    const tableViewport = modal.getByRole('region', { name: 'Preview table' })
    expect(getComputedStyle(previewTable).tableLayout).toBe('auto')
    expect(getComputedStyle(tableViewport).overflowX).toBe('auto')
    expect(
      paginationNav.getBoundingClientRect().top - tableViewport.getBoundingClientRect().bottom
    ).toBeGreaterThanOrEqual(12)
    const pagination = within(paginationNav)
    const previousPage = pagination.getByRole('button', { name: 'Previous Page' })
    const nextPage = pagination.getByRole('button', { name: 'Next Page' })
    expect(pagination.getByText('Page 1 of 2')).toBeVisible()
    expect(previousPage).toBeDisabled()
    expect(originalRows.getByRole('cell', { name: 'Measure 01' })).toBeVisible()
    expect(originalRows.queryByRole('cell', { name: 'Measure 27' })).not.toBeInTheDocument()

    await user.click(nextPage)
    expect(pagination.getByText('Page 2 of 2')).toBeVisible()
    expect(originalRows.getByRole('cell', { name: 'Measure 27' })).toBeVisible()
    expect(nextPage).toBeDisabled()
    await user.click(previousPage)
    const measureHeader = originalRows.getByRole('columnheader', { name: 'Measure' })
    const sortButton = within(measureHeader).getByRole('button', { name: 'Measure' })
    tableViewport.focus()
    await user.tab()
    expect(sortButton).toHaveFocus()
    await user.keyboard('{Enter}')
    expect(measureHeader).toHaveAttribute('aria-sort', 'ascending')
    expect(sortButton.querySelector('.sort-icon .up.active')).toBeVisible()
    await user.keyboard(' ')
    expect(measureHeader).toHaveAttribute('aria-sort', 'descending')
    expect(sortButton.querySelector('.sort-icon .down.active')).toBeVisible()
    expect(originalRows.getByRole('cell', { name: 'Measure 27' })).toBeVisible()
    expect(originalRows.queryByRole('cell', { name: 'Measure 01' })).not.toBeInTheDocument()
    await user.click(sortButton)
    expect(measureHeader).not.toHaveAttribute('aria-sort')

    const search = modal.getByRole('searchbox', { name: 'Filter preview data' })
    await user.type(search, 'Measure 27')
    expect(await originalRows.findByRole('cell', { name: 'Measure 27' })).toBeVisible()
    expect(originalRows.queryByRole('cell', { name: 'Measure 01' })).not.toBeInTheDocument()
    expect(pagination.getByText('Page 1 of 1')).toBeVisible()

    await user.clear(search)
    await user.type(search, 'unmatched value')
    expect(await modal.findByText('No matching rows')).toBeVisible()
    expect(modal.queryByRole('navigation', { name: 'Data preview pagination' })).not.toBeInTheDocument()
    await user.clear(search)
    expect(await modal.findByText('Page 1 of 2')).toBeVisible()
    expect(modal.queryByText('No matching rows')).not.toBeInTheDocument()

    await user.click(modal.getByRole('tab', { name: 'Data Comparison' }))
    expect(modal.getByRole('heading', { name: 'Data Configuration' })).toBeVisible()
    expect(modal.getByRole('table', { name: 'Formatted rows' })).toBeVisible()

    await user.click(toggle)
    expect(toggle).toHaveAccessibleName('Show preview')
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(modal.queryByRole('tablist', { name: 'Data preview display' })).not.toBeInTheDocument()
    expect(preview).not.toBeVisible()
    expect(settings.getBoundingClientRect().width).toBeCloseTo(fullSettingsWidth)
    expect(modal.getByRole('combobox', { name: 'Select a dataset' })).toHaveValue('source')

    expect(toggle).toHaveFocus()
    await user.keyboard('{Enter}')
    expect(toggle).toHaveTextContent('Hide preview')
    expect(modal.getByRole('tab', { name: 'Data Comparison', selected: true })).toBeVisible()
    expect(modal.getByRole('table', { name: 'Formatted rows' })).toBeVisible()

    const datasetSelect = modal.getByRole('combobox', { name: 'Select a dataset' })
    await user.selectOptions(datasetSelect, '')
    const comparison = within(modal.getByRole('tabpanel', { name: 'Data Comparison' }))
    expect(comparison.getByText('Select a dataset to preview its data.')).toBeVisible()
    await user.selectOptions(datasetSelect, 'source')
    expect(comparison.getByRole('table', { name: 'Formatted rows' })).toBeVisible()
  }
}

export const Delete_Rows_With_Stale_Shared_Filter_Targets: Story = {
  args: {
    config: SharedFilterRowDeleteConfig
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const user = userEvent.setup()

    await waitForPresence('.builder-row', canvasElement)

    const getState = () => ({
      rowCount: canvasElement.querySelectorAll('.builder-row').length,
      deleteButtonCount: canvasElement.querySelectorAll('[title="Delete Row"]').length,
      hasFiltersRow: (canvasElement.textContent || '').includes('dashboard-filters'),
      hasRowA: (canvasElement.textContent || '').includes('Row A'),
      hasRowB: (canvasElement.textContent || '').includes('Row B'),
      hasRowC: (canvasElement.textContent || '').includes('Row C'),
      noDataVisible: (canvasElement.textContent || '').includes('No Data Available'),
      crashTextVisible: (canvasElement.textContent || '').includes('Cannot read properties of undefined')
    })

    const initialState = getState()
    expect(initialState.rowCount).toBe(4)
    expect(initialState.deleteButtonCount).toBe(4)
    expect(initialState.hasRowA).toBe(true)
    expect(initialState.hasRowB).toBe(true)
    expect(initialState.hasRowC).toBe(true)
    expect(initialState.noDataVisible).toBe(false)
    expect(initialState.crashTextVisible).toBe(false)

    await performAndAssert(
      'Delete one shared-filter row without crashing',
      getState,
      async () => await user.click(canvas.getAllByTitle('Delete Row')[1]),
      (_before, after) =>
        after.rowCount === 3 &&
        after.deleteButtonCount === 3 &&
        !after.hasRowA &&
        after.hasRowB &&
        after.hasRowC &&
        !after.noDataVisible &&
        !after.crashTextVisible
    )

    await performAndAssert(
      'Delete another shared-filter row after indices shift',
      getState,
      async () => await user.click(canvas.getAllByTitle('Delete Row')[2]),
      (_before, after) =>
        after.rowCount === 2 &&
        after.deleteButtonCount === 2 &&
        after.hasRowB &&
        !after.hasRowC &&
        !after.noDataVisible &&
        !after.crashTextVisible
    )
  }
}
