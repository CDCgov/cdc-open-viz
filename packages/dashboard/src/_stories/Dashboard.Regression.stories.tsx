import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, userEvent, waitFor, within } from 'storybook/test'
import { assertVisualizationRendered, performAndAssert, waitForOptionsToPopulate } from '@cdc/core/helpers/testing'
import Dashboard from '../CdcDashboard'
import StaleDatasetKeysConfig from '../../examples/dashboard-stale-dataset-keys.json'
import MissingDatasetsSingleConfig from '../../examples/dashboard-missing-datasets-single.json'
import MissingDatasetsMultiConfig from '../../examples/dashboard-missing-datasets-multi.json'
import TieredFilterConfig from '../../examples/dashboard-tiered-filter-regression.json'
import MultiDashboardVersionConfig from '../../examples/dashboard-multi-dashboard-version-regression.json'
import FileNameUrlFilterStaticDataBiteConfig from './_mock/urlfilter-combobox-static-databite.json'

const meta: Meta<typeof Dashboard> = {
  title: 'Components/Pages/Dashboard/Regression Smoke',
  component: Dashboard
}

export default meta
type Story = StoryObj<typeof Dashboard>

const expectNoCrashText = (canvasElement: HTMLElement) => {
  expect(canvasElement.textContent).not.toContain('Cannot read properties of undefined')
  expect(canvasElement.textContent).not.toContain('Something went wrong')
}

const getFileNameUrlFilterState = (canvasElement: HTMLElement) => {
  const chartPaths = Array.from(canvasElement.querySelectorAll('.cove-visualization.type-chart svg path'))
    .map(path => path.getAttribute('d') || '')
    .filter(Boolean)
    .join('|')
  const dataBites = Array.from(canvasElement.querySelectorAll('.cove-visualization.type-data-bite')).map(
    dataBite => dataBite.textContent || ''
  )
  const stateFilter = canvasElement.querySelector('[role="combobox"]') as HTMLInputElement | null

  return {
    selectedState: stateFilter?.value || '',
    chartPaths,
    dynamicDataBite: dataBites[0] || '',
    staticDataBite: dataBites[1] || ''
  }
}

const selectStateFromCombobox = async (canvasElement: HTMLElement, stateName: string) => {
  const canvas = within(canvasElement)
  const user = userEvent.setup()
  const stateFilter = (await canvas.findByRole('combobox')) as HTMLInputElement

  await user.click(stateFilter)
  await user.click(await canvas.findByRole('option', { name: stateName }))
}

export const Stale_Dataset_Keys_Are_Skipped_Safely: Story = {
  args: {
    config: StaleDatasetKeysConfig,
    isEditor: false
  },
  play: async ({ canvasElement }) => {
    await assertVisualizationRendered(canvasElement)
    expectNoCrashText(canvasElement)
    expect(canvasElement.textContent).toContain('How to use this fixture')
    await waitFor(() => expect(canvasElement.textContent).toContain('Valid viz.dataKey'), { timeout: 5000 })
    await waitFor(() => {
      expect(canvasElement.querySelector('.cdc-callout__value')?.textContent).toContain('123')
    })
  }
}

export const Missing_Datasets_Single_Dashboard_Loads_Safely: Story = {
  args: {
    config: MissingDatasetsSingleConfig,
    isEditor: false
  },
  play: async ({ canvasElement }) => {
    await assertVisualizationRendered(canvasElement)
    expectNoCrashText(canvasElement)
    expect(canvasElement.textContent).toContain('Fixture notes')
    await waitFor(
      () => {
        expect(canvasElement.textContent).toContain('Missing dataset')
        expect(canvasElement.textContent).toContain('Empty dataset')
      },
      { timeout: 5000 }
    )
  }
}

