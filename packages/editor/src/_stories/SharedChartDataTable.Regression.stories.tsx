import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, spyOn, userEvent, waitFor, within } from 'storybook/test'
import { parseCsvWithQuotes } from '@cdc/core/helpers/parseCsvWithQuotes'
import { createPacedStoryAction, waitForEditor } from '@cdc/core/helpers/testing'
import pieConfig from '../../../chart/src/_stories/_mock/pie_with_data.json'
import CdcEditor from '../CdcEditor'
import {
  expectedSegments,
  getDataTable,
  getPieCategoryColors,
  getPieCategoryPercentages,
  getTableCategoryPercentages,
  isPieVisible,
  PIE_CSV
} from './pieRegression'

const meta: Meta<typeof CdcEditor> = {
  title: 'Regression Tests/Shared/Data Table/Chart',
  component: CdcEditor,
  parameters: { layout: 'fullscreen' },
  render: args => <CdcEditor {...args} config={structuredClone(args.config)} />
}

export default meta
type Story = StoryObj<typeof CdcEditor>

const pieData = parseCsvWithQuotes(PIE_CSV)

export const ChartTableControls: Story = {
  args: {
    config: {
      ...pieConfig,
      data: pieData,
      formattedData: pieData,
      xAxis: { ...pieConfig.xAxis, dataKey: 'Category' },
      yAxis: { ...pieConfig.yAxis, dataKey: 'Value' },
      labels: true,
      pieType: 'Donut',
      animate: true,
      table: { ...pieConfig.table, expanded: true, forceDisplay: true }
    }
  },
  play: async ({ canvasElement, step }) => {
    const canvas = within(canvasElement)
    const user = userEvent.setup()
    const interact = createPacedStoryAction(step)
    await waitForEditor(canvas)
    const accordion = await canvas.findByRole('button', {
      name: (name, element) =>
        name === 'Data Table' && element?.getAttribute('data-accordion-component') === 'AccordionItemButton'
    })
    if (accordion.getAttribute('aria-expanded') !== 'true') {
      await interact('Open the Data Table editor panel', accordion, () => user.click(accordion))
    }

    const controls = within(accordion.closest<HTMLElement>('[data-accordion-component="AccordionItem"]')!)
    const toggle = await controls.findByRole('checkbox', { name: /^Show Data Table/ })
    expect(controls.getByRole('checkbox', { name: /^Show Vertical Data/ })).toBeVisible()
    expect(controls.getByRole('checkbox', { name: /^Enable Search/ })).toBeVisible()
    expect(controls.getByRole('checkbox', { name: /^Show Download CSV Link/ })).toBeVisible()

    const tableHeading = () => canvasElement.querySelector('.data-table-heading')
    const title = controls.getByLabelText(/^Data Table Title/)
    await interact('Name the table Category percentages', title, async () => {
      await user.clear(title)
      await user.type(title, 'Category percentages')
      await waitFor(() => expect(tableHeading()).toHaveTextContent('Category percentages'))
    })

    const table = () => getDataTable(canvasElement)
    const caption = controls.getByLabelText(/^Screen Reader Description/)
    const description = 'Share of the total by category'
    await interact('Add a screen reader description', caption, async () => {
      await user.clear(caption)
      await user.type(caption, description)
      await waitFor(() => expect(table()?.querySelector('caption')).toHaveTextContent(description))
    })

    const expected = Object.fromEntries(expectedSegments.map(({ category, percentage }) => [category, percentage]))
    expect(table()).toBeVisible()
    expect(getTableCategoryPercentages(canvasElement)).toEqual(expected)
    expect(getPieCategoryPercentages(canvasElement)).toEqual(expected)
    const colors = getPieCategoryColors(canvasElement)
    expect(Object.values(colors).every(Boolean)).toBe(true)
    const assertDonutPreserved = () => {
      expect(isPieVisible(canvasElement)).toBe(true)
      expect(getPieCategoryPercentages(canvasElement)).toEqual(expected)
      expect(getPieCategoryColors(canvasElement)).toEqual(colors)
      expect(canvasElement.querySelectorAll('.pie-label--outside')).toHaveLength(expectedSegments.length)
    }

    const consoleErrors = spyOn(console, 'error')
    try {
      await interact('Hide the supporting table', toggle, async () => {
        await user.click(toggle)
        await waitFor(() => {
          expect(canvasElement.querySelector('.data-table-container')).not.toBeInTheDocument()
          assertDonutPreserved()
        })
      })
      await interact('Restore the table with the same percentages and accessible text', toggle, async () => {
        await user.click(toggle)
        await waitFor(() => {
          expect(table()).toBeVisible()
          expect(tableHeading()).toHaveTextContent('Category percentages')
          expect(table()?.querySelector('caption')).toHaveTextContent(description)
          expect(getTableCategoryPercentages(canvasElement)).toEqual(expected)
          assertDonutPreserved()
        })
      })
      expect(consoleErrors).not.toHaveBeenCalled()
    } finally {
      consoleErrors.mockRestore()
    }
  }
}
