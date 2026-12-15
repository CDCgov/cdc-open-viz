import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, userEvent, waitFor, within } from 'storybook/test'
import {
  assertVisualizationRendered,
  createPacedStoryAction,
  openAccordion,
  openEditorAccordion,
  performAndAssert
} from '@cdc/core/helpers/testing'
import { createNewChartConfig } from '@cdc/chart/src/helpers/createNewChartConfig'
import CdcEditor from '../CdcEditor'

// Source regression: docs/qa/regression-scripts/configure-an-open-circle-special-line.md

const meta: Meta<typeof CdcEditor> = {
  title: 'Regression Tests/Chart/Line Chart',
  component: CdcEditor,
  parameters: { layout: 'fullscreen' },
  render: args => <CdcEditor {...args} config={structuredClone(args.config)} />
}

export default meta
type Story = StoryObj<typeof CdcEditor>
type User = ReturnType<typeof userEvent.setup>

const data = [
  { Date: '2026-03-01', Observed: '40', Goal: '35', Status: 'final' },
  { Date: '2026-03-08', Observed: '44', Goal: '38', Status: 'provisional' },
  { Date: '2026-03-15', Observed: '42', Goal: '41', Status: 'final' },
  { Date: '2026-03-22', Observed: '49', Goal: '45', Status: 'provisional' },
  { Date: '2026-03-29', Observed: '52', Goal: '48', Status: 'final' }
]

const lineConfig = createNewChartConfig({
  type: 'chart',
  visualizationType: 'Line',
  data,
  dataDescription: { horizontal: false, series: true, singleRow: true },
  series: ['Observed', 'Goal'].map(dataKey => ({ dataKey, name: dataKey, type: 'Line', axis: 'Left', tooltip: true }))
})

const dateFormat = '%Y-%m-%d'

const normalize = (value: string | null | undefined) => value?.replace(/\s+/g, ' ').trim() || ''

const replaceText = async (user: User, control: HTMLElement, value: string) => {
  await user.clear(control)
  await user.type(control, value)
}

const linePaths = (root: HTMLElement) =>
  Array.from(root.querySelectorAll<SVGPathElement>('g.line-chart-group path.visx-linepath'))

const pathVertices = (data: string) =>
  Array.from(data.matchAll(/[ML]\s*(-?\d*\.?\d+(?:e[+-]?\d+)?)\s*[, ]\s*(-?\d*\.?\d+(?:e[+-]?\d+)?)/gi), match => ({
    x: Number(match[1]),
    y: Number(match[2])
  }))

const pathState = (root: HTMLElement) =>
  linePaths(root).map(path => {
    const data = path.getAttribute('d') || ''
    const length = path.getTotalLength()
    return {
      data,
      stroke: path.getAttribute('stroke') || '',
      effectiveStroke: getComputedStyle(path).stroke,
      dash: path.getAttribute('stroke-dasharray') || '',
      length,
      moves: (data.match(/M/g) || []).length,
      lines: (data.match(/L/g) || []).length,
      vertices: pathVertices(data)
    }
  })

const expectValidBaselinePaths = (state: ReturnType<typeof pathState>) => {
  expect(state).toHaveLength(2)
  state.forEach(path => {
    expect(path.data).not.toMatch(/NaN|undefined|null/)
    expect(path.stroke).not.toMatch(/^(|none|transparent)$/)
    expect(path.dash).toBe('0')
    expect(Number.isFinite(path.length)).toBe(true)
    expect(path.length).toBeGreaterThan(0)
    expect(path.moves).toBe(1)
    expect(path.lines).toBe(4)
    expect(path.vertices).toHaveLength(5)
    expect(path.vertices.every(vertex => Number.isFinite(vertex.x) && Number.isFinite(vertex.y))).toBe(true)
  })
}

const pathIdentity = (root: HTMLElement) => pathState(root).map(({ data, stroke, dash }) => ({ data, stroke, dash }))

const effectCircleState = (root: HTMLElement) =>
  Array.from(root.querySelectorAll<SVGCircleElement>('.line-chart-group > g > circle'))
    .map(circle => ({
      cx: Number(circle.getAttribute('cx')),
      cy: Number(circle.getAttribute('cy')),
      r: Number(circle.getAttribute('r')),
      fill: circle.getAttribute('fill') || '',
      stroke: circle.getAttribute('stroke') || ''
    }))
    .sort((a, b) => a.cx - b.cx)

const specialLegendState = (root: HTMLElement) =>
  Array.from(root.querySelectorAll<HTMLElement>('.legend-preliminary')).map(item => ({
    glyph: normalize(item.querySelector('span')?.textContent),
    label: normalize(item.querySelector('p')?.textContent)
  }))

