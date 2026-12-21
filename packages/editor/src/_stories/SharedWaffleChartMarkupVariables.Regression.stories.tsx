import type { Meta, StoryObj } from '@storybook/react-vite'
import { csvParse } from 'd3'
import gaugeConfig from '../../../waffle-chart/examples/tp5-gauge.json'
import waffleConfig from '../../../waffle-chart/examples/minimal-example.json'
import CdcEditor from '../CdcEditor'
import { verifyMessageMarkupVariables } from './markupVariablesRegression'
import { WAFFLE_CSV } from './waffleRegression'

const meta: Meta<typeof CdcEditor> = {
  title: 'Regression Tests/Shared/Markup Variables/Waffle Chart',
  component: CdcEditor,
  parameters: { layout: 'fullscreen' },
  render: args => <CdcEditor {...args} config={structuredClone(args.config)} />
}

export default meta
type Story = StoryObj<typeof CdcEditor>

const waffleData = [...csvParse(WAFFLE_CSV)]
const markupDefaults = { filters: [], locale: 'en-US', enableMarkupVariables: false, markupVariables: [] }
const messageSelector = '.cove-waffle-chart__data--text'

// Standard Waffle message from WAFFLE-001.
export const WaffleMessage: Story = {
  args: {
    config: {
      ...waffleConfig,
      ...markupDefaults,
      data: waffleData,
      formattedData: waffleData,
      dataColumn: 'Participants'
    }
  },
  play: async context =>
    verifyMessageMarkupVariables(context, {
      messageSelector,
      numberColumn: 'Participants',
      variableName: 'Participant Total',
      numberTag: '{{participant-total}}',
      numberPrefix: 'Participants:',
      firstValue: '20',
      groupedValue: '20',
      roundedValue: '20.00',
      conditionColumn: 'Region',
      conditionValue: 'South',
      conditionalResult: '15.00'
    })
}

// TP5 Gauge message from GAUGE-001.
export const GaugeMessage: Story = {
  args: {
    config: {
      ...gaugeConfig,
      ...markupDefaults,
      data: [
        { Category: 'Total', Current: '40', 'Report Date': '2026-01-15', Optional: 'Present' },
        { Category: 'Other', Current: '20', 'Report Date': '2026-02-20', Optional: '' }
      ],
      dataColumn: 'Current'
    }
  },
  play: async context =>
    verifyMessageMarkupVariables(context, {
      messageSelector,
      numberColumn: 'Current',
      variableName: 'Reported Value',
      numberTag: '{{reported-value}}',
      numberPrefix: 'Reported value:',
      firstValue: '40',
      groupedValue: '40',
      roundedValue: '40.00',
      conditionColumn: 'Category',
      conditionValue: 'Other',
      conditionalResult: '20.00'
    })
}
