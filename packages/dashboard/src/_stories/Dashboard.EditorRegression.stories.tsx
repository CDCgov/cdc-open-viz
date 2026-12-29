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
      const configureTab = modal.getByRole('tab', { name: 'Configure Data' })
      const originalTab = modal.getByRole('tab', { name: 'Original Data' })
      const formattedTab = modal.getByRole('tab', { name: 'Formatted Data' })
      expect(configureTab).toHaveAttribute('aria-selected', 'true')
      await user.click(formattedTab)
      await waitFor(() =>
        expect(modal.getByText('Select a dataset in Configure Data to preview its formatted rows.')).toBeVisible()
      )
      await user.keyboard('{Home}')
      expect(configureTab).toHaveFocus()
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
      const configurePanel = within(modal.getByRole('tabpanel', { name: 'Configure Data' }))
      const datasetStatus = configurePanel.getByRole('status')
      expect(datasetStatus).toHaveTextContent('Select a dataset to show the data settings.')
      expect(configurePanel.queryByRole('heading', { name: 'Data Configuration' })).not.toBeInTheDocument()
      await user.selectOptions(datasetSelect, datasetOption)
      expect(datasetSelect).toHaveValue('source')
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
      await user.click(originalTab)
      const originalRows = within(modal.getByRole('table', { name: 'Original rows' }))
      expect(originalRows.getByRole('columnheader', { name: 'Measure' })).toBeVisible()
      expect(originalRows.getByRole('cell', { name: 'Cases' })).toBeVisible()
      expect(originalRows.queryByRole('columnheader', { name: 'Cases' })).not.toBeInTheDocument()
      await user.keyboard('{ArrowLeft}')
      expect(configureTab).toHaveFocus()
      await user.click(modal.getByRole('button', { name: /^Horizontal/ }))
      await user.click(modal.getByRole('button', { name: 'Multiple Series' }))
      await user.selectOptions(modal.getByRole('combobox', { name: 'Use Measure for' }), 'seriesKey')

      const content = dialog.querySelector<HTMLElement>('.cove-modal__content')!
      const continueButton = modal.getByRole('button', { name: 'Continue' })
      expect(content.scrollHeight).toBeGreaterThan(content.clientHeight)
      await waitFor(() => {
        const bounds = dialog.getBoundingClientRect()
        expect(bounds.left).toBeGreaterThan(0)
        expect(bounds.right).toBeLessThan(window.innerWidth)
        expect(bounds.top).toBeGreaterThan(0)
        expect(bounds.bottom).toBeLessThan(window.innerHeight)
      })

      const buttonTop = continueButton.getBoundingClientRect().top
      content.scrollTop = content.scrollHeight
      expect(content.scrollTop).toBeGreaterThan(0)
      expect(continueButton.getBoundingClientRect().top).toBe(buttonTop)

      await user.click(formattedTab)
      const formattedRows = within(modal.getByRole('table', { name: 'Formatted rows' }))
      expect(formattedRows.getByRole('columnheader', { name: 'Cases' })).toBeVisible()
      expect(
        within(formattedRows.getByRole('cell', { name: 'Value' }).closest('tr')!).getByRole('cell', { name: '10' })
      ).toBeVisible()
      expect(formattedRows.queryByRole('columnheader', { name: 'Measure' })).not.toBeInTheDocument()

      await user.keyboard('{ArrowLeft}')
      expect(originalTab).toHaveFocus()
      expect(modal.getByRole('table', { name: 'Original rows' })).toBeVisible()
      await user.keyboard('{Home}')
      expect(configureTab).toHaveFocus()
      expect(modal.getByRole('combobox', { name: 'Use Measure for' })).toHaveDisplayValue('Series')
      await user.selectOptions(modal.getByRole('combobox', { name: 'Use Year for' }), 'seriesKey')
      await user.click(formattedTab)
      const updatedRows = within(modal.getByRole('table', { name: 'Formatted rows' }))
      expect(updatedRows.getByRole('columnheader', { name: '2024' })).toBeVisible()
      expect(updatedRows.queryByRole('columnheader', { name: 'Cases' })).not.toBeInTheDocument()

      if (dialogName === 'Configure row data') {
        await user.click(configureTab)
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