const seriesLegendStroke = (root: HTMLElement, series: string) => {
  const legend = root.querySelector<HTMLElement>('[aria-label="legend"]')
  expect(legend, 'Expected rendered Line legend').toBeTruthy()
  const item = within(legend!).getByRole('button', { name: series, exact: true })
  const line = item.querySelector<SVGLineElement>('line')
  const marker = item.querySelector<HTMLElement>('.legend-item')
  expect(line || marker, `Expected ${series} rendered legend marker`).toBeTruthy()
  const stroke = line ? getComputedStyle(line).stroke : getComputedStyle(marker!).backgroundColor
  expect(stroke).not.toMatch(/^(|none|transparent)$/)
  return stroke
}

const effectEditorToggles = (root: HTMLElement) =>
  within(root)
    .queryAllByRole('button', { name: /Effect Data 1/ })
    .filter(button => button.getAttribute('data-accordion-component') === 'AccordionItemButton')

const effectEditor = (root: HTMLElement) => {
  const toggles = effectEditorToggles(root)
  expect(toggles).toHaveLength(1)
  const toggle = toggles[0]
  const editor = toggle.closest<HTMLElement>('.accordion')
  expect(editor, 'Expected Effect Data 1 accordion').toBeTruthy()
  return { toggle, editor: editor!, scope: within(editor!) }
}

const hasEffectEditor = (root: HTMLElement) => effectEditorToggles(root).length > 0

const expectEffectCircles = (
  circles: ReturnType<typeof effectCircleState>,
  expectedRadius: number,
  expectedStroke: string,
  expectedVertices: Array<{ x: number; y: number }>
) => {
  expect(circles).toHaveLength(2)
  expect(new Set(circles.map(circle => `${circle.cx},${circle.cy}`)).size).toBe(2)
  circles.forEach((circle, index) => {
    expect(Number.isFinite(circle.cx)).toBe(true)
    expect(Number.isFinite(circle.cy)).toBe(true)
    expect(circle.r).toBe(expectedRadius)
    expect(circle.fill).toBe('#fff')
    expect(circle.stroke).toBe(expectedStroke)
    expect(circle.cx).toBeCloseTo(expectedVertices[index].x, 4)
    expect(circle.cy).toBeCloseTo(expectedVertices[index].y, 4)
  })
}

