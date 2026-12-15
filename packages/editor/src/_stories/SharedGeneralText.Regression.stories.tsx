import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, userEvent, waitFor, within } from 'storybook/test'
import { openEditorAccordion, waitForEditor } from '@cdc/core/helpers/testing'
import pieConfig from '../../../chart/src/_stories/_mock/pie_with_data.json'
import sparkLineConfig from '../../../chart/examples/sparkline.json'
import dataBiteConfig from '../../../data-bite/examples/tp5-style.json'
import mapConfig from '../../../map/examples/default-usa-regions.json'
import gaugeConfig from '../../../waffle-chart/examples/tp5-gauge.json'
import waffleConfig from '../../../waffle-chart/examples/minimal-example.json'
import CdcEditor from '../CdcEditor'

const meta: Meta<typeof CdcEditor> = {
  title: 'Regression Tests/Shared/General Text',
  component: CdcEditor,
  parameters: { layout: 'fullscreen' },
  render: args => <CdcEditor {...args} config={structuredClone(args.config)} />
}

export default meta
type Story = StoryObj<typeof CdcEditor>

const editGeneralText = async (canvasElement: HTMLElement) => {
  const canvas = within(canvasElement)
  const user = userEvent.setup()
  await waitForEditor(canvas)
  const panel = await openEditorAccordion(canvasElement, 'General')
  const controls = within(panel)

  const edit = async (
    control: HTMLElement,
    markup: string,
    outputSelector: string,
    text: string,
    ...elements: [selector: string, text: string][]
  ) => {
    await user.click(control)
    await user.clear(control)
    expect(control).toHaveValue('')
    await user.paste(markup)

    await waitFor(() => {
      const output = canvasElement.querySelector(outputSelector)
      expect(output).toBeVisible()
      expect(output?.textContent?.replace(/\s+/g, ' ').trim()).toBe(text)
      for (const [selector, expectedText] of elements) {
        const element = output?.querySelector(selector)
        expect(element).toBeVisible()
        expect(element?.textContent?.trim()).toBe(expectedText)
      }
    })
  }

  return { controls, edit }
}

// Shared Map General renderer from MAP-002 and MAP-003.
export const MapText: Story = {
  name: 'MAP-002 — Map Text Placement',
  args: { config: mapConfig },
  play: async ({ canvasElement }) => {
    const { controls, edit } = await editGeneralText(canvasElement)
    await edit(
      controls.getByTestId('title-input'),
      '<strong>Regional positivity</strong>',
      '.cove-title h3',
      'Regional positivity',
      ['strong', 'Regional positivity']
    )
    await edit(
      controls.getByLabelText(/^Super Title/),
      '<em>United States HHS regions</em>',
      '.cove-title > sup',
      'United States HHS regions',
      ['em', 'United States HHS regions']
    )
    await edit(
      controls.getByLabelText(/^Message/, { selector: 'textarea' }),
      '<a href="https://www.cdc.gov/">View CDC positivity guidance</a>',
      '.introText',
      'View CDC positivity guidance',
      ['a', 'View CDC positivity guidance']
    )
    const link = within(canvasElement).getByRole('link', { name: 'View CDC positivity guidance' })
    expect(link).toHaveAttribute('href', 'https://www.cdc.gov/')
    const superTitle = canvasElement.querySelector('.cove-title > sup')!
    const mainTitle = within(canvasElement).getByRole('heading', { name: 'Regional positivity' })
    const message = link.closest('.introText')!
    const map = canvasElement.querySelector('.map-container')!
    const superTitleBox = superTitle.getBoundingClientRect()
    const mainTitleBox = mainTitle.getBoundingClientRect()
    const messageBox = message.getBoundingClientRect()
    expect(superTitleBox.bottom).toBeLessThanOrEqual(mainTitleBox.top)
    expect(mainTitleBox.bottom).toBeLessThanOrEqual(messageBox.top)
    expect(messageBox.bottom).toBeLessThanOrEqual(map.getBoundingClientRect().top)
    expect(superTitleBox.left).toBeCloseTo(mainTitleBox.left, 0)
    expect(messageBox.left).toBeCloseTo(mainTitleBox.left, 0)

    link.focus()
    expect(link).toHaveFocus()
    await edit(
      controls.getByLabelText(/^Subtext/, { selector: 'textarea' }),
      'Weekly regional values<sub>reported</sub>',
      '.subtext',
      'Weekly regional valuesreported',
      ['sub', 'reported']
    )
    await edit(
      controls.getByLabelText(/^Footnotes/, { selector: 'textarea' }),
      'Bundled fixture<sup>1</sup>',
      '.footnotes',
      'Bundled fixture1',
      ['sup', '1']
    )
  }
}