export const Missing_Datasets_Multi_Dashboard_Loads_Safely: Story = {
  args: {
    config: MissingDatasetsMultiConfig,
    isEditor: false
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const user = userEvent.setup()

    await assertVisualizationRendered(canvasElement)
    expectNoCrashText(canvasElement)
    expect(canvasElement.textContent).toContain('This tab has no datasets object entries for its chart.')

    const missingDatasetTab = canvas.getByRole('tab', { name: 'Missing Dataset', selected: true })
    const emptyDatasetTab = canvas.getByRole('tab', { name: 'Empty Dataset', selected: false })
    expect(emptyDatasetTab).toHaveAttribute('tabindex', '-1')
    missingDatasetTab.focus()
    await user.keyboard('{ArrowRight}')
    expect(emptyDatasetTab).toHaveFocus()

    await performAndAssert(
      'Switch to multi-dashboard tab with empty dataset',
      () => canvasElement.textContent || '',
      async () => await user.keyboard(' '),
      (_before, after) => after.includes('This sub-dashboard has a datasets object, but the dataset is empty.')
    )
    expect(emptyDatasetTab).toHaveAttribute('aria-selected', 'true')
    expect(canvas.getByRole('tabpanel', { name: 'Empty Dataset' })).toHaveAttribute(
      'id',
      emptyDatasetTab.getAttribute('aria-controls')
    )

    expectNoCrashText(canvasElement)
    await waitFor(() => expect(canvasElement.textContent).toContain('No Data Available'), { timeout: 5000 })
    expect(canvasElement.textContent).not.toContain('Please complete your selection to continue.')
  }
}

export const Tiered_Filtering_Applies_Sequentially: Story = {
  args: {
    config: TieredFilterConfig,
    isEditor: false
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const user = userEvent.setup()

    const regionFilter = (await canvas.findByLabelText('Region', { selector: 'select' })) as HTMLSelectElement
    const categoryFilter = (await canvas.findByLabelText('Category', { selector: 'select' })) as HTMLSelectElement
    const detailFilter = (await canvas.findByLabelText('Detail', { selector: 'select' })) as HTMLSelectElement

    const getOptions = (select: HTMLSelectElement) =>
      Array.from(select.options)
        .map(option => option.value)
        .filter(Boolean)

    const getState = () => ({
      regionSelected: regionFilter.value,
      categorySelected: categoryFilter.value,
      detailSelected: detailFilter.value,
      categoryOptions: getOptions(categoryFilter),
      detailOptions: getOptions(detailFilter),
      svgCount: canvasElement.querySelectorAll('svg').length,
      noDataVisible: !!canvas.queryByText('No Data Available')
    })

    await waitForOptionsToPopulate(regionFilter, 3)
    await waitForOptionsToPopulate(categoryFilter, 3)
    await waitForOptionsToPopulate(detailFilter, 3)

    await waitFor(() => expect(getState().svgCount).toBeGreaterThan(0), { timeout: 5000 })
    const initialState = getState()
    expect(initialState.regionSelected).toBe('North')
    expect(initialState.categorySelected).toBe('Alpha')
    expect(initialState.detailSelected).toBe('One')
    expect(initialState.svgCount).toBeGreaterThan(0)
    expect(initialState.noDataVisible).toBe(false)

    await performAndAssert(
      'Change tier-1 filter and repopulate lower tiers',
      getState,
      async () => await user.selectOptions(regionFilter, ['South']),
      (_before, after) =>
        after.regionSelected === 'South' &&
        after.categoryOptions.includes('Alpha') &&
        after.categoryOptions.includes('Beta') &&
        after.categoryOptions.includes(after.categorySelected) &&
        after.detailOptions.includes(after.detailSelected) &&
        after.svgCount > 0 &&
        !after.noDataVisible
    )

    await performAndAssert(
      'Change tier-2 filter and observe the intermediate no-data state',
      getState,
      async () => await user.selectOptions(categoryFilter, ['Beta']),
      (_before, after) =>
        after.regionSelected === 'South' &&
        after.categorySelected === 'Beta' &&
        after.detailSelected === 'One' &&
        after.noDataVisible
    )

    await performAndAssert(
      'Change tier-3 filter to restore data after tier-2 change',
      getState,
      async () => await user.selectOptions(detailFilter, ['Two']),
      (_before, after) =>
        after.regionSelected === 'South' &&
        after.categorySelected === 'Beta' &&
        after.detailSelected === 'Two' &&
        after.svgCount > 0 &&
        !after.noDataVisible
    )
  }
}

