import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, userEvent, waitFor, within } from 'storybook/test'
import { createPacedStoryAction } from '@cdc/core/helpers/testing'
import CdcEditor from '../CdcEditor'
import { bumpCircles, bumpConfig } from './bumpRegression'
import { addMarkupVariable, openMarkupSection, replaceMarkupText } from './markupVariablesRegression'

const meta: Meta<typeof CdcEditor> = {
  title: 'Regression Tests/Shared/Markup Variables/Chart',
  component: CdcEditor,
  parameters: { layout: 'fullscreen' },
  render: args => <CdcEditor {...args} config={structuredClone(args.config)} />
}

export default meta
type Story = StoryObj<typeof CdcEditor>

// Title substitution from BUMP-001.
export const BumpTitle: Story = {
  args: {
    config: bumpConfig
  },
  play: async ({ canvasElement, step }) => {
    const canvas = within(canvasElement)
    const user = userEvent.setup()
    const interact = createPacedStoryAction(step)
    const { variable, column } = await addMarkupVariable(canvasElement, user, interact)
    const circleCount = () => bumpCircles(canvasElement).length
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
