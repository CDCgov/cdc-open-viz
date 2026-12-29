import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, userEvent, waitFor, within } from 'storybook/test'
import { waitForAbsence, waitForPresence } from '@cdc/core/helpers/testing'
import CdcEditor from '@cdc/editor/src/CdcEditor'
import customOrderDemoData from '../../../../.storybook/assets/custom-order-demo-data.csv?raw'

const meta: Meta<typeof CdcEditor> = {
  title: 'Components/Pages/Dashboard/Data Setup Integration Tests',
  component: CdcEditor
}

export default meta

type Story = StoryObj<typeof CdcEditor>

const datasetPath = '/custom-order-demo-data.csv'

export const MultiVizConfigurationWorkflow: Story = {
  args: {
    config: {}
  },
  parameters: {
    docs: {
      description: {
        story: 'Imports a live CSV and configures a dashboard row to repeat its visualizations by location.'
      }
    }
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const user = userEvent.setup()
    const originalFetch = window.fetch

    window.fetch = (input, init) => {
      const requestUrl = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
      if (new URL(requestUrl, window.location.origin).pathname === datasetPath) {
        return Promise.resolve(new Response(customOrderDemoData, { headers: { 'Content-Type': 'text/csv' } }))
      }

      return originalFetch(input, init)
    }

    try {
      await user.click(await canvas.findByRole('button', { name: 'Dashboard' }))
      await user.click(await canvas.findByText('Load from URL'))
      await user.type(canvas.getByRole('textbox', { name: 'Enter Dataset Name' }), 'Demo')
      await user.type(canvas.getByRole('textbox', { name: 'Load data from external URL' }), datasetPath)

      const alwaysLoad = canvas.getByRole<HTMLInputElement>('checkbox', { name: /Always load from URL/i })
      if (!alwaysLoad.checked) await user.click(alwaysLoad)
      expect(alwaysLoad).toBeChecked()
      await user.click(canvas.getByRole('button', { name: 'Save & Load' }))
      await user.click(await canvas.findByRole('button', { name: 'Configure your visualization' }))

      await user.click(await waitForPresence('.btn-configure-row--data', canvasElement))
      const modal = within(await canvas.findByRole('dialog', { name: 'Configure row data' }))
      const dataset = modal.getByRole('combobox', { name: 'Select a dataset' })
      await user.selectOptions(dataset, within(dataset).getByRole('option', { name: 'Demo' }))
      await waitFor(() =>
        expect(modal.getByRole('button', { name: 'Vertical - Values go down a column', pressed: true })).toBeVisible()
      )
      expect(modal.getByRole('button', { name: 'One Series', pressed: true })).toBeVisible()
      await user.click(modal.getByRole('checkbox', { name: /Configure Multiple Visualizations/i }))
      await user.selectOptions(modal.getByRole('combobox', { name: 'Multi-Visualization Column' }), 'Location')
      await user.click(modal.getByRole('button', { name: 'Continue' }))
      await waitForAbsence('.dashboard-data-designer-modal', canvasElement)

      await user.click(await waitForPresence('.btn-configure-row--data', canvasElement))
      const reopened = within(await canvas.findByRole('dialog', { name: 'Configure row data' }))
      expect(reopened.getByRole('combobox', { name: 'Select a dataset' })).toHaveDisplayValue('Demo')
      expect(reopened.getByRole('button', { name: 'One Series' })).toHaveAttribute('aria-pressed', 'true')
      expect(reopened.getByRole('checkbox', { name: /Configure Multiple Visualizations/i })).toBeChecked()
      expect(reopened.getByRole('combobox', { name: 'Multi-Visualization Column' })).toHaveValue('Location')
    } finally {
      window.fetch = originalFetch
    }
  }
}
