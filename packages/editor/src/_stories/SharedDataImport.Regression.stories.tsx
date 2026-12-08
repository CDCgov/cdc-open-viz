import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, userEvent, waitFor, within } from 'storybook/test'
import { performAndAssert } from '@cdc/core/helpers/testing'
import CdcEditor from '../CdcEditor'
import {
  chooseVisualizationForImport,
  configureImportedVisualization,
  selectRegressionSample,
  uploadRegressionCsv
} from './regressionDataImport'

const meta: Meta<typeof CdcEditor> = {
  title: 'Regression Tests/Shared Scripts/Data Import',
  component: CdcEditor,
  parameters: { layout: 'fullscreen' }
}

export default meta
type Story = StoryObj<typeof CdcEditor>
type Canvas = ReturnType<typeof within>
type User = ReturnType<typeof userEvent.setup>

const selectSeriesAnswer = async (canvas: Canvas, user: User, answer: 'Yes' | 'No') => {
  const selected = canvas.getByRole('button', { name: answer, exact: true })
  const other = canvas.getByRole('button', { name: answer === 'Yes' ? 'No' : 'Yes', exact: true })
  expect(selected).toBeVisible()
  expect(other).toBeVisible()
  await performAndAssert(
    `${answer} becomes the selected multiple-series answer`,
    () => ({ selected: selected.style.backgroundColor, other: other.style.backgroundColor }),
    async () => {
      await user.click(selected)
      await user.unhover(selected)
    },
    (before, after) =>
      before.selected === before.other && after.selected === 'rgb(1, 93, 170)' && after.other === 'rgb(0, 52, 93)'
  )
}

export const UploadMultiSeriesCsv: Story = {
  args: { config: {} },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const user = userEvent.setup()
    const configureName = { name: 'Configure your visualization' }

    expect(canvas.getByText('2. Import Data')).toHaveClass('disabled')
    await chooseVisualizationForImport(canvas, user, 'Line')
    expect(canvas.getByText('2. Import Data')).toHaveClass('active')
    const table = await uploadRegressionCsv(
      canvasElement,
      user,
      'Date,Observed,Goal\n2026-01-01,12,20\n2026-02-01,15,21',
      'line.csv'
    )
    expect(canvas.getByRole('heading', { name: 'Data Preview' })).toBeVisible()
    expect(table).toBeVisible()
    const preview = within(table as HTMLElement)
    expect(preview.getAllByRole('columnheader', { hidden: true }).map(header => header.textContent?.trim())).toEqual([
      'Date',
      'Observed',
      'Goal'
    ])
    expect(
      preview
        .getAllByRole('row', { hidden: true })
        .slice(1)
        .map(row =>
          within(row)
            .getAllByRole('cell', { hidden: true })
            .map(cell => cell.textContent)
        )
    ).toEqual([
      ['2026-01-01', '12', '20'],
      ['2026-02-01', '15', '21']
    ])
    expect(canvas.queryByRole('button', configureName)).not.toBeInTheDocument()

    const vertical = canvas.getByRole('button', { name: /^Vertical/ })
    await user.click(vertical)
    expect(vertical).toHaveClass('active')
    await selectSeriesAnswer(canvas, user, 'Yes')

    const singleRow = canvas.getByRole('button', { name: /^Single Row/ })
    await user.click(singleRow)
    expect(singleRow).toHaveClass('active')
    expect(canvas.getByRole('button', { name: /^Multiple Rows/ })).not.toHaveClass('active')
    const configure = await canvas.findByRole('button', configureName)
    expect(configure).toBeVisible()
    expect(configure).toBeEnabled()

    await configureImportedVisualization(canvas, user)
    expect(canvas.getByText('3. Configure')).toHaveClass('active')
    expect(await canvas.findByRole('button', { name: 'Open Data Series and focus Add Data Series' })).toBeVisible()
  }
}

export const UseSingleSeriesMapSample: Story = {
  args: { config: {} },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const user = userEvent.setup()
    await chooseVisualizationForImport(canvas, user, 'United States (State- or County-Level)')
    expect(canvas.getByText('2. Import Data')).toHaveClass('active')

    const sampleName = 'United States: State Sample Data'
    expect(await canvas.findByRole('button', { name: sampleName, exact: true })).toBeVisible()
    const table = await selectRegressionSample(canvas, canvasElement, user, sampleName)
    expect(canvas.getByRole('heading', { name: 'Data Preview' })).toBeVisible()
    expect(table).toBeVisible()
    const preview = within(table as HTMLElement)
    expect(preview.getAllByRole('columnheader', { hidden: true }).map(header => header.textContent?.trim())).toEqual([
      'STATE',
      'Rate',
      'Location',
      'URL'
    ])
    const alabama = preview.getByText('Alabama', { exact: true }).closest('tr')!
    expect(
      within(alabama)
        .getAllByRole('cell', { hidden: true })
        .map(cell => cell.textContent)
    ).toEqual(['Alabama', '130', 'Vehicle', 'https://www.cdc.gov/'])

    const vertical = canvas.getByRole('button', { name: /^Vertical/ })
    await user.click(vertical)
    expect(vertical).toHaveClass('active')
    await selectSeriesAnswer(canvas, user, 'No')
    expect(canvas.queryByRole('button', { name: /^Single Row/ })).not.toBeInTheDocument()
    const configure = await canvas.findByRole('button', { name: 'Configure your visualization' })
    expect(configure).toBeVisible()
    expect(configure).toBeEnabled()

    await configureImportedVisualization(canvas, user)
    expect(canvas.getByText('3. Configure')).toHaveClass('active')
    await waitFor(() => expect(canvas.getByRole('button', { name: 'Columns', exact: true })).toBeVisible())
  }
}