// General text rendering from PIE-001.
export const PieText: Story = {
  args: { config: pieConfig },
  play: async ({ canvasElement }) => {
    const { controls, edit } = await editGeneralText(canvasElement)
    await edit(
      controls.getByLabelText(/^Message/, { selector: 'textarea' }),
      '<strong>Pie interaction guidance</strong>',
      '.cove-visualization__message',
      'Pie interaction guidance',
      ['strong', 'Pie interaction guidance']
    )
    await edit(
      controls.getByLabelText(/^Subtext\/Citation/, { selector: 'textarea' }),
      '<em>Source</em><sub>2026</sub>',
      '.cove-visualization__body-subtext-section',
      'Source2026',
      ['em', 'Source'],
      ['sub', '2026']
    )
    await edit(
      controls.getByLabelText(/^Footnotes/, { selector: 'textarea' }),
      'Fixture note<sup>1</sup>',
      'section.footnotes.cove-prose',
      'Fixture note1',
      ['sup', '1']
    )
  }
}

// Spark Line uses a separate General text renderer from Pie (SPARK-001).
export const SparkLineText: Story = {
  args: { config: sparkLineConfig },
  play: async ({ canvasElement }) => {
    const { controls, edit } = await editGeneralText(canvasElement)
    await edit(
      controls.getByLabelText(/^Message/, { selector: 'textarea' }),
      '<strong>Monthly outreach</strong> participation',
      'section.introText.cove-prose',
      'Monthly outreach participation',
      ['strong', 'Monthly outreach']
    )
    await edit(
      controls.getByLabelText(/^Subtext\/Citation/, { selector: 'textarea' }),
      '<em>Source</em>: regression <sub>fixture</sub>',
      '.subtext.cove-prose',
      'Source: regression fixture',
      ['em', 'Source'],
      ['sub', 'fixture']
    )
  }
}

// TP5 Data Bite output from DB-001.
export const DataBiteText: Story = {
  args: { config: dataBiteConfig },
  play: async ({ canvasElement }) => {
    const { controls, edit } = await editGeneralText(canvasElement)
    await edit(
      controls.getByLabelText('Title'),
      '<strong>Data Bite</strong> <em>Regression</em>',
      '.bite__style--tp5 .cdc-callout__heading',
      'Data Bite Regression',
      [':scope > span > strong', 'Data Bite'],
      [':scope > span > em', 'Regression']
    )
    await edit(
      controls.getByLabelText(/^Message/, { selector: 'textarea' }),
      'Current<sup>1</sup> <strong>report value</strong>',
      '.bite__style--tp5 .cdc-callout__content > p:first-child',
      'Current1 report value',
      [':scope > sup', '1'],
      [':scope > strong', 'report value']
    )
    await edit(
      controls.getByLabelText(/^Subtext\/Citation/),
      '<em>Source</em><sub>2026</sub>',
      '.bite__style--tp5 .cdc-callout__content > .bite-subtext',
      'Source2026',
      [':scope > em', 'Source'],
      [':scope > sub', '2026']
    )
  }
}

// TP5 Gauge output from GAUGE-001.
export const GaugeText: Story = {
  args: { config: gaugeConfig },
  play: async ({ canvasElement }) => {
    const { controls, edit } = await editGeneralText(canvasElement)
    const message = () => controls.getByLabelText(/^Message/, { selector: 'textarea' })
    const citation = () => controls.getByLabelText(/^Subtext\/Citation/)
    const messageOutput = '.cove-gauge-chart__content .cove-waffle-chart__data--text'
    const citationOutput = '.cove-gauge-chart .cove-waffle-chart__subtext'
    await edit(
      controls.getByLabelText('Title'),
      '<strong>Gauge</strong> <em>Regression</em>',
      '.cdc-callout__heading',
      'Gauge Regression',
      [':scope > strong', 'Gauge'],
      [':scope > em', 'Regression']
    )
    await edit(message(), 'Current gauge value', messageOutput, 'Current gauge value')
    await edit(
      message(),
      'Current<sup>1</sup> <strong>gauge value</strong>',
      messageOutput,
      'Current1 gauge value',
      [':scope > sup', '1'],
      [':scope > strong', 'gauge value']
    )
    await edit(citation(), 'Gauge citation', citationOutput, 'Gauge citation')
    await edit(
      citation(),
      '<em>Source</em><sub>2026</sub>',
      citationOutput,
      'Source2026',
      [':scope > em', 'Source'],
      [':scope > sub', '2026']
    )
  }
}

// Standard Waffle output from WAFFLE-001.
export const WaffleText: Story = {
  args: { config: waffleConfig },
  play: async ({ canvasElement }) => {
    const { controls, edit } = await editGeneralText(canvasElement)
    await edit(
      controls.getByLabelText('Title'),
      '<strong>Waffle</strong> <em>Regression</em>',
      '.cove-visualization__header h2',
      'Waffle Regression',
      ['strong', 'Waffle'],
      ['em', 'Regression']
    )
    await edit(
      controls.getByLabelText(/^Message/, { selector: 'textarea' }),
      'Participants<sup>1</sup> <strong>within target</strong>',
      '.cove-waffle-chart__data--text',
      'Participants1 within target',
      ['sup', '1'],
      ['strong', 'within target']
    )
    await edit(
      controls.getByLabelText(/^Subtext\/Citation/),
      '<em>Source</em><sub>2026</sub>',
      '.cove-waffle-chart__subtext',
      'Source2026',
      ['em', 'Source'],
      ['sub', '2026']
    )
  }
}
