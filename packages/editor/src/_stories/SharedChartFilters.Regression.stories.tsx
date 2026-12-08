import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, userEvent, waitFor, within } from 'storybook/test'
import { csvParse } from 'd3'
import { createPacedStoryAction, openAccordion, performAndAssert, waitForEditor } from '@cdc/core/helpers/testing'
import pieConfig from '../../../chart/src/_stories/_mock/pie_with_data.json'
import sparklineConfig from '../../../chart/examples/sparkline.json'
import CdcEditor from '../CdcEditor'
import { addVisualizationFilter, openFilterStoryPanel } from './regressionFilters'
import {
  PIE_CSV,
  expectedSegments,
  getRenderedCategories,
  getDataTable,
  getPieCategoryPercentages,
  getTableCategoryPercentages,
  getPieCategoryColors,
  isPieVisible
} from './pieRegression'
import { SPARKLINE_CSV, getSparklineState } from './sparklineRegression'

const meta: Meta<typeof CdcEditor> = {
  title: 'Regression Tests/Shared Scripts/Filters/Chart',
  component: CdcEditor,
  parameters: { layout: 'fullscreen' },
  render: args => <CdcEditor {...args} config={structuredClone(args.config)} />
}

export default meta
type Story = StoryObj<typeof CdcEditor>

const chartData = [
  { Race: 'Alpha', 'Age-adjusted rate': '40' },
  { Race: 'Beta', 'Age-adjusted rate': '60' }
]

// The shared chart Filters panel lifecycle previously exercised in BUMP-001.
export const RuntimeFilter: Story = {
  args: {
    config: { ...pieConfig, data: chartData, formattedData: chartData, filters: [], filterBehavior: 'Filter Change' }
  },
  play: async ({ canvasElement, step }) => {
    const canvas = within(canvasElement)
    const user = userEvent.setup()
    const interact = createPacedStoryAction(step)
    await waitForEditor(canvas)

    const tableRows = () =>
      Array.from(canvasElement.querySelectorAll('.data-table-container table.data-table tbody tr'), row =>
        row.querySelector('td')?.textContent?.trim()
      )
    await waitFor(() => expect(tableRows()).toEqual(['Alpha', 'Beta']))
    expect(canvas.queryByRole('combobox', { name: 'Filter by Group' })).not.toBeInTheDocument()
    const filters = canvas.getByRole('button', { name: 'Filters', exact: true })
    if (filters.getAttribute('aria-expanded') !== 'true') {
      await interact('Open the Filters panel', filters, () => openAccordion(canvas, '^Filters$'))
    }
    await waitFor(() => {
      expect(canvas.getByLabelText(/^Filter Behavior/)).toBeVisible()
      expect(canvas.getByLabelText(/^Filter intro text/)).toBeVisible()
    })

    const { row, column } = await addVisualizationFilter(canvas, user, interact)
    const controls = within(row)
    for (const label of ['Filter Style', 'Label', 'Note', 'Filter Order']) {
      expect(controls.getByLabelText(new RegExp(`^${label}`))).toBeVisible()
    }
    expect(
      within(controls.getByLabelText('Filter Order')).getByRole('option', { name: 'Order By Data Column' })
    ).toHaveValue('column')
    await interact('Choose the Race column', column, () => user.selectOptions(column, 'Race'))
    const label = controls.getByLabelText('Label')
    await interact('Label the runtime filter Group', label, () => user.type(label, 'Group'))
    const runtimeFilter = await canvas.findByRole<HTMLSelectElement>('combobox', { name: 'Filter by Group' })
    expect(runtimeFilter).toBeVisible()
    expect(Array.from(runtimeFilter.options, option => option.value)).toEqual(['Alpha', 'Beta'])
    expect(runtimeFilter).toHaveValue('Alpha')
    await waitFor(() => expect(tableRows()).toEqual(['Alpha']))

    await interact('Filter the visualization to Beta', runtimeFilter, async () => {
      await user.selectOptions(runtimeFilter, 'Beta')
      await waitFor(() => expect(tableRows()).toEqual(['Beta']))
    })

    const remove = controls.getByRole('button', { name: 'Remove', exact: true })
    await interact('Remove the filter and restore all rows', remove, async () => {
      await user.click(remove)
      await waitFor(() => {
        expect(row).not.toBeInTheDocument()
        expect(runtimeFilter).not.toBeInTheDocument()
        expect(tableRows()).toEqual(['Alpha', 'Beta'])
      })
    })
  }
}

