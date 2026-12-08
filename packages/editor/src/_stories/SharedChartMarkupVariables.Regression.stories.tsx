import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, userEvent, waitFor, within } from 'storybook/test'
import { createPacedStoryAction } from '@cdc/core/helpers/testing'
import chartConfig from '../../../chart/src/data/initial-state'
import CdcEditor from '../CdcEditor'
import { addMarkupVariable, openMarkupSection, replaceMarkupText } from './markupVariablesRegression'

const meta: Meta<typeof CdcEditor> = {
  title: 'Regression Tests/Shared/Markup Variables/Chart',
  component: CdcEditor,
  parameters: { layout: 'fullscreen' },
  render: args => <CdcEditor {...args} config={structuredClone(args.config)} />
}

export default meta
type Story = StoryObj<typeof CdcEditor>

const data = [
  { Date: '2024-01-01', Alpha: '1', Beta: '2', Gamma: '3', Note: 'Opening' },
  { Date: '2024-02-01', Alpha: '2', Beta: '1', Gamma: '3', Note: 'Second' },
  { Date: '2024-03-01', Alpha: '3', Beta: '1', Gamma: '2', Note: 'Third' },
  { Date: '2024-04-01', Alpha: '2', Beta: '3', Gamma: '1', Note: 'Closing' }
]

// Title substitution from BUMP-001.
export const BumpTitle: Story = {
  args: {
    config: {
      ...chartConfig,
      title: 'Rank',
      visualizationType: 'Bump Chart',
      data,
      formattedData: data,
      dataDescription: { horizontal: false, series: true, singleRow: true },
      series: ['Alpha', 'Beta', 'Gamma'].map(dataKey => ({ dataKey, type: 'Bump Chart', axis: 'Left', tooltip: true })),
      xAxis: {
        ...chartConfig.xAxis,
        type: 'date-time',
        dataKey: 'Date',
        dateParseFormat: '%Y-%m-%d',
        dateDisplayFormat: '%Y-%m-%d'
      }
    }
  },
  play: async ({ canvasElement, step }) => {
    const canvas = within(canvasElement)
    const user = userEvent.setup()
    const interact = createPacedStoryAction(step)
    const { variable, column } = await addMarkupVariable(canvasElement, user, interact)
    const circleCount = () =>
      canvasElement.querySelectorAll('circle[data-tooltip-id$="-bump"][data-tooltip-html]').length
    await waitFor(() => expect(circleCount()).toBe(12))

    await interact('Create the Note variable', column, async () => {
      await user.selectOptions(column, 'Note')
      expect(variable.getByLabelText('Tag (auto-generated)')).toHaveValue('{{note}}')
    })
    await openMarkupSection(canvas, user, 'General')
    const title = canvas.getByRole('textbox', { name: /^Title/ })
    await interact('Insert the Note tag into the title', title, async () => {
      await replaceMarkupText(user, title, 'Rank {{note}}')
      await waitFor(() => {
        expect(canvas.getByRole('heading', { name: 'Rank Opening, Second, Third, or Closing' })).toBeVisible()
        expect(circleCount()).toBe(12)
      })
    })
  }
}
