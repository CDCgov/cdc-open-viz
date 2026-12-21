import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, userEvent, waitFor, within } from 'storybook/test'
import { createPacedStoryAction, waitForEditor, waitForPresence } from '@cdc/core/helpers/testing'
import worldConfig from '../../../map/examples/gallery/world.json'
import CdcEditor from '../CdcEditor'
import { addVisualizationFilter, openFilterStoryPanel } from './regressionFilters'

const meta: Meta<typeof CdcEditor> = {
  title: 'Regression Tests/Shared/Filters/Map',
  component: CdcEditor,
  parameters: { layout: 'fullscreen' },
  render: args => <CdcEditor {...args} config={structuredClone(args.config)} />
}

export default meta
type Story = StoryObj<typeof CdcEditor>

// Authored defaults, table rows, tooltip details, and unified legend from MAP-003.
export const WorldCountryFilterDetails: Story = {
  args: {
    config: {
      ...worldConfig,
      formattedData: worldConfig.data,
      filters: [],
      filterBehavior: 'Filter Change',
      table: { forceDisplay: true, expanded: true, collapsible: false },
      columns: {
        ...worldConfig.columns,
        primary: { ...worldConfig.columns.primary, label: 'Rate' },
        additionalColumn1: { ...worldConfig.columns.additionalColumn1, tooltip: true }
      },
      legend: {
        ...worldConfig.legend,
        unified: true,
        specialClasses: [{ key: 'Category', value: 'Category 5', label: 'Special Category 5' }]
      }
    }
  },
  play: async ({ canvasElement, step }) => {
    const canvas = within(canvasElement)
    const user = userEvent.setup()
    const interact = createPacedStoryAction(step)
    await waitForEditor(canvas)
    const table = () => canvasElement.querySelector<HTMLElement>('.data-table-container table.data-table')!
    const legendText = () => canvas.getByLabelText('Map Legend').textContent
    await waitForPresence('.data-table-container table.data-table', canvasElement)
    await waitFor(() => {
      expect(within(table()).getByText('Canada')).toBeVisible()
      expect(within(table()).getByText('Argentina')).toBeVisible()
      expect(legendText()?.replace(/\s+/g, '')).toContain('SpecialCategory5')
    })
    const unifiedLegendText = legendText()

    await openFilterStoryPanel(canvas, user, interact, 'Filters')
    const { row, column } = await addVisualizationFilter(canvas, user, interact)
    await interact('Choose the Country column', column, () => user.selectOptions(column, 'Country'))
    const label = within(row).getByLabelText('Label')
    await interact('Label the filter Country', label, () => user.type(label, 'Country'))
    const defaultValueLabel = await within(row).findByText('Filter Default Value (Country)', { selector: 'label span' })
    const defaultValue = within(defaultValueLabel.closest('label')!).getByRole('combobox')
    await interact('Default the filter to Canada', defaultValue, () => user.selectOptions(defaultValue, 'Canada'))
    expect(within(row).getByLabelText('Show Filter')).toBeChecked()
    const runtimeFilter = await canvas.findByLabelText('Filter by Country')

    const verifyCountry = async (country: string, excluded: string, code: string, rate: string, category: string) => {
      await waitFor(() => {
        expect(runtimeFilter).toHaveValue(country)
        const matchedRow = within(table()).getByText(country).closest('tr')
        expect(matchedRow).toHaveTextContent(rate)
        expect(matchedRow).toHaveTextContent(category)
        expect(within(table()).queryByText(excluded)).not.toBeInTheDocument()
        expect(legendText()).toBe(unifiedLegendText)
      })
      const path = canvasElement.querySelector<SVGPathElement>(`path[data-country-code="${code}"]`)!
      await interact(`Show ${country} map details`, path, async () => {
        await user.hover(path.parentElement!)
        await waitFor(() => {
          const tooltip = canvasElement.querySelector('.tooltip-test')
          expect(tooltip).toBeVisible()
          expect(tooltip).toHaveTextContent(country)
          expect(tooltip).toHaveTextContent(`Rate: ${rate}`)
          expect(tooltip).toHaveTextContent(`Category: ${category}`)
        })
      })
      await user.unhover(path.parentElement!)
      return path
    }

    await verifyCountry('Canada', 'Argentina', 'CAN', '89', 'Category 3')
    await interact('Switch the map to Argentina', runtimeFilter, () => user.selectOptions(runtimeFilter, 'Argentina'))
    const argentina = await verifyCountry('Argentina', 'Canada', 'ARG', '23', 'Special Category 5')
    const specialClass = canvas.getByRole('button', { name: /Legend item Special Category 5/ })
    const swatch = specialClass.querySelector('.legend-item')
    expect(swatch).toBeInTheDocument()
    await waitFor(() => expect(getComputedStyle(argentina).fill).toBe(getComputedStyle(swatch!).backgroundColor))
  }
}
