import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, userEvent, waitFor, within } from 'storybook/test'
import {
  assertVisualizationRendered,
  createPacedStoryAction,
  openEditorAccordion,
  performAndAssert,
  waitForOptionsToPopulate
} from '@cdc/core/helpers/testing'
import { createNewChartConfig } from '@cdc/chart/src/helpers/createNewChartConfig'
import CdcEditor from '../CdcEditor'

// Source regression: docs/qa/regression-scripts/configure-suppressed-isolated-bar.md

const meta: Meta<typeof CdcEditor> = {
  title: 'Regression Tests/Chart/Bar Chart',
  component: CdcEditor,
  parameters: { layout: 'fullscreen' },
  render: args => <CdcEditor {...args} config={structuredClone(args.config)} />
}

export default meta
type Story = StoryObj<typeof CdcEditor>

const data = [
  { Quarter: 'Q1', Cases: '120', Hospitalizations: '80' },
  { Quarter: 'Q2', Cases: 'ABC', Hospitalizations: '110' },
  { Quarter: 'Q3', Cases: '150', Hospitalizations: '95' },
  { Quarter: 'Q4', Cases: '220', Hospitalizations: '140' }
]

const barConfig = createNewChartConfig({
  type: 'chart',
  visualizationType: 'Bar',
  visualizationSubType: 'regular',
  orientation: 'vertical',
  data,
  dataDescription: { horizontal: false, series: true, singleRow: true }
})

const normalize = (value: string | null | undefined) => value?.replace(/\s+/g, ' ').trim() || ''
const approximatelyEqual = (left: number, right: number) => Math.abs(left - right) < 0.5

const chartBody = (root: HTMLElement) => {
  const body = root.querySelector<HTMLElement>('.cove-visualization__body')
  expect(body, 'Expected rendered chart body').toBeTruthy()
  return body!
}

const tooltipIdentity = (path: SVGPathElement) => {
  const container = document.createElement('div')
  container.innerHTML = path.dataset.tooltipHtml || ''
  const category = normalize(container.querySelector('.tooltip-heading')?.textContent)
  const rows = Array.from(container.querySelectorAll('li'), item => normalize(item.textContent))
  const series = ['Cases', 'Hospitalizations'].find(candidate => rows.some(row => row.startsWith(`${candidate}:`)))
  expect(category, 'Expected Bar tooltip category heading').toMatch(/^Q[1-4]$/)
  expect(series, `Expected Bar tooltip series row for ${category}: ${rows.join('|')}`).toBeTruthy()
  return { category, series: series! }
}

const barState = (root: HTMLElement) =>
  Array.from(
    chartBody(root).querySelectorAll<SVGPathElement>(
      'g[class*="bar-group-"] path[data-tooltip-id^="cdc-open-viz-tooltip-"]'
    )
  ).map(path => {
    const bounds = path.getBBox()
    const identity = tooltipIdentity(path)
    return {
      ...identity,
      display: getComputedStyle(path).display,
      opacity: Number(getComputedStyle(path).opacity),
      x: bounds.x,
      y: bounds.y,
      width: bounds.width,
      height: bounds.height,
      bottom: bounds.y + bounds.height,
      data: path.getAttribute('d') || '',
      text: normalize(path.parentElement?.textContent)
    }
  })

type BarState = ReturnType<typeof barState>

const hasFiniteGeometry = (bar: BarState[number]) =>
  bar.data.length > 0 &&
  !/NaN|undefined|null/.test(bar.data) &&
  [bar.x, bar.y, bar.width, bar.height, bar.bottom].every(Number.isFinite) &&
  bar.width > 0 &&
  bar.height > 0

const validOrdinaryBar = (bar: BarState[number]) => bar.display !== 'none' && hasFiniteGeometry(bar) && bar.height > 3

const commonBaseline = (bars: BarState) => {
  const ordinary = bars.filter(validOrdinaryBar)
  expect(ordinary.length, 'Expected ordinary bars for baseline comparison').toBeGreaterThan(0)
  const baseline = ordinary[0].bottom
  expect(ordinary.every(bar => approximatelyEqual(bar.bottom, baseline))).toBe(true)
  return baseline
}

const suppressedCasesQ2 = (bars: BarState) =>
  bars.filter(bar => bar.series === 'Cases' && bar.category === 'Q2' && bar.text.includes('**'))

const suppressionLegendText = (root: HTMLElement) => {
  const item = root.querySelector<HTMLElement>('.legend-container .legend-preliminary')
  return item
    ? Array.from(item.children, child => normalize(child.textContent))
        .filter(Boolean)
        .join(' ')
    : ''
}

