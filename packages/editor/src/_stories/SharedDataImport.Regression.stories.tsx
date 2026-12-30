import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, userEvent, waitFor, within } from 'storybook/test'
import {
  assertRequiredFieldNavigation,
  createPacedStoryAction,
  waitForAbsence,
  waitForOptionsToPopulate,
  waitForPresence
} from '@cdc/core/helpers/testing'
import CdcEditor from '../CdcEditor'
import {
  chooseVisualizationForImport,
  configureImportedVisualization,
  selectRegressionSample,
  uploadRegressionCsv
} from './regressionDataImport'

const meta: Meta<typeof CdcEditor> = {
  title: 'Regression Tests/Shared/Data Import',
  component: CdcEditor,
  parameters: { layout: 'fullscreen' }
}

export default meta
type Story = StoryObj<typeof CdcEditor>
type PlayContext = Parameters<NonNullable<Story['play']>>[0]

const configureName = { name: 'Configure your visualization' }
const lineRows = [
  ['2026-01-01', '12', '20'],
  ['2026-02-01', '15', '21']
]

const rowValues = (row: HTMLElement) =>
  within(row)
    .getAllByRole('cell', { hidden: true })
    .map(cell => cell.textContent?.trim())

const assertPreview = (table: HTMLElement, columns: string[], rows: string[][]) => {
  expect(table).toBeVisible()
  const preview = within(table)
  expect(preview.getAllByRole('columnheader', { hidden: true }).map(header => header.textContent?.trim())).toEqual(
    columns
  )
  expect(preview.getAllByRole('row', { hidden: true }).slice(1).map(rowValues)).toEqual(rows)
}

const importFlow = ({ canvasElement, step }: PlayContext) => {
  const canvas = within(canvasElement)
  const user = userEvent.setup()
  const interact = createPacedStoryAction(step)

  const start = async (visualization: string) => {
    expect(canvas.getByText('2. Import Data')).toHaveClass('disabled')
    const chooser = await canvas.findByRole('button', { name: visualization })
    await interact(`Start a ${visualization} visualization`, chooser, async () => {
      await chooseVisualizationForImport(canvas, user, visualization)
      expect(canvas.getByText('2. Import Data')).toHaveClass('active')
    })
  }

  const describeLayout = async (orientation: 'Vertical' | 'Horizontal', answer: 'One Series' | 'Multiple Series') => {
    const layout = canvas.getByRole('button', { name: new RegExp(`^${orientation}`) })
    await interact(`Choose ${orientation.toLowerCase()} data`, layout, async () => {
      await user.click(layout)
      expect(layout).toHaveClass('active')
    })
    const series = canvas.getByRole('button', { name: answer })
    await interact(`Choose ${answer.toLowerCase()}`, series, async () => {
      await user.click(series)
      const other = canvas.getByRole('button', {
        name: answer === 'Multiple Series' ? 'One Series' : 'Multiple Series'
      })
      expect(series).toHaveAttribute('aria-pressed', 'true')
      expect(getComputedStyle(series).borderTopWidth).toBe('5px')
      expect(other).toHaveAttribute('aria-pressed', 'false')
    })
  }

  const configure = async () => {
    const button = await canvas.findByRole('button', configureName)
    expect(button).toBeEnabled()
    await interact('Configure the imported visualization', button, async () => {
      await configureImportedVisualization(canvas, user)
      expect(canvas.getByText('3. Configure')).toHaveClass('active')
    })
  }

  const select = (label: string, control: HTMLElement, value: string) =>
    interact(label, control, () => user.selectOptions(control, value))

  return { canvas, user, interact, start, describeLayout, configure, select }
}

