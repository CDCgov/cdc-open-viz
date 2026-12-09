import type { Meta, StoryObj } from '@storybook/react-vite'
import dataBiteConfig from '../../../data-bite/examples/tp5-style.json'
import CdcEditor from '../CdcEditor'
import { verifyMessageMarkupVariables } from './markupVariablesRegression'

const meta: Meta<typeof CdcEditor> = {
  title: 'Regression Tests/Shared/Markup Variables/Data Bite',
  component: CdcEditor,
  parameters: { layout: 'fullscreen' },
  render: args => <CdcEditor {...args} config={structuredClone(args.config)} />
}

export default meta
type Story = StoryObj<typeof CdcEditor>

// Message substitution and formatting from DB-001.
export const DataBiteMessage: Story = {
  args: {
    config: {
      ...dataBiteConfig,
      data: [
        { Category: 'Total', Current: '1234', 'Report Date': '2026-01-15', Optional: 'Present' },
        { Category: 'Other', Current: '5678', 'Report Date': '2026-02-20', Optional: '' },
        { Category: 'Zero', Current: '0', 'Report Date': '2026-03-01', Optional: 'Zero' }
      ],
      dataColumn: 'Current',
      locale: 'en-US',
      enableMarkupVariables: false,
      markupVariables: []
    }
  },
  play: async context =>
    verifyMessageMarkupVariables(context, {
      messageSelector: '.cdc-callout__content p.mb-0, .bite-text',
      numberColumn: 'Current',
      variableName: 'Reported Value',
      numberTag: '{{reported-value}}',
      numberPrefix: 'Reported value:',
      firstValue: '1234',
      groupedValue: '1,234',
      roundedValue: '1,234.00',
      conditionColumn: 'Category',
      conditionValue: 'Other',
      conditionalResult: '5,678.00'
    })
}