export const Multi_Dashboard_Versioning_Remains_Stable: Story = {
  args: {
    config: MultiDashboardVersionConfig,
    isEditor: false
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const user = userEvent.setup()

    await assertVisualizationRendered(canvasElement)
    expectNoCrashText(canvasElement)

    await user.click(canvas.getByRole('tab', { name: 'Explicit Version' }))

    await performAndAssert(
      'Switch to explicit-version sub-dashboard',
      () => canvasElement.textContent || '',
      async () => {},
      (_before, after) => after.includes('Because this sub-dashboard is already at')
    )

    await user.click(canvas.getByRole('tab', { name: 'Fallback Version' }))

    await performAndAssert(
      'Switch to fallback-version sub-dashboard',
      () => canvasElement.textContent || '',
      async () => {},
      (_before, after) => after.includes('This tab intentionally omits its own version.')
    )

    expectNoCrashText(canvasElement)
    expect(canvasElement.textContent).toContain('Fallback version tab')
  }
}

export const Dashboard_Tab_Descriptions_Are_Scoped_To_Each_Embed: Story = {
  render: () => (
    <>
      <Dashboard config={MissingDatasetsMultiConfig} />
      <Dashboard config={MultiDashboardVersionConfig} />
    </>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const emptyDatasetTab = await canvas.findByRole('tab', { name: 'Empty Dataset' })
    const fallbackVersionTab = await canvas.findByRole('tab', { name: 'Fallback Version' })

    expect(emptyDatasetTab).toHaveAccessibleDescription('Contains 1 visualization: 1 chart.')
    expect(fallbackVersionTab).toHaveAccessibleDescription('Contains 1 visualization: 1 text section.')
  }
}

export const File_Name_Url_Filter_Updates_Static_And_Dynamic_Data: Story = {
  args: {
    config: FileNameUrlFilterStaticDataBiteConfig,
    isEditor: false
  },
  play: async ({ canvasElement }) => {
    await assertVisualizationRendered(canvasElement)
    expectNoCrashText(canvasElement)

    await performAndAssert(
      'Initial File Name URL filter data loads',
      () => getFileNameUrlFilterState(canvasElement),
      async () => {},
      (_before, after) =>
        after.selectedState === 'United States' &&
        after.chartPaths.length > 0 &&
        after.dynamicDataBite.includes('53') &&
        after.staticDataBite.includes('53')
    )

    await performAndAssert(
      'File Name URL filter updates chart, dynamic data bite, and static data bite',
      () => getFileNameUrlFilterState(canvasElement),
      async () => await selectStateFromCombobox(canvasElement, 'Alaska'),
      (before, after) =>
        after.selectedState === 'Alaska' &&
        after.chartPaths.length > 0 &&
        after.chartPaths !== before.chartPaths &&
        after.dynamicDataBite.includes('44') &&
        !after.dynamicDataBite.includes('53') &&
        after.staticDataBite.includes('44') &&
        !after.staticDataBite.includes('53')
    )

    await performAndAssert(
      'File Name URL filter keeps all three visualizations in sync on another value',
      () => getFileNameUrlFilterState(canvasElement),
      async () => await selectStateFromCombobox(canvasElement, 'Georgia'),
      (before, after) =>
        after.selectedState === 'Georgia' &&
        after.chartPaths.length > 0 &&
        after.chartPaths !== before.chartPaths &&
        after.dynamicDataBite.includes('68') &&
        !after.dynamicDataBite.includes('44') &&
        after.staticDataBite.includes('68') &&
        !after.staticDataBite.includes('44')
    )
  }
}