const importLineCsv = async (context: PlayContext, csv: string, columns: string[], rows: string[][]) => {
  const { canvasElement, step } = context
  const flow = importFlow(context)
  await flow.start('Line')
  await step('Upload the CSV and verify the data preview', async () => {
    const table = await uploadRegressionCsv(canvasElement, flow.user, csv, 'line.csv')
    expect(flow.canvas.getByRole('heading', { name: 'Data Preview' })).toBeVisible()
    assertPreview(table as HTMLElement, columns, rows)
  })
  expect(flow.canvas.getByRole('button', { name: /^Vertical/, pressed: true })).toBeVisible()
  expect(flow.canvas.getByRole('button', { name: 'One Series', pressed: true })).toBeVisible()
  expect(flow.canvas.getByText(/COVE assumes your data is/)).toBeVisible()
  expect(flow.canvas.getByRole('button', configureName)).toBeEnabled()
  return flow
}

const completeLineMapping = async (context: PlayContext, flow: ReturnType<typeof importFlow>, category: string) => {
  const { canvasElement } = context
  const { canvas, select } = flow
  await waitForPresence('.chart-required-fields-alerts', canvasElement)
  await assertRequiredFieldNavigation(context, 'Data Series', 'Add Data Series', 'data-series')
  const series = canvas.getByRole('combobox', { name: /^Add Data Series/ }) as HTMLSelectElement
  await waitForOptionsToPopulate(series)
  await select('Add Observed from the imported data', series, 'Observed')
  await select('Add Goal from the imported data', series, 'Goal')

  await assertRequiredFieldNavigation(context, 'Date/Category Axis', 'Data Key', 'date-category-axis')
  const axis = canvas.getByRole('combobox', { name: /^Data Key/ }) as HTMLSelectElement
  await waitForOptionsToPopulate(axis)
  await select('Map the dates to the category axis', axis, category)

  await waitForAbsence('.chart-required-fields-alerts', canvasElement)
  await context.step('Verify both lines and their imported values', async () => {
    await waitFor(() => {
      const lines = Array.from(canvasElement.querySelectorAll<SVGPathElement>('g.line-chart-group path.visx-linepath'))
      expect(lines).toHaveLength(2)
      lines.forEach(line => {
        expect(line).toBeVisible()
        expect(line.getAttribute('d')).toMatch(/^M[^L]+L/)
      })
      expect(lines[0].getAttribute('d')).not.toBe(lines[1].getAttribute('d'))
      const table = canvasElement.querySelector('.cove-visualization__body table.data-table')
      const headings = Array.from(table?.querySelectorAll('thead th') ?? [], th =>
        th.querySelector(':scope > span:first-child')?.textContent?.trim()
      )
      expect(headings).toEqual([category, 'Observed', 'Goal'])
      const rows = Array.from(table?.querySelectorAll('tbody tr') ?? [], row =>
        Array.from(row.querySelectorAll('td'), cell => cell.textContent?.trim())
      )
      expect(rows).toEqual(lineRows)
    })
  })
}

export const UploadMultiSeriesCsv: Story = {
  args: { config: {} },
  play: async context => {
    const columns = ['Date', 'Observed', 'Goal']
    const csv = [columns, ...lineRows].map(row => row.join(',')).join('\n')
    const flow = await importLineCsv(context, csv, columns, lineRows)
    await flow.describeLayout('Vertical', 'Multiple Series')

    const singleRow = flow.canvas.getByRole('button', { name: 'Series are in separate columns' })
    await flow.interact('Use one row per date', singleRow, async () => {
      await flow.user.click(singleRow)
      expect(singleRow).toHaveClass('active')
      expect(flow.canvas.getByRole('button', { name: 'Series are in separate rows' })).not.toHaveClass('active')
    })
    await flow.configure()
    await completeLineMapping(context, flow, 'Date')
  }
}

