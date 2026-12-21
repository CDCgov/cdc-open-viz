import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, userEvent, waitFor, within } from 'storybook/test'
import { createPacedStoryAction, openEditorAccordion, waitForEditor } from '@cdc/core/helpers/testing'
import regionalConfig from '../../../map/examples/default-usa-regions.json'
import worldConfig from '../../../map/examples/gallery/world.json'
import CdcEditor from '../CdcEditor'

const meta: Meta<typeof CdcEditor> = {
  title: 'Regression Tests/Shared/Legend/Map',
  component: CdcEditor,
  parameters: { layout: 'fullscreen' },
  render: args => <CdcEditor {...args} config={structuredClone(args.config)} />
}

export default meta
type Story = StoryObj<typeof CdcEditor>

const authorLegendMarkup =
  (title: string, description: string): NonNullable<Story['play']> =>
  async ({ canvasElement, step }) => {
    const canvas = within(canvasElement)
    const user = userEvent.setup()
    const interact = createPacedStoryAction(step)
    await waitForEditor(canvas)
    const legend = await canvas.findByLabelText('Map Legend')
    const controls = within(await openEditorAccordion(canvasElement, 'Legend', interact))
    const titleInput = await controls.findByLabelText('Legend Title')
    await interact('Add bold text to the legend title', titleInput, async () => {
      await user.clear(titleInput)
      await user.type(titleInput, `<strong>${title}</strong>`)
      await waitFor(() => expect(legend.querySelector('h3 strong')).toHaveTextContent(title))
    })
    const descriptionInput = await controls.findByLabelText('Legend Description')
    await interact('Add emphasized text to the legend description', descriptionInput, async () => {
      await user.clear(descriptionInput)
      await user.type(descriptionInput, `<em>${description}</em>`)
      await waitFor(() => expect(legend.querySelector('p em')).toHaveTextContent(description))
    })
    expect(legend.textContent).not.toMatch(/<(strong|em)\b/i)
  }

// Legend markup from MAP-002.
export const RegionalLegendMarkup: Story = {
  name: 'MAP-002 — Regional Legend Markup',
  args: {
    config: {
      ...regionalConfig,
      legend: { ...regionalConfig.legend, type: 'category', style: 'boxes' }
    }
  },
  play: authorLegendMarkup('Current week positivity', 'Values from lowest to highest')
}

// Legend markup from MAP-003.
export const WorldLegendMarkup: Story = {
  name: 'MAP-003 — World Legend Markup',
  args: {
    config: {
      ...worldConfig,
      formattedData: worldConfig.data,
      legend: {
        ...worldConfig.legend,
        specialClasses: [{ key: 'Category', value: 'Category 5', label: 'Special Category 5' }]
      }
    }
  },
  play: authorLegendMarkup('World rate ranges', 'Five quantile classes plus special category')
}
