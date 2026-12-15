import type { Meta, StoryObj } from '@storybook/react-vite'
import gaugeConfig from '../../../waffle-chart/examples/tp5-gauge.json'
import CdcEditor from '../CdcEditor'
import { applyAdvancedTitle } from './advancedEditorRegression'

const meta: Meta<typeof CdcEditor> = {
  title: 'Regression Tests/Shared/Advanced Editor/Waffle Chart',
  component: CdcEditor,
  parameters: { layout: 'fullscreen' },
  render: args => <CdcEditor {...args} config={structuredClone(args.config)} />
}

export default meta
type Story = StoryObj<typeof CdcEditor>

// JSON title editing from GAUGE-001.
export const GaugeTitle: Story = {
  args: { config: { ...gaugeConfig, title: 'Gauge Regression' } },
  play: async context =>
    applyAdvancedTitle(context, {
      initialTitle: 'Gauge Regression',
      updatedTitle: 'Advanced Gauge',
      helpLink: 'Waffle Chart'
    })
}
