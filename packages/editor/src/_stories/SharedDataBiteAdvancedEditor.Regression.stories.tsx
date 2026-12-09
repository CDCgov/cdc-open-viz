import type { Meta, StoryObj } from '@storybook/react-vite'
import dataBiteConfig from '../../../data-bite/examples/tp5-style.json'
import CdcEditor from '../CdcEditor'
import { applyAdvancedTitle } from './advancedEditorRegression'

const meta: Meta<typeof CdcEditor> = {
  title: 'Regression Tests/Shared/Advanced Editor/Data Bite',
  component: CdcEditor,
  parameters: { layout: 'fullscreen' },
  render: args => <CdcEditor {...args} config={structuredClone(args.config)} />
}

export default meta
type Story = StoryObj<typeof CdcEditor>

// JSON title editing from DB-001.
export const DataBiteTitle: Story = {
  args: { config: { ...dataBiteConfig, title: 'Data Bite Regression', biteStyle: 'title' } },
  play: async context =>
    applyAdvancedTitle(context, {
      initialTitle: 'Data Bite Regression',
      updatedTitle: 'Advanced Data Bite',
      helpLink: 'Data Bite'
    })
}