export const LINE002: Story = {
  name: 'LINE-002 — Configure an open-circle Special Line',
  args: {
    config: {
      ...lineConfig,
      formattedData: data,
      xAxis: {
        ...lineConfig.xAxis,
        type: 'date-time',
        dataKey: 'Date',
        dateParseFormat: dateFormat,
        dateDisplayFormat: dateFormat
      },
      tooltips: { ...lineConfig.tooltips, dateDisplayFormat: dateFormat },
      table: { ...lineConfig.table, defaultSort: { column: 'Date', sortDirection: 'desc' } }
    }
  },
  parameters: { test: { timeout: 120000 } },
  play: async ({ canvasElement, step }) => {
    const canvas = within(canvasElement)
    const user = userEvent.setup()
    const interact = createPacedStoryAction(step)

    await assertVisualizationRendered(canvasElement)
    const dataSeriesPanel = within(await openEditorAccordion(canvasElement, 'Data Series', interact))
    await waitFor(() => expect(linePaths(canvasElement)).toHaveLength(2))

    const baselinePaths = pathState(canvasElement)
    expectValidBaselinePaths(baselinePaths)
    const observedLegendStroke = seriesLegendStroke(canvasElement, 'Observed')
    const goalLegendStroke = seriesLegendStroke(canvasElement, 'Goal')
    expect(observedLegendStroke).not.toBe(goalLegendStroke)
    const observedPath = baselinePaths.find(path => path.effectiveStroke === observedLegendStroke)
    const goalPath = baselinePaths.find(path => path.effectiveStroke === goalLegendStroke)
    expect(observedPath, 'Expected Observed path matched by legend stroke').toBeTruthy()
    expect(goalPath, 'Expected Goal path matched by legend stroke').toBeTruthy()
    expect(observedPath).not.toBe(goalPath)
    const observedStroke = observedPath!.stroke
    const goalStroke = goalPath!.stroke
    expect(observedStroke).not.toBe(goalStroke)
    const baselinePathIdentity = pathIdentityFromState(baselinePaths)
    expect(effectCircleState(canvasElement)).toEqual([])
    expect(specialLegendState(canvasElement)).toEqual([])

    await performAndAssert(
      'Adding a Special Line reveals Effect Data 1 without changing line output',
      () => ({ paths: pathIdentity(canvasElement), effectPresent: hasEffectEditor(canvasElement) }),
      () => user.click(dataSeriesPanel.getByRole('button', { name: 'Add Special Line' })),
      (before, after) =>
        !before.effectPresent && after.effectPresent && JSON.stringify(after.paths) === JSON.stringify(before.paths)
    )

    let effect = effectEditor(canvasElement)
    if (effect.toggle.getAttribute('aria-expanded') !== 'true') await openAccordion(effect.scope, 'Effect Data 1')
    effect = effectEditor(canvasElement)
    await user.click(effect.scope.getByRole('button', { name: 'Expand', exact: true }))
    await user.click(within(effect.scope.getByRole('list')).getByRole('option', { name: 'Observed', exact: true }))
    await user.selectOptions(effect.scope.getByLabelText('COLUMN WITH CONFIGURATION VALUE'), 'Status')
    await replaceText(user, effect.scope.getByLabelText(/VALUE TO TRIGGER/), 'provisional')

    effect = effectEditor(canvasElement)
    const provisionalVertices = [observedPath!.vertices[1], observedPath!.vertices[3]]
    await performAndAssert(
      'Open Circles marks only provisional Observed vertices without restyling either line',
      () => ({ circles: effectCircleState(canvasElement), paths: pathIdentity(canvasElement) }),
      () => user.selectOptions(effect.scope.getByLabelText('Style', { exact: true }), 'Open Circles'),
      (before, after) =>
        before.circles.length === 0 &&
        after.circles.length === 2 &&
        after.circles.every(circle => circle.stroke === observedStroke && circle.stroke !== goalStroke) &&
        JSON.stringify(after.paths) === JSON.stringify(baselinePathIdentity),
      () => expectEffectCircles(effectCircleState(canvasElement), 6, observedStroke, provisionalVertices)
    )
    expect(pathIdentity(canvasElement)).toEqual(baselinePathIdentity)
    effect = effectEditor(canvasElement)
    expect(effect.scope.getByLabelText(/circle size/i)).toBeVisible()
    expect(effect.scope.getByLabelText('Label', { exact: true })).toBeVisible()
    expect(effect.scope.queryByLabelText('Apply style to')).not.toBeInTheDocument()
    expect(effect.scope.queryByLabelText('Line Weight')).not.toBeInTheDocument()

    await performAndAssert(
      'Authored Special Line label appears with the open-circle legend glyph',
      () => specialLegendState(canvasElement),
      () => replaceText(user, effect.scope.getByLabelText('Label', { exact: true }), 'Provisional observations'),
      (_before, after) => after.length === 1 && after[0].glyph === '◯' && after[0].label === 'Provisional observations'
    )

    effect = effectEditor(canvasElement)
    const centersBeforeResize = effectCircleState(canvasElement).map(({ cx, cy }) => ({ cx, cy }))
    await performAndAssert(
      'Circle size changes from 6 to 9 without moving markers or changing lines',
      () => ({ circles: effectCircleState(canvasElement), paths: pathIdentity(canvasElement) }),
      () => replaceText(user, effect.scope.getByLabelText(/circle size/i), '9'),
      (before, after) =>
        before.circles.every(circle => circle.r === 6) &&
        after.circles.every(circle => circle.r === 9) &&
        JSON.stringify(after.circles.map(({ cx, cy }) => ({ cx, cy }))) === JSON.stringify(centersBeforeResize) &&
        JSON.stringify(after.paths) === JSON.stringify(baselinePathIdentity),
      () => expectEffectCircles(effectCircleState(canvasElement), 9, observedStroke, provisionalVertices)
    )

    effect = effectEditor(canvasElement)
    const effectActions = effect.editor.querySelector<HTMLElement>('.series-item__panel-actions')
    expect(effectActions, 'Expected Special Line actions').toBeTruthy()
    const removeEffect = within(effectActions!).getByRole('button', { name: 'Remove' })
    await performAndAssert(
      'Removing the Special Line clears markers and legend without changing paths',
      () => ({
        circles: effectCircleState(canvasElement),
        legend: specialLegendState(canvasElement),
        paths: pathIdentity(canvasElement),
        effectPresent: hasEffectEditor(canvasElement)
      }),
      () => user.click(removeEffect),
      (before, after) =>
        before.circles.length === 2 &&
        before.legend.length === 1 &&
        before.legend[0].glyph === '◯' &&
        before.legend[0].label === 'Provisional observations' &&
        before.effectPresent &&
        after.circles.length === 0 &&
        after.legend.length === 0 &&
        !after.effectPresent &&
        JSON.stringify(after.paths) === JSON.stringify(baselinePathIdentity)
    )
    expect(pathIdentity(canvasElement)).toEqual(baselinePathIdentity)
  }
}

const pathIdentityFromState = (state: ReturnType<typeof pathState>) =>
  state.map(({ data, stroke, dash }) => ({ data, stroke, dash }))