const normalize = (value: string | null | undefined) => value?.replace(/\s+/g, ' ').trim() || ''

const pasteText = async (user: ReturnType<typeof userEvent.setup>, input: HTMLElement, value: string) => {
  await user.clear(input)
  await user.click(input)
  await user.paste(value)
}

const sparklineData = [...csvParse(SPARKLINE_CSV)]

const pieData = [...csvParse(PIE_CSV)]
const pieFilterConfig = {
  ...pieConfig,
  data: pieData,
  formattedData: pieData,
  filters: [],
  labels: true,
  pieType: 'Regular',
  xAxis: { ...pieConfig.xAxis, dataKey: 'Category' },
  yAxis: { ...pieConfig.yAxis, dataKey: 'Value' }
}

const verifyPieFilter: NonNullable<Story['play']> = async ({ canvasElement, step, args }) => {
  const canvas = within(canvasElement)
  const user = userEvent.setup()
  const interact = createPacedStoryAction(step)
  const donut = args.config.pieType === 'Donut'
  await waitForEditor(canvas)
  const expectedPercentages = Object.fromEntries(
    expectedSegments.map(({ category, percentage }) => [category, percentage])
  )
  const outsideLabels = () => canvasElement.querySelectorAll('.pie-label--outside').length
  await waitFor(() => {
    expect(getPieCategoryPercentages(canvasElement)).toEqual(expectedPercentages)
    expect(getTableCategoryPercentages(canvasElement)).toEqual(expectedPercentages)
    if (donut) expect(outsideLabels()).toBe(4)
  })
  const colors = getPieCategoryColors(canvasElement)

  const expectCategory = (category: string) =>
    waitFor(() => {
      expect(getRenderedCategories(canvasElement)).toEqual([category])
      expect(getPieCategoryPercentages(canvasElement)).toEqual({ [category]: '100%' })
      expect(getTableCategoryPercentages(canvasElement)).toEqual({ [category]: '100%' })
      const legend = canvasElement.querySelector('.legend-container')
      expect(legend).toHaveTextContent(category)
      for (const segment of expectedSegments) {
        if (segment.category !== category) expect(legend).not.toHaveTextContent(segment.category)
      }
      expect(isPieVisible(canvasElement)).toBe(true)
      if (donut) expect(outsideLabels()).toBe(1)
    })

  await openFilterStoryPanel(canvas, user, interact, 'Filters')
  const { row, column } = await addVisualizationFilter(canvas, user, interact)
  await interact('Filter by Category and show Alpha', column, async () => {
    await user.selectOptions(column, 'Category')
    await expectCategory('Alpha')
  })
  const defaultValue = within(row).getByLabelText(/^Filter Default Value \(Category\)/)
  await interact('Set the default category to Beta', defaultValue, async () => {
    await user.selectOptions(defaultValue, 'Beta')
    await expectCategory('Beta')
  })
  const remove = within(row).getByRole('button', { name: 'Remove', exact: true })
  await interact('Restore all four categories', remove, async () => {
    await user.click(remove)
    await waitFor(() => {
      expect(getRenderedCategories(canvasElement)).toEqual(expectedSegments.map(({ category }) => category))
      expect(getPieCategoryColors(canvasElement)).toEqual(colors)
      expect(getPieCategoryPercentages(canvasElement)).toEqual(expectedPercentages)
      expect(getTableCategoryPercentages(canvasElement)).toEqual(expectedPercentages)
      for (const { category } of expectedSegments) {
        expect(canvasElement.querySelector('.legend-container')).toHaveTextContent(category)
      }
      expect(isPieVisible(canvasElement)).toBe(true)
      if (donut) expect(outsideLabels()).toBe(4)
    })
  })
}

// Category filtering from PIE-001.
export const PieFilters: Story = {
  args: { config: pieFilterConfig },
  play: verifyPieFilter
}

export const AnimatedDonutFilters: Story = {
  args: { config: { ...pieFilterConfig, pieType: 'Donut', animate: true } },
  play: verifyPieFilter
}