const seriesLegend = (canvas: ReturnType<typeof within>, name: string) =>
  canvas.getByRole('button', { name, exact: true })

export const BAR003: Story = {
  name: 'BAR-003 — Configure suppressed and isolated Bar data',
  args: {
    config: {
      ...barConfig,
      formattedData: data,
      series: ['Cases', 'Hospitalizations'].map(dataKey => ({ dataKey, type: 'Bar', axis: 'Left', tooltip: true })),
      xAxis: { ...barConfig.xAxis, dataKey: 'Quarter', maxTickRotation: 45 }
    }
  },
  parameters: { test: { timeout: 60000 } },
  play: async ({ canvasElement, mount, step }) => {
    const canvas = within(canvasElement)
    const user = userEvent.setup()
    const interact = createPacedStoryAction(step)
    const originalConsoleError = console.error
    const consoleErrors: string[] = []
    const unhandledRejections: unknown[] = []
    const windowErrors: unknown[] = []
    const onConsoleError = (...args: unknown[]) => {
      consoleErrors.push(args.map(String).join(' '))
      originalConsoleError(...args)
    }
    const onRejection = (event: PromiseRejectionEvent) => unhandledRejections.push(event.reason)
    const onWindowError = (event: ErrorEvent) => windowErrors.push(event.error ?? event.message)

    console.error = onConsoleError
    window.addEventListener('unhandledrejection', onRejection)
    window.addEventListener('error', onWindowError)

    try {
      await mount()
      await assertVisualizationRendered(canvasElement)
      await waitFor(() => {
        const bars = barState(canvasElement)
        const groups = Array.from(canvasElement.querySelectorAll('g[class*="bar-group-"]'))
        expect(bars).toHaveLength(8)
        expect(groups).toHaveLength(4)
        expect(canvasElement.querySelector('.chart-required-fields-alerts')).not.toBeInTheDocument()
        expect(groups.every(group => group.classList.contains('vertical'))).toBe(true)
        expect(canvasElement.querySelectorAll('g[id^="barStack"]')).toHaveLength(0)
        expect(bars.filter(validOrdinaryBar)).toHaveLength(7)
        expect(bars.filter(bar => bar.series === 'Hospitalizations' && validOrdinaryBar(bar))).toHaveLength(4)
      })

      const dataSeriesPanel = await openEditorAccordion(canvasElement, 'Data Series', interact)
      const addSpecialBar = within(dataSeriesPanel).getByRole('button', { name: /Add Special Bar/ })
      await interact('Add a suppression rule', addSpecialBar, () => user.click(addSpecialBar))
      const suppressedButtonCandidate = canvas
        .getAllByRole('button', { name: /Suppressed Data/ })
        .find(button => button.getAttribute('data-accordion-component') === 'AccordionItemButton')
      expect(suppressedButtonCandidate, 'Expected Suppressed Data accordion button').toBeTruthy()
      const suppressedButton = suppressedButtonCandidate!
      await user.click(suppressedButton)
      expect(suppressedButton).toHaveAttribute('aria-expanded', 'true')
      const suppressedItem = suppressedButton.closest<HTMLElement>('.series-item')
      expect(suppressedItem, 'Expected scoped Suppressed Data editor').toBeTruthy()
      const suppressedControls = within(suppressedItem!)
      const suppressionSeries = suppressedControls.getByRole('combobox', {
        name: /^Add Data Series/
      }) as HTMLSelectElement
      const suppressionValue = suppressedControls.getByRole('textbox', {
        name: /Suppressed Data\s+Value/i
      }) as HTMLInputElement
      const suppressionSymbol = suppressedControls.getByRole('combobox', {
        name: /suppression symbol/i
      }) as HTMLSelectElement
      await waitForOptionsToPopulate(suppressionSeries)
      await waitForOptionsToPopulate(suppressionSymbol)
      await user.selectOptions(suppressionSeries, 'Cases')
      await user.clear(suppressionValue)
      await user.type(suppressionValue, 'ABC')
      await performAndAssert(
        'Cases Q2 suppression has finite baseline geometry, a marker, and a suppression legend',
        () => ({ bars: barState(canvasElement), legend: suppressionLegendText(canvasElement) }),
        () => user.selectOptions(suppressionSymbol, 'Double Asterisk'),
        (_before, after) => {
          const suppressed = suppressedCasesQ2(after.bars)
          const baseline = commonBaseline(after.bars)
          return (
            suppressed.length === 1 &&
            suppressed[0].display !== 'none' &&
            hasFiniteGeometry(suppressed[0]) &&
            approximatelyEqual(suppressed[0].height, 3) &&
            approximatelyEqual(suppressed[0].bottom, baseline) &&
            after.bars.filter(bar => bar.text.includes('**')).length === 1 &&
            after.bars.filter(bar => bar.series === 'Hospitalizations' && validOrdinaryBar(bar)).length === 4 &&
            after.legend === '** Suppressed'
          )
        }
      )

      const dataSeriesAccordion = canvas.getByRole('button', { name: 'Data Series', exact: true })
      await user.click(dataSeriesAccordion)
      expect(dataSeriesAccordion).toHaveAttribute('aria-expanded', 'false')
      await openEditorAccordion(canvasElement, 'Legend')
      expect(canvas.getByRole('button', { name: 'Legend', exact: true })).toHaveAttribute('aria-expanded', 'true')
      const behavior = canvas.getByLabelText('Legend Behavior (When clicked)') as HTMLSelectElement
      await user.selectOptions(behavior, 'highlight')
      expect(behavior).toHaveValue('highlight')
      await performAndAssert(
        'Highlight behavior keeps every bar visible and de-emphasizes Hospitalizations',
        () => barState(canvasElement),
        () => user.click(seriesLegend(canvas, 'Cases')),
        (_before, after) =>
          after.filter(bar => bar.display !== 'none').length === 8 &&
          after.filter(bar => bar.series === 'Cases' && bar.opacity === 1).length === 4 &&
          after.filter(bar => bar.series === 'Hospitalizations' && bar.opacity === 0.2).length === 4
      )
      await performAndAssert(
        'Show All clears highlighted-series opacity',
        () => barState(canvasElement),
        () => user.click(canvas.getByRole('button', { name: 'Show All' })),
        (before, after) =>
          before.some(bar => bar.opacity === 0.2) &&
          after.length === 8 &&
          after.every(bar => bar.display !== 'none' && bar.opacity === 1)
      )
      await user.selectOptions(behavior, 'isolate')
      expect(behavior).toHaveValue('isolate')

      await user.click(canvas.getByRole('button', { name: 'Add Isolate Value' }))
      const isolateValue = canvas.getByRole('combobox', { name: 'Isolate Value' }) as HTMLSelectElement
      await waitForOptionsToPopulate(isolateValue)
      await performAndAssert(
        'Isolate Value handler selects Hospitalizations and hides Cases',
        () => barState(canvasElement),
        () => user.selectOptions(isolateValue, 'Hospitalizations'),
        (_before, after) =>
          after.filter(bar => bar.series === 'Hospitalizations' && bar.display !== 'none').length === 4 &&
          after.filter(bar => bar.series === 'Cases' && bar.display === 'none').length === 4
      )
      await performAndAssert(
        'Isolate Value handler explicitly selects Cases and preserves Cases Q2 suppression',
        () => barState(canvasElement),
        () => user.selectOptions(canvas.getByRole('combobox', { name: 'Isolate Value' }), 'Cases'),
        (_before, after) =>
          after.filter(bar => bar.series === 'Cases' && bar.display !== 'none').length === 4 &&
          after.filter(bar => bar.series === 'Hospitalizations' && bar.display === 'none').length === 4 &&
          suppressedCasesQ2(after).length === 1 &&
          suppressedCasesQ2(after)[0].display !== 'none'
      )
      expect(seriesLegend(canvas, 'Cases')).toHaveClass('highlighted')
      expect(seriesLegend(canvas, 'Hospitalizations')).toHaveClass('inactive')
      expect(canvas.getByRole('button', { name: 'Show All' })).toBeVisible()

      await performAndAssert(
        'Show All restores both series and the finite baseline-aligned Cases Q2 suppression',
        () => barState(canvasElement),
        () => user.click(canvas.getByRole('button', { name: 'Show All' })),
        (before, after) => {
          const suppressed = suppressedCasesQ2(after)
          const baseline = commonBaseline(after)
          return (
            before.filter(bar => bar.display !== 'none').length === 4 &&
            after.length === 8 &&
            after.every(bar => bar.display !== 'none') &&
            suppressed.length === 1 &&
            hasFiniteGeometry(suppressed[0]) &&
            approximatelyEqual(suppressed[0].height, 3) &&
            approximatelyEqual(suppressed[0].bottom, baseline)
          )
        }
      )
      expect(canvas.queryByRole('button', { name: 'Show All' })).not.toBeInTheDocument()
      expect(suppressionLegendText(canvasElement)).toBe('** Suppressed')
      expect(consoleErrors).toEqual([])
      expect(unhandledRejections).toEqual([])
      expect(windowErrors).toEqual([])
    } finally {
      console.error = originalConsoleError
      window.removeEventListener('unhandledrejection', onRejection)
      window.removeEventListener('error', onWindowError)
    }
  }
}