export const UploadMultiRowCsv: Story = {
  args: { config: {} },
  play: async context => {
    const columns = ['Date', 'Measure', 'Value', 'Index']
    const rows = lineRows.flatMap(([date, observed, goal]) => [
      [date, 'Observed', observed, '1'],
      [date, 'Goal', goal, '2']
    ])
    const csv = [columns, ...rows].map(row => row.join(',')).join('\n')
    const flow = await importLineCsv(context, csv, columns, rows)
    await flow.describeLayout('Vertical', 'Multiple Series')

    const multipleRows = flow.canvas.getByRole('button', { name: 'Series are in separate rows' })
    await flow.interact('Use multiple rows per date', multipleRows, async () => {
      await flow.user.click(multipleRows)
      expect(multipleRows).toHaveClass('active')
    })
    await flow.select(
      'Identify Measure as the series field',
      flow.canvas.getByRole('combobox', { name: 'Use Measure for' }),
      'seriesKey'
    )
    await flow.select(
      'Ignore the Index column',
      flow.canvas.getByRole('combobox', { name: 'Use Index for' }),
      'ignoredKeys'
    )
    expect(flow.canvas.getByText('3. Configure')).not.toHaveClass('disabled')
    expect(flow.canvas.getByRole('status')).toHaveTextContent('original columns')
    await flow.configure()
    await assertRequiredFieldNavigation(context, 'Data Series', 'Add Data Series', 'data-series')
    const series = flow.canvas.getByRole('combobox', { name: /^Add Data Series/ }) as HTMLSelectElement
    await waitForOptionsToPopulate(series)
    expect(within(series).getByRole('option', { name: 'Value' })).toBeInTheDocument()
    expect(within(series).queryByRole('option', { name: 'Index' })).not.toBeInTheDocument()
    expect(within(series).queryByRole('option', { name: 'Observed' })).not.toBeInTheDocument()
    await assertRequiredFieldNavigation(context, 'Date/Category Axis', 'Data Key', 'date-category-axis')
    const axis = flow.canvas.getByRole('combobox', { name: /^Data Key/ }) as HTMLSelectElement
    await waitForOptionsToPopulate(axis)
    expect(within(axis).getByRole('option', { name: 'Date' })).toBeInTheDocument()
    expect(within(axis).queryByRole('option', { name: 'Index' })).not.toBeInTheDocument()

    await flow.user.click(flow.canvas.getByText('2. Import Data'))
    expect(flow.canvas.getByText('2. Import Data')).toHaveClass('active')
    expect(
      within(flow.canvas.getByRole('combobox', { name: 'Use Measure for' })).getByRole('option', {
        name: 'Remove Series'
      })
    ).toBeInTheDocument()

    await flow.select(
      'Identify Date as the category field',
      flow.canvas.getByRole('combobox', { name: 'Use Date for' }),
      'xKey'
    )
    await flow.select(
      'Identify Value as the numeric field',
      flow.canvas.getByRole('combobox', { name: 'Use Value for' }),
      'valueKeysTallSupport'
    )
    expect(flow.canvas.getByRole('button', configureName)).toBeEnabled()
    await flow.select(
      'Clear the category assignment',
      flow.canvas.getByRole('combobox', { name: 'Use Date for' }),
      'xKey'
    )
    expect(flow.canvas.getByRole('button', configureName)).toBeEnabled()
    expect(flow.canvas.getByText('3. Configure')).not.toHaveClass('disabled')
    expect(flow.canvas.getByRole('status')).toHaveTextContent('original columns')
    expect(flow.canvas.queryByText('Data configured successfully')).not.toBeInTheDocument()
    await flow.select(
      'Restore the category assignment',
      flow.canvas.getByRole('combobox', { name: 'Use Date for' }),
      'xKey'
    )

    await flow.configure()
    await completeLineMapping(context, flow, 'Date')
  }
}

export const UploadHorizontalCsv: Story = {
  args: { config: {} },
  play: async context => {
    const columns = ['Measure', ...lineRows.map(([date]) => date)]
    const rows = [
      ['Observed', ...lineRows.map(([, observed]) => observed)],
      ['Goal', ...lineRows.map(([, , goal]) => goal)]
    ]
    const csv = [columns, ...rows].map(row => row.join(',')).join('\n')
    const flow = await importLineCsv(context, csv, columns, rows)
    await flow.describeLayout('Horizontal', 'Multiple Series')
    const seriesTable = within(flow.canvas.getByRole('table', { name: /represents which series/ }))
    const measureRole = seriesTable.getByRole('combobox', { name: 'Use Measure for' })
    expect(
      within(measureRole)
        .getAllByRole('option')
        .map(option => option.textContent)
    ).toEqual(['Choose an option', 'Series'])
    await flow.select('Identify Measure as the series field', measureRole, 'seriesKey')
    expect(measureRole).toHaveDisplayValue('Series')
    await flow.configure()
    await completeLineMapping(context, flow, 'key')
  }
}

