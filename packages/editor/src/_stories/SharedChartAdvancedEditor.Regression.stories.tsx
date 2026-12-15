import type { Meta, StoryObj } from '@storybook/react-vite'
import { waitFor } from 'storybook/test'
import CdcEditor from '../CdcEditor'
import { applyAdvancedTitle } from './advancedEditorRegression'
import { assertBumpGeometry, bumpConfig } from './bumpRegression'

const meta: Meta<typeof CdcEditor> = {
  title: 'Regression Tests/Shared/Advanced Editor/Chart',
  component: CdcEditor,
  parameters: { layout: 'fullscreen' },
  render: args => <CdcEditor {...args} config={structuredClone(args.config)} />
}

export default meta
type Story = StoryObj<typeof CdcEditor>

// JSON title editing and geometry checks from BUMP-001.
export const BumpTitle: Story = {
  args: { config: bumpConfig },
  play: async context => {
    const { canvasElement } = context
    await waitFor(() => assertBumpGeometry(canvasElement))
    await applyAdvancedTitle(context, {
      initialTitle: bumpConfig.title,
      updatedTitle: 'Advanced Bump',
      helpLink: 'Charts'
    })
    await waitFor(() => assertBumpGeometry(canvasElement))
  }
}
