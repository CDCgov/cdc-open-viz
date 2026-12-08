import { expect, waitFor, within, userEvent } from 'storybook/test'
import {
  createPacedStoryAction,
  openAccordion,
  waitForEditor,
  waitForOptionsToPopulate,
  type StorybookAction
} from '@cdc/core/helpers/testing'

type Canvas = ReturnType<typeof within>
type User = ReturnType<typeof userEvent.setup>
type StoryStep = Parameters<typeof createPacedStoryAction>[0]
const runFilterAction: StorybookAction = (_label, _control, action) => action()

export const openFilterStoryPanel = async (
  canvas: Canvas,
  user: User,
  interact: StorybookAction,
  name: 'Filters' | 'Data'
) => {
  const button = await canvas.findByRole('button', { name, exact: true })
  if (button.getAttribute('aria-expanded') !== 'true') {
    await interact(`Open the ${name} panel`, button, () => user.click(button))
  }
}

export const addVisualizationFilter = async (canvas: Canvas, user: User, interact = runFilterAction) => {
  const filters = canvas.getByRole('button', { name: 'Filters', exact: true })
  const panel = filters.closest<HTMLElement>('[data-accordion-component="AccordionItem"]')!
  const rows = () => panel.querySelectorAll<HTMLElement>('.grouped-list .series-item')
  const index = rows().length

  const addFilter = within(panel).getByRole('button', { name: 'Add Filter', exact: true })
  await interact('Add a filter', addFilter, () => user.click(addFilter))
  await waitFor(() => expect(rows()).toHaveLength(index + 1))
  const row = rows()[index]
  const column = within(row).getByRole<HTMLSelectElement>('combobox', { name: 'Filter', exact: true })
  await waitForOptionsToPopulate(column)
  return { row, column }
}

export const dataPointFilterRows = (root: HTMLElement) =>
  root.querySelectorAll<HTMLFieldSetElement>('.filters-list fieldset.edit-block')

export const addDataPointFilter = async (
  root: HTMLElement,
  user: User,
  column: string,
  value: string,
  columnLabel: 'Column' | 'Column Name' = 'Column',
  interact = runFilterAction
) => {
  const index = dataPointFilterRows(root).length
  const addFilter = within(root).getByRole('button', { name: 'Add Filter', exact: true })
  await interact('Add a filter', addFilter, () => user.click(addFilter))
  await waitFor(() => expect(dataPointFilterRows(root)).toHaveLength(index + 1))
  const row = dataPointFilterRows(root)[index]
  const controls = within(row)
  const columnSelect = controls.getByLabelText<HTMLSelectElement>(columnLabel, { exact: true })
  await waitForOptionsToPopulate(columnSelect)
  await interact(`Choose the ${column} column`, columnSelect, () => user.selectOptions(columnSelect, column))

  const valueSelect = controls.getByLabelText<HTMLSelectElement>('Column Value', { exact: true })
  await waitFor(() => expect(within(valueSelect).getByRole('option', { name: value, exact: true })).toBeInTheDocument())
  await interact(`Select ${value}`, valueSelect, () => user.selectOptions(valueSelect, value))
  return row
}

export const verifyDataPointFilter = async (
  canvasElement: HTMLElement,
  step: StoryStep,
  columnLabel: 'Column' | 'Column Name',
  metricSelector: string,
  unfiltered: string,
  filtered: string
) => {
  const canvas = within(canvasElement)
  const user = userEvent.setup()
  const interact = createPacedStoryAction(step, { delayMultiplier: 2 })
  await waitForEditor(canvas)
  const data = await canvas.findByRole('button', { name: 'Data', exact: true })
  if (data.getAttribute('aria-expanded') !== 'true') {
    await interact('Open the Data panel', data, () => openAccordion(canvas, '^Data$'))
  }
  const metric = () => canvasElement.querySelector(metricSelector)
  const expectMetric = (value: string) =>
    waitFor(() => {
      expect(metric()).toBeVisible()
      expect(metric()?.textContent?.replace(/\s+/g, ' ').trim()).toBe(value)
    })

  expect(dataPointFilterRows(canvasElement)).toHaveLength(0)
  await expectMetric(unfiltered)
  const row = await addDataPointFilter(canvasElement, user, 'Category', 'Other', columnLabel, interact)
  await expectMetric(filtered)
  expect(row).toBeVisible()
  expect(within(row).getByLabelText(columnLabel, { exact: true })).toHaveValue('Category')
  expect(within(row).getByLabelText('Column Value')).toHaveValue('Other')
}
