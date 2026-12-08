import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, userEvent, waitFor, within } from 'storybook/test'
import { parseCsvWithQuotes } from '@cdc/core/helpers/parseCsvWithQuotes'
import { createPacedStoryAction, waitForEditor } from '@cdc/core/helpers/testing'
import deviationConfig from '../../../chart/examples/feature/deviation/planet-deviation-config.json'
import pieConfig from '../../../chart/src/_stories/_mock/pie_with_data.json'
import CdcEditor from '../CdcEditor'
import { bumpConfig } from './bumpRegression'
import { PIE_CSV } from './pieRegression'

const meta: Meta<typeof CdcEditor> = {
  title: 'Regression Tests/Shared/Legend/Chart',
  component: CdcEditor,
  parameters: { layout: 'fullscreen' },
  render: args => <CdcEditor {...args} config={structuredClone(args.config)} />
}

export default meta
type Story = StoryObj<typeof CdcEditor>
type PlayContext = Parameters<NonNullable<Story['play']>>[0]

const openLegend = async ({ canvasElement, step }: PlayContext) => {
  const canvas = within(canvasElement)
  const user = userEvent.setup()
  const interact = createPacedStoryAction(step)
  const legend = () => canvasElement.querySelector<HTMLElement>('.legend-container')

  await waitForEditor(canvas)
  await waitFor(() => expect(legend()).toBeVisible())
  const accordion = await canvas.findByRole('button', { name: 'Legend' })
  if (accordion.getAttribute('aria-expanded') !== 'true') {
    await interact('Open the Legend panel', accordion, () => user.click(accordion))
  }
  const panel = accordion.closest<HTMLElement>('[data-accordion-component="AccordionItem"]')!
  const controls = within(panel)
  const hide = await controls.findByRole('checkbox', { name: /^Hide Legend(?! Box)/i })

  const hideAndRestore = async (assertRestored: () => void) => {
    await interact('Hide the legend', hide, async () => {
      await user.click(hide)
      await waitFor(() => expect(legend()).not.toBeInTheDocument())
    })
    await interact('Show the legend again', hide, async () => {
      await user.click(hide)
      await waitFor(() => {
        expect(legend()).toBeVisible()
        assertRestored()
      })
    })
  }
  return { panel, controls, user, interact, legend, hideAndRestore }
}

// The BUMP-001 legend controls and visibility cycle.
export const BumpLegendControls: Story = {
  args: { config: bumpConfig },
  play: async context => {
    const { panel, legend, hideAndRestore } = await openLegend(context)
    const text = panel.textContent?.replace(/\s+/g, ' ')
    for (const label of [
      'Position',
      'Legend Style',
      'Legend Group By',
      'Legend Behavior',
      'Reverse Labels',
      'Hide Legend Box',
      'Single Row Legend',
      'Hide Legend',
      'Title',
      'Legend Description',
      'Unified Legend'
    ]) {
      expect(text, `Legend should expose ${label}`).toContain(label)
    }
    const legendText = legend()?.textContent
    await hideAndRestore(() => expect(legend()?.textContent).toBe(legendText))
  }
}

const deviationData = [
  { Category: 'Below target', Score: '20' },
  { Category: 'At target', Score: '50' },
  { Category: 'Above target', Score: '80' }
]

// The semantic label order from DEVIATION-001.
export const DeviationBarLabelOrder: Story = {
  args: {
    config: {
      ...deviationConfig,
      dataUrl: '',
      data: deviationData,
      formattedData: deviationData,
      xAxis: { ...deviationConfig.xAxis, dataKey: 'Category', target: 50, targetLabel: 'Goal' },
      series: [{ ...deviationConfig.series[0], dataKey: 'Score' }]
    }
  },
  play: async context => {
    const { controls, user, interact, legend, hideAndRestore } = await openLegend(context)
    const assertLabels = (labels: string[]) => {
      const items = Array.from(legend()!.querySelectorAll('.legend-item[class*="legend-text--"]'))
      expect(items.map(item => item.textContent?.trim())).toEqual(labels)
      items.forEach(item => expect(item).toBeVisible())
    }
    assertLabels(['Below Goal', 'Above Goal'])
    const reverse = controls.getByRole('checkbox', { name: 'Reverse Labels' })
    const assertReversed = () => assertLabels(['Above Goal', 'Below Goal'])
    await interact('Reverse the Goal labels', reverse, async () => {
      await user.click(reverse)
      await waitFor(assertReversed)
    })
    await hideAndRestore(assertReversed)
  }
}

const pieData = parseCsvWithQuotes(PIE_CSV)

// Placement and rich legend text from PIE-001.
export const PieLegendPlacementAndDescription: Story = {
  args: {
    config: {
      ...pieConfig,
      data: pieData,
      formattedData: pieData,
      xAxis: { ...pieConfig.xAxis, dataKey: 'Category' },
      yAxis: { ...pieConfig.yAxis, dataKey: 'Value' },
      legend: { ...pieConfig.legend, position: 'bottom' }
    }
  },
  play: async context => {
    const { controls, user, interact, legend, hideAndRestore } = await openLegend(context)
    const description = controls.getByLabelText('Legend Description', { selector: 'textarea' })
    const assertDescription = () => {
      const prose = legend()?.querySelector('p.cove-prose')
      expect(prose).toHaveTextContent(/^Stable category colors$/)
      expect(prose?.querySelector('em')).toHaveTextContent(/^Stable category colors$/)
    }
    await interact('Add an emphasized legend description', description, async () => {
      await user.clear(description)
      await user.click(description)
      await user.paste('<em>Stable category colors</em>')
      await waitFor(assertDescription)
    })
    const position = controls.getByRole('combobox', { name: /^Position/ }) as HTMLSelectElement
    const moveLegend = async (placement: 'right' | 'bottom') => {
      const previous = position.value
      await interact(`Move the legend to the ${placement}`, position, async () => {
        await user.selectOptions(position, placement)
        await waitFor(() => {
          expect(legend()).toHaveClass(placement)
          expect(legend()).not.toHaveClass(previous)
        })
      })
    }
    await moveLegend('right')
    await moveLegend('bottom')
    await hideAndRestore(() => {
      expect(legend()).toHaveClass('bottom')
      assertDescription()
    })
    await moveLegend('right')
  }
}
