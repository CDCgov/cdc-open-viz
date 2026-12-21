import { expect, type userEvent, type within } from 'storybook/test'
import { waitForEditor, waitForPresence } from '@cdc/core/helpers/testing'

type Canvas = ReturnType<typeof within>
type User = ReturnType<typeof userEvent.setup>

const waitForDataPreview = (canvasElement: HTMLElement) =>
  waitForPresence('.right-col .table-responsive table.data-table', canvasElement)

export const chooseVisualizationForImport = async (canvas: Canvas, user: User, name: string) => {
  await user.click(await canvas.findByRole('button', { name }))
  await user.click(canvas.getByText('2. Import Data'))
}

export const uploadRegressionCsv = async (canvasElement: HTMLElement, user: User, csv: string, filename: string) => {
  const input = canvasElement.querySelector<HTMLInputElement>('input[type="file"]')
  expect(input, 'Expected Data Import file input').toBeTruthy()
  await user.upload(input!, new File([csv], filename, { type: 'text/csv' }))
  return waitForDataPreview(canvasElement)
}

export const selectRegressionSample = async (canvas: Canvas, canvasElement: HTMLElement, user: User, name: string) => {
  await user.click(await canvas.findByRole('button', { name, exact: true }))
  return waitForDataPreview(canvasElement)
}

export const configureImportedVisualization = async (canvas: Canvas, user: User) => {
  await user.click(await canvas.findByRole('button', { name: 'Configure your visualization' }))
  await waitForEditor(canvas)
}