export const ConfigureSankeyWithoutDataDesigner: Story = {
  args: { config: {} },
  play: async context => {
    const { canvasElement, step } = context
    const flow = importFlow(context)
    await flow.start('Sankey Diagram')

    const columns = ['Source', 'Target', 'People']
    const rows = [
      ['Referral', 'Screened', '100'],
      ['Screened', 'Eligible', '80']
    ]
    const csv = [columns, ...rows].map(row => row.join(',')).join('\n')
    await step('Upload and preview the Sankey CSV', async () => {
      const table = await uploadRegressionCsv(canvasElement, flow.user, csv, 'sankey.csv')
      assertPreview(table as HTMLElement, columns, rows)
      expect(flow.canvas.queryByText('How are the values arranged in your file?')).not.toBeInTheDocument()
    })

    await flow.configure()
    for (const field of ['Source Column', 'Target Column', 'Value Column']) {
      expect(await flow.canvas.findByRole('button', { name: `Open Sankey and focus ${field}` })).toBeVisible()
    }
  }
}

export const UseSingleSeriesMapSample: Story = {
  args: { config: {} },
  play: async context => {
    const { canvasElement, step } = context
    const flow = importFlow(context)
    const { canvas, user, interact, select } = flow
    await flow.start('United States (State- or County-Level)')

    const sampleName = 'United States: State Sample Data'
    const sample = await canvas.findByRole('button', { name: sampleName })
    await interact('Load and preview the U.S. state sample', sample, async () => {
      const table = (await selectRegressionSample(canvas, canvasElement, user, sampleName)) as HTMLElement
      expect(canvas.getByRole('heading', { name: 'Data Preview' })).toBeVisible()
      expect(table).toBeVisible()
      const preview = within(table)
      expect(preview.getAllByRole('columnheader', { hidden: true }).map(header => header.textContent?.trim())).toEqual([
        'STATE',
        'Rate',
        'Location',
        'URL'
      ])
      expect(rowValues(preview.getByText('Alabama', { exact: true }).closest('tr')!)).toEqual([
        'Alabama',
        '130',
        'Vehicle',
        'https://www.cdc.gov/'
      ])
    })

    expect(canvas.getByRole('button', { name: /^Vertical/, pressed: true })).toBeVisible()
    expect(canvas.getByRole('button', { name: 'One Series', pressed: true })).toBeVisible()
    expect(canvas.queryByRole('button', { name: 'Series are in separate columns' })).not.toBeInTheDocument()
    await flow.configure()

    await waitForPresence('.map-required-fields-alerts', canvasElement)
    await assertRequiredFieldNavigation(context, 'Columns', 'Geography', 'map-geography', 'map-columns')
    const geography = canvasElement.querySelector<HTMLSelectElement>('[data-required-field-control="map-geography"]')!
    await waitForOptionsToPopulate(geography)
    await select('Map STATE to Geography', geography, 'STATE')
    await assertRequiredFieldNavigation(context, 'Columns', 'Data Column', 'map-data-column', 'map-columns')
    const rate = canvasElement.querySelector<HTMLSelectElement>('[data-required-field-control="map-data-column"]')!
    await waitForOptionsToPopulate(rate)
    await select('Map Rate to the data column', rate, 'Rate')

    await waitForAbsence('.map-required-fields-alerts', canvasElement)
    await step('Verify the map uses the imported state rates', async () => {
      await waitFor(() => {
        for (const [state, value] of [
          ['Alabama', '130'],
          ['Alaska', '40']
        ]) {
          const region = canvasElement.querySelector(`g[data-name="${state}"] > g.geo-group`)
          expect(region).toBeVisible()
          expect(region).toHaveAttribute(
            'data-tooltip-html',
            expect.stringMatching(new RegExp(`Rate: ${value}(?:<|$)`))
          )
        }
      })
    })
  }
}