// Date and series-color coverage from SPARK-001.
export const SparklineFilters: Story = {
  args: {
    config: {
      ...sparklineConfig,
      title: 'Outreach Trend',
      data: sparklineData,
      formattedData: sparklineData,
      dataDescription: { horizontal: false, series: false },
      filters: [],
      series: [{ dataKey: 'Outreach Participants', type: 'Spark Line', axis: 'Left', tooltip: true }],
      xAxis: { ...sparklineConfig.xAxis, dataKey: 'Time Period', dateDisplayFormat: '%m/%d/%Y' }
    }
  },
  play: async ({ canvasElement, step }) => {
    const canvas = within(canvasElement)
    const user = userEvent.setup()
    const interact = createPacedStoryAction(step)
    await waitForEditor(canvas)
    await waitFor(() => expect(getSparklineState(canvasElement).ticks).toEqual(['01/01/2016', '06/01/2016']))
    const baselineState = getSparklineState(canvasElement)

    // Filters: exact HTML, A/B data geometry, endpoint dates, and series color stability.
    await openFilterStoryPanel(canvas, user, interact, 'Filters')
    const { row: filterRow, column: filterColumn } = await addVisualizationFilter(canvas, user, interact)
    await performAndAssert(
      'Group filter defaults to A with exact dates, changed geometry, and stable colors',
      () => getSparklineState(canvasElement),
      () => interact('Choose the Group column', filterColumn, () => user.selectOptions(filterColumn, 'Group')),
      (before, after) =>
        before.path === baselineState.path &&
        after.path !== baselineState.path &&
        after.path.match(/^M.+L/) !== null &&
        after.pointCount === 3 &&
        after.ticks[0] === '01/01/2016' &&
        after.ticks[1] === '05/01/2016' &&
        after.stroke === baselineState.stroke &&
        after.arrowFill === baselineState.arrowFill &&
        after.arrowFill === after.stroke
    )

    const intro = canvas.getByLabelText(/^Filter intro text/, { selector: 'textarea' })
    await interact('Add the filter introduction', intro, () =>
      pasteText(user, intro, '<strong>Choose a group</strong>')
    )
    const note = within(filterRow).getByLabelText(/^Note/, { selector: 'textarea' })
    await interact('Add the group filter note', note, () => pasteText(user, note, '<em>Alternating months</em>'))
    await waitFor(() => {
      const filterIntro = canvasElement.querySelector<HTMLElement>('.filters-section__intro-text.cove-prose')
      const filterNote = canvasElement.querySelector<HTMLElement>('.filters-section__note-text.cove-prose')
      expect(normalize(filterIntro?.textContent)).toBe('Choose a group')
      expect(filterIntro).toBeVisible()
      expect(filterIntro?.querySelector('strong')).toHaveTextContent('Choose a group')
      expect(normalize(filterNote?.textContent)).toBe('Alternating months')
      expect(filterNote).toBeVisible()
      expect(filterNote?.querySelector('em')).toHaveTextContent('Alternating months')
      expect(filterIntro?.textContent).not.toContain('<')
      expect(filterNote?.textContent).not.toContain('<')
    })

    // TODO: Restore the accessible-name query after unlabeled filters fall back to their column name.
    const runtimeGroupFilter = canvasElement.querySelector<HTMLSelectElement>('#filter-0')
    expect(runtimeGroupFilter).toBeInTheDocument()
    expect(runtimeGroupFilter).toHaveValue('A')
    const groupAState = getSparklineState(canvasElement)
    await performAndAssert(
      'Runtime Group B filter updates geometry and dates without changing series color',
      () => getSparklineState(canvasElement),
      () => interact('Show Group B', runtimeGroupFilter!, () => user.selectOptions(runtimeGroupFilter!, 'B')),
      (before, after) =>
        before.path === groupAState.path &&
        after.path !== before.path &&
        after.path !== baselineState.path &&
        after.path.match(/^M.+L/) !== null &&
        after.pointCount === 3 &&
        after.ticks[0] === '02/01/2016' &&
        after.ticks[1] === '06/01/2016' &&
        after.stroke === baselineState.stroke &&
        after.arrowFill === baselineState.arrowFill &&
        after.arrowFill === after.stroke
    )

    const remove = within(filterRow).getByRole('button', { name: 'Remove', exact: true })
    await performAndAssert(
      'Removing the filter restores full geometry, dates, and series color',
      () => getSparklineState(canvasElement),
      () => interact('Restore all six months', remove, () => user.click(remove)),
      (before, after) =>
        before.ticks[0] === '02/01/2016' &&
        before.ticks[1] === '06/01/2016' &&
        after.path === baselineState.path &&
        after.pointCount === 6 &&
        after.ticks[0] === '01/01/2016' &&
        after.ticks[1] === '06/01/2016' &&
        after.stroke === baselineState.stroke &&
        after.arrowFill === baselineState.arrowFill &&
        after.arrowFill === after.stroke
    )
    expect(filterRow).not.toBeInTheDocument()
  }
}
